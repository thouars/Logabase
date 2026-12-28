import type { FastifyInstance } from "fastify";
import { database } from "../database.js";
import { getAuthenticatedUser } from "../auth/session.js";

type ProjectParams = { id: string };
type TableParams = { id: string; table: string };
type ColumnInput = { name?: string; type?: string; nullable?: boolean };
type CreateTableBody = { name?: string; columns?: ColumnInput[] };
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const identifierPattern = /^[a-z][a-z0-9_]{1,62}$/;
const sqlTypes: Record<string, string> = {
  text: "TEXT",
  integer: "INTEGER",
  bigint: "BIGINT",
  numeric: "NUMERIC",
  boolean: "BOOLEAN",
  date: "DATE",
  timestamptz: "TIMESTAMPTZ",
  uuid: "UUID",
  jsonb: "JSONB",
  text_array: "TEXT[]",
};

function projectSchema(projectId: string): string {
  return `project_${projectId.replaceAll("-", "")}`;
}

async function projectRole(projectId: string, userId: string): Promise<string | null> {
  if (!database) return null;
  const result = await database.query<{ role: string }>(
    "SELECT role FROM project_members WHERE project_id = $1 AND user_id = $2",
    [projectId, userId],
  );
  return result.rows[0]?.role ?? null;
}

export async function registerDatabaseRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: ProjectParams }>("/projects/:id/database/tables", async (request, reply) => {
    if (!database) return reply.code(503).send({ error: "database_unavailable" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "not_authenticated" });
    const projectId = request.params.id;
    if (!uuidPattern.test(projectId)) return reply.code(400).send({ error: "invalid_project_id" });
    if (!(await projectRole(projectId, user.id))) return reply.code(404).send({ error: "project_not_found" });

    const schema = projectSchema(projectId);
    await database.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
    const result = await database.query(
      `SELECT table_name
         FROM information_schema.tables
        WHERE table_schema = $1 AND table_type = 'BASE TABLE'
        ORDER BY table_name`,
      [schema],
    );
    return { schema, tables: result.rows.map((row) => row.table_name) };
  });

  app.post<{ Params: ProjectParams; Body: CreateTableBody }>(
    "/projects/:id/database/tables",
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

      const table = request.body?.name?.trim().toLowerCase();
      const columns = request.body?.columns ?? [];
      if (!table || !identifierPattern.test(table)) {
        return reply.code(400).send({ error: "invalid_table_name" });
      }
      if (!Array.isArray(columns) || columns.length > 40) {
        return reply.code(400).send({ error: "invalid_columns" });
      }

      const seen = new Set(["id"]);
      const definitions: string[] = [];
      for (const column of columns) {
        const name = column?.name?.trim().toLowerCase();
        const type = column?.type;
        if (!name || !identifierPattern.test(name) || seen.has(name) || !type || !sqlTypes[type]) {
          return reply.code(400).send({ error: "invalid_column_definition" });
        }
        seen.add(name);
        definitions.push(`"${name}" ${sqlTypes[type]}${column.nullable === false ? " NOT NULL" : ""}`);
      }

      const schema = projectSchema(projectId);
      await database.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
      const sql = `CREATE TABLE "${schema}"."${table}" (id UUID PRIMARY KEY DEFAULT gen_random_uuid()${definitions.length ? ", " + definitions.join(", ") : ""})`;
      try {
        await database.query(sql);
      } catch (error) {
        if ((error as { code?: string }).code === "42P07") {
          return reply.code(409).send({ error: "table_already_exists" });
        }
        throw error;
      }

      await database.query(
        "INSERT INTO audit_logs(project_id, actor_id, action, metadata) VALUES ($1, $2, 'database.table_created', $3::jsonb)",
        [projectId, user.id, JSON.stringify({ table, columns: definitions.length })],
      );
      return reply.code(201).send({ schema, table, columns: ["id", ...[...seen].slice(1)] });
    },
  );

  app.get<{ Params: TableParams; Querystring: { limit?: string; offset?: string } }>(
    "/projects/:id/database/tables/:table/rows",
    async (request, reply) => {
      if (!database) return reply.code(503).send({ error: "database_unavailable" });
      const user = await getAuthenticatedUser(request);
      if (!user) return reply.code(401).send({ error: "not_authenticated" });
      const { id: projectId, table } = request.params;
      if (!uuidPattern.test(projectId) || !identifierPattern.test(table)) {
        return reply.code(400).send({ error: "invalid_identifier" });
      }
      if (!(await projectRole(projectId, user.id))) return reply.code(404).send({ error: "project_not_found" });

      const limit = Math.min(Math.max(Number(request.query.limit ?? 50), 1), 100);
      const offset = Math.max(Number(request.query.offset ?? 0), 0);
      if (!Number.isInteger(limit) || !Number.isInteger(offset)) {
        return reply.code(400).send({ error: "invalid_pagination" });
      }

      const schema = projectSchema(projectId);
      const exists = await database.query(
        "SELECT 1 FROM information_schema.tables WHERE table_schema = $1 AND table_name = $2 AND table_type = 'BASE TABLE'",
        [schema, table],
      );
      if (!exists.rowCount) return reply.code(404).send({ error: "table_not_found" });

      const result = await database.query(
        `SELECT * FROM "${schema}"."${table}" ORDER BY id LIMIT $1 OFFSET $2`,
        [limit, offset],
      );
      return { rows: result.rows, limit, offset };
    },
  );
}
