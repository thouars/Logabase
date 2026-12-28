import { createHash, randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { database } from "../database.js";
import { getAuthenticatedUser } from "../auth/session.js";

type ProjectParams = { id: string };
type KeyParams = { id: string; keyId: string };
type CreateKeyBody = { name?: string; scopes?: string[]; expiresAt?: string };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const allowedScopes = new Set(["database:read", "database:write", "storage:read", "storage:write", "auth:read"]);

function digest(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

async function canManageKeys(projectId: string, userId: string): Promise<boolean> {
  if (!database) return false;
  const result = await database.query(
    "SELECT 1 FROM project_members WHERE project_id = $1 AND user_id = $2 AND role IN ('owner', 'admin')",
    [projectId, userId],
  );
  return result.rowCount === 1;
}

export async function registerApiKeyRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: ProjectParams }>("/projects/:id/keys", async (request, reply) => {
    if (!database) return reply.code(503).send({ error: "database_unavailable" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "not_authenticated" });
    if (!uuidPattern.test(request.params.id)) return reply.code(400).send({ error: "invalid_project_id" });
    if (!(await canManageKeys(request.params.id, user.id))) {
      return reply.code(403).send({ error: "insufficient_permissions" });
    }

    const result = await database.query(
      `SELECT id, name, key_prefix, scopes, last_used_at, expires_at, revoked_at, created_at
         FROM project_api_keys
        WHERE project_id = $1
        ORDER BY created_at DESC`,
      [request.params.id],
    );
    return { keys: result.rows };
  });

  app.post<{ Params: ProjectParams; Body: CreateKeyBody }>(
    "/projects/:id/keys",
    async (request, reply) => {
      if (!database) return reply.code(503).send({ error: "database_unavailable" });
      const user = await getAuthenticatedUser(request);
      if (!user) return reply.code(401).send({ error: "not_authenticated" });
      const projectId = request.params.id;
      if (!uuidPattern.test(projectId)) return reply.code(400).send({ error: "invalid_project_id" });
      if (!(await canManageKeys(projectId, user.id))) {
        return reply.code(403).send({ error: "insufficient_permissions" });
      }

      const name = request.body?.name?.trim();
      const scopes = request.body?.scopes ?? [];
      const expiresAt = request.body?.expiresAt;
      if (!name || name.length > 80) return reply.code(400).send({ error: "invalid_key_name" });
      if (!Array.isArray(scopes) || scopes.some((scope) => typeof scope !== "string" || !allowedScopes.has(scope))) {
        return reply.code(400).send({ error: "invalid_scopes" });
      }
      if (expiresAt !== undefined && (!Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.now())) {
        return reply.code(400).send({ error: "invalid_expiration" });
      }

      const secret = `lgb_${randomBytes(32).toString("base64url")}`;
      const prefix = secret.slice(0, 12);
      const created = await database.query(
        `INSERT INTO project_api_keys(project_id, name, key_prefix, secret_hash, scopes, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, name, key_prefix, scopes, expires_at, created_at`,
        [projectId, name, prefix, digest(secret), scopes, expiresAt ?? null],
      );
      await database.query(
        "INSERT INTO audit_logs(project_id, actor_id, action, metadata) VALUES ($1, $2, 'project.api_key_created', $3::jsonb)",
        [projectId, user.id, JSON.stringify({ keyId: created.rows[0].id, prefix })],
      );
      return reply.code(201).send({
        key: { ...created.rows[0], secret, warning: "This secret is shown only once. Store it securely." },
      });
    },
  );

  app.delete<{ Params: KeyParams }>("/projects/:id/keys/:keyId", async (request, reply) => {
    if (!database) return reply.code(503).send({ error: "database_unavailable" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "not_authenticated" });
    const { id: projectId, keyId } = request.params;
    if (!uuidPattern.test(projectId) || !uuidPattern.test(keyId)) {
      return reply.code(400).send({ error: "invalid_identifier" });
    }
    if (!(await canManageKeys(projectId, user.id))) {
      return reply.code(403).send({ error: "insufficient_permissions" });
    }

    const result = await database.query(
      `UPDATE project_api_keys SET revoked_at = NOW()
        WHERE id = $1 AND project_id = $2 AND revoked_at IS NULL
        RETURNING id`,
      [keyId, projectId],
    );
    if (!result.rows[0]) return reply.code(404).send({ error: "api_key_not_found" });
    await database.query(
      "INSERT INTO audit_logs(project_id, actor_id, action, metadata) VALUES ($1, $2, 'project.api_key_revoked', $3::jsonb)",
      [projectId, user.id, JSON.stringify({ keyId })],
    );
    return reply.code(204).send();
  });

  app.get("/v1/project", async (request, reply) => {
    if (!database) return reply.code(503).send({ error: "database_unavailable" });
    const header = request.headers["x-logabase-key"];
    const secret = Array.isArray(header) ? header[0] : header;
    if (!secret || !secret.startsWith("lgb_")) {
      return reply.code(401).send({ error: "invalid_api_key" });
    }

    const result = await database.query(
      `SELECT p.id, p.name, p.slug, k.scopes
         FROM project_api_keys k
         JOIN projects p ON p.id = k.project_id
        WHERE k.secret_hash = $1
          AND k.revoked_at IS NULL
          AND (k.expires_at IS NULL OR k.expires_at > NOW())
          AND p.status = 'active'`,
      [digest(secret)],
    );
    const project = result.rows[0];
    if (!project) return reply.code(401).send({ error: "invalid_api_key" });

    await database.query(
      "UPDATE project_api_keys SET last_used_at = NOW() WHERE secret_hash = $1",
      [digest(secret)],
    );
    return { project };
  });
}
