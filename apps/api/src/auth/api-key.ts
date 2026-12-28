import { createHash } from "node:crypto";
import type { FastifyRequest } from "fastify";
import { database } from "../database.js";

export type ApiKeyProject = {
  id: string;
  name: string;
  slug: string;
  scopes: string[];
};

export function hashApiKey(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

export async function authenticateApiKey(
  request: FastifyRequest,
  requiredScope?: string,
): Promise<ApiKeyProject | null> {
  if (!database) return null;
  const header = request.headers["x-logabase-key"];
  const secret = Array.isArray(header) ? header[0] : header;
  if (!secret || !secret.startsWith("lgb_") || secret.length > 128) return null;

  const result = await database.query<ApiKeyProject>(
    `SELECT p.id, p.name, p.slug, k.scopes
       FROM project_api_keys k
       JOIN projects p ON p.id = k.project_id
      WHERE k.secret_hash = $1
        AND k.revoked_at IS NULL
        AND (k.expires_at IS NULL OR k.expires_at > NOW())
        AND p.status = 'active'`,
    [hashApiKey(secret)],
  );
  const project = result.rows[0];
  if (!project || (requiredScope && !project.scopes.includes(requiredScope))) return null;

  await database.query(
    "UPDATE project_api_keys SET last_used_at = NOW() WHERE secret_hash = $1",
    [hashApiKey(secret)],
  );
  return project;
}
