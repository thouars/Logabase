import type { FastifyInstance } from "fastify";
import { database } from "../database.js";
import { getAuthenticatedUser } from "../auth/session.js";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const slugPattern = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;

type ProjectParams = { id: string };
type ProjectBody = { name?: string; slug?: string };

async function membershipRole(projectId: string, userId: string): Promise<string | null> {
  if (!database) return null;
  const result = await database.query<{ role: string }>(
    "SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2",
    [projectId, userId],
  );
  return result.rows[0]?.role ?? null;
}

export async function registerProjectRoutes(app: FastifyInstance): Promise<void> {
  app.get("/projects", async (request, reply) => {
    if (!database) return reply.code(503).send({ error: "database_unavailable" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "not_authenticated" });

    const result = await database.query(
      `SELECT p.id, p.name, p.slug, p.status, p.created_at, p.updated_at, pm.role
         FROM projects p
         JOIN project_members pm ON pm.project_id = p.id
        WHERE pm.user_id = $1
        ORDER BY p.created_at DESC`,
      [user.id],
    );
    return { projects: result.rows };
  });

  app.post<{ Body: ProjectBody }>(
    "/projects",
    async (request, reply) => {
      if (!database) return reply.code(503).send({ error: "database_unavailable" });
      const user = await getAuthenticatedUser(request);
      if (!user) return reply.code(401).send({ error: "not_authenticated" });

      const name = request.body?.name?.trim();
      const slug = request.body?.slug?.trim().toLowerCase();
      if (!name || name.length > 120) {
        return reply.code(400).send({ error: "invalid_project_name" });
      }
      if (!slug || !slugPattern.test(slug)) {
        return reply.code(400).send({ error: "invalid_project_slug" });
      }

      const client = await database.connect();
      try {
        await client.query("BEGIN");
        const created = await client.query(
          "INSERT INTO projects(name, slug) VALUES ($1, $2) RETURNING id, name, slug, status, created_at, updated_at",
          [name, slug],
        );
        const project = created.rows[0];
        await client.query(
          "INSERT INTO project_members(project_id, user_id, role) VALUES ($1, $2, 'owner')",
          [project.id, user.id],
        );
        await client.query(
          "INSERT INTO audit_logs(project_id, actor_id, action, metadata) VALUES ($1, $2, 'project.created', $3::jsonb)",
          [project.id, user.id, JSON.stringify({ slug })],
        );
        await client.query("COMMIT");
        return reply.code(201).send({ project: { ...project, role: "owner" } });
      } catch (error) {
        await client.query("ROLLBACK");
        if ((error as { code?: string }).code === "23505") {
          return reply.code(409).send({ error: "project_slug_already_exists" });
        }
        throw error;
      } finally {
        client.release();
      }
    },
  );

  app.get<{ Params: ProjectParams }>("/projects/:id", async (request, reply) => {
    if (!database) return reply.code(503).send({ error: "database_unavailable" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "not_authenticated" });
    if (!uuidPattern.test(request.params.id)) return reply.code(400).send({ error: "invalid_project_id" });

    const result = await database.query(
      `SELECT p.id, p.name, p.slug, p.status, p.created_at, p.updated_at, pm.role
         FROM projects p
         JOIN project_members pm ON pm.project_id = p.id
        WHERE p.id = $1 AND pm.user_id = $2`,
      [request.params.id, user.id],
    );
    if (!result.rows[0]) return reply.code(404).send({ error: "project_not_found" });
    return { project: result.rows[0] };
  });

  app.patch<{ Params: ProjectParams; Body: ProjectBody }>("/projects/:id", async (request, reply) => {
    if (!database) return reply.code(503).send({ error: "database_unavailable" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "not_authenticated" });
    const projectId = request.params.id;
    if (!uuidPattern.test(projectId)) return reply.code(400).send({ error: "invalid_project_id" });

    const role = await membershipRole(projectId, user.id);
    if (role !== "owner" && role !== "admin") {
      return reply.code(role ? 403 : 404).send({ error: role ? "insufficient_permissions" : "project_not_found" });
    }

    const name = request.body?.name?.trim();
    const slug = request.body?.slug?.trim().toLowerCase();
    if (name === undefined && slug === undefined) {
      return reply.code(400).send({ error: "no_project_changes" });
    }
    if (name !== undefined && (!name || name.length > 120)) {
      return reply.code(400).send({ error: "invalid_project_name" });
    }
    if (slug !== undefined && !slugPattern.test(slug)) {
      return reply.code(400).send({ error: "invalid_project_slug" });
    }

    try {
      const result = await database.query(
        `UPDATE projects
            SET name = COALESCE($2, name),
                slug = COALESCE($3, slug),
                updated_at = NOW()
          WHERE id = $1
          RETURNING id, name, slug, status, created_at, updated_at`,
        [projectId, name ?? null, slug ?? null],
      );
      await database.query(
        "INSERT INTO audit_logs(project_id, actor_id, action, metadata) VALUES ($1, $2, 'project.updated', $3::jsonb)",
        [projectId, user.id, JSON.stringify({ name: name ?? null, slug: slug ?? null })],
      );
      return { project: { ...result.rows[0], role } };
    } catch (error) {
      if ((error as { code?: string }).code === "23505") {
        return reply.code(409).send({ error: "project_slug_already_exists" });
      }
      throw error;
    }
  });

  app.delete<{ Params: ProjectParams }>("/projects/:id", async (request, reply) => {
    if (!database) return reply.code(503).send({ error: "database_unavailable" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "not_authenticated" });
    const projectId = request.params.id;
    if (!uuidPattern.test(projectId)) return reply.code(400).send({ error: "invalid_project_id" });

    const role = await membershipRole(projectId, user.id);
    if (role !== "owner") {
      return reply.code(role ? 403 : 404).send({ error: role ? "owner_required" : "project_not_found" });
    }

    await database.query("DELETE FROM projects WHERE id = $1", [projectId]);
    return reply.code(204).send();
  });
}
