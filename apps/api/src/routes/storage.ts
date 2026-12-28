import "@fastify/multipart";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { database } from "../database.js";
import { getAuthenticatedUser } from "../auth/session.js";

type ProjectParams = { id: string };
type ObjectParams = { id: string; objectId: string };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const storageRoot = path.resolve(process.env.LOGABASE_STORAGE_DIR ?? ".logabase-storage");

async function projectRole(projectId: string, userId: string): Promise<string | null> {
  if (!database) return null;
  const result = await database.query<{ role: string }>(
    "SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2",
    [projectId, userId],
  );
  return result.rows[0]?.role ?? null;
}

function objectPath(key: string): string {
  return path.join(storageRoot, key);
}

export async function registerStorageRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: ProjectParams }>("/projects/:id/storage", async (request, reply) => {
    if (!database) return reply.code(503).send({ error: "database_unavailable" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "not_authenticated" });
    if (!uuidPattern.test(request.params.id)) return reply.code(400).send({ error: "invalid_project_id" });
    if (!(await projectRole(request.params.id, user.id))) return reply.code(404).send({ error: "project_not_found" });

    const result = await database.query(
      `SELECT id, filename, content_type, size_bytes, created_at
         FROM storage_objects WHERE project_id = $1 ORDER BY created_at DESC`,
      [request.params.id],
    );
    return { objects: result.rows };
  });

  app.post<{ Params: ProjectParams }>(
    "/projects/:id/storage",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (request, reply) => {
      if (!database) return reply.code(503).send({ error: "database_unavailable" });
      const user = await getAuthenticatedUser(request);
      if (!user) return reply.code(401).send({ error: "not_authenticated" });
      const projectId = request.params.id;
      if (!uuidPattern.test(projectId)) return reply.code(400).send({ error: "invalid_project_id" });
      const role = await projectRole(projectId, user.id);
      if (!role) return reply.code(404).send({ error: "project_not_found" });
      if (!["owner", "admin", "developer"].includes(role)) {
        return reply.code(403).send({ error: "insufficient_permissions" });
      }

      const file = await request.file({ limits: { fileSize: MAX_FILE_SIZE, files: 1 } });
      if (!file) return reply.code(400).send({ error: "file_required" });
      const originalName = path.basename(file.filename).replace(/[\r\n\0]/g, "").slice(0, 255);
      if (!originalName) return reply.code(400).send({ error: "invalid_filename" });

      let buffer: Buffer;
      try {
        buffer = await file.toBuffer();
      } catch {
        return reply.code(413).send({ error: "file_too_large" });
      }

      const id = randomUUID();
      const objectKey = `${projectId}/${id}`;
      await mkdir(path.dirname(objectPath(objectKey)), { recursive: true });
      await writeFile(objectPath(objectKey), buffer, { flag: "wx" });

      try {
        const saved = await database.query(
          `INSERT INTO storage_objects(project_id, uploaded_by, object_key, filename, content_type, size_bytes)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id, filename, content_type, size_bytes, created_at`,
          [projectId, user.id, objectKey, originalName, file.mimetype || "application/octet-stream", buffer.length],
        );
        await database.query(
          "INSERT INTO audit_logs(project_id, actor_id, action, metadata) VALUES ($1, $2, 'storage.object_uploaded', $3::jsonb)",
          [projectId, user.id, JSON.stringify({ objectId: id, size: buffer.length })],
        );
        return reply.code(201).send({ object: saved.rows[0] });
      } catch (error) {
        await rm(objectPath(objectKey), { force: true });
        throw error;
      }
    },
  );

  app.get<{ Params: ObjectParams }>("/projects/:id/storage/:objectId", async (request, reply) => {
    if (!database) return reply.code(503).send({ error: "database_unavailable" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "not_authenticated" });
    const { id: projectId, objectId } = request.params;
    if (!uuidPattern.test(projectId) || !uuidPattern.test(objectId)) {
      return reply.code(400).send({ error: "invalid_identifier" });
    }
    if (!(await projectRole(projectId, user.id))) return reply.code(404).send({ error: "object_not_found" });

    const result = await database.query<{ object_key: string; filename: string; content_type: string }>(
      "SELECT object_key, filename, content_type FROM storage_objects WHERE id = $1 AND project_id = $2",
      [objectId, projectId],
    );
    const object = result.rows[0];
    if (!object) return reply.code(404).send({ error: "object_not_found" });

    try {
      const content = await readFile(objectPath(object.object_key));
      reply.header("Content-Type", object.content_type);
      reply.header("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(object.filename)}`);
      reply.header("X-Content-Type-Options", "nosniff");
      return reply.send(content);
    } catch {
      return reply.code(404).send({ error: "object_file_missing" });
    }
  });

  app.delete<{ Params: ObjectParams }>("/projects/:id/storage/:objectId", async (request, reply) => {
    if (!database) return reply.code(503).send({ error: "database_unavailable" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "not_authenticated" });
    const { id: projectId, objectId } = request.params;
    if (!uuidPattern.test(projectId) || !uuidPattern.test(objectId)) {
      return reply.code(400).send({ error: "invalid_identifier" });
    }
    const role = await projectRole(projectId, user.id);
    if (!role) return reply.code(404).send({ error: "object_not_found" });
    if (!["owner", "admin", "developer"].includes(role)) {
      return reply.code(403).send({ error: "insufficient_permissions" });
    }

    const result = await database.query<{ object_key: string }>(
      "DELETE FROM storage_objects WHERE id = $1 AND project_id = $2 RETURNING object_key",
      [objectId, projectId],
    );
    if (!result.rows[0]) return reply.code(404).send({ error: "object_not_found" });
    await rm(objectPath(result.rows[0].object_key), { force: true });
    return reply.code(204).send();
  });
}
