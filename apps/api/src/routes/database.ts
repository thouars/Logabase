import type { FastifyInstance } from "fastify";
import { database } from "../database.js";
import { getAuthenticatedUser } from "../auth/session.js";

type ProjectParams = { id: string };
type TableParams = { id: string; table: string };
type RowParams = { id: string; table: string; rowId: string };
type ColumnInput = { name?: string; type?: string; nullable?: boolean };
type CreateTableBody = { name?: string; columns?: ColumnInput[] };
type RowBody = Record<string, unknown>;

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

async function tableColumns(schema: string, table: string): Promise<Set<string>> {
  if (!database) return new Set();
  const result = await database.query<{ column_name: string }>(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2",
    [schema, table],
  );
  return new Set(result.rows.map((row) => row.column_name));
}

async function authorize(
  request: Parameters<Parameters<FastifyInstance["get"]>[1]>[0],
  reply: Parameters<Parameters<FastifyInstance["get"]>[1]>[1],
  projectId: string,
  write = false,
): Promise<{ id: string } | null> {
  if (!database) {
    reply.code(503).send({ error: "database_unavailable" });
    return null;
  }
  const user = await getAuthenticatedUser(request);
  if (!user) {
    reply.code(401).send({ error: "not_authenticated" });
    return null;
  }
  if (!uuidPattern.test(projectId)) {
    reply.code(400).send({ error: "invalid_project_id" });
    return null;
  }
  const role = await projectRole(projectId, user.id);
  if (!role) {
    reply.code(404).send({ error: "project_not_found" });
    return null;
  }
  if (write && !["owner", "admin", "developer"].includes(role)) {
    reply.code(403).send({ error: "insufficient_permissions" });
    return null;
  }
  return user;
}

export async function registerDatabaseRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: ProjectParams }>("/projects/:id/database/tables", async (request, reply) => {
    const user = await authorize(request, reply, request.params.id);
    if (!user) return;
    const schema = projectSchema(request.params.id);
    await database!.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
    const result = await database!.query(
      `SELECT table_name FROM information_schema.tables
        WHERE table_schema = $1 AND table_type = 'BASE TABLE'
        ORDER BY table_name`,
      [schema],
    );
    return { schema, tables: result.rows.map((row) => row.table_name) };
  });

  app.post<{ Params: ProjectParams; Body: CreateTableBody }>(
    "/projects/:id/database/tables",
    async (request, reply) => {
      const user = await authorize(request, reply, request.params.id, true);
      if (!user) return;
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

      const schema = projectSchema(request.params.id);
      await database!.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
      const sql = `CREATE TABLE "${schema}"."${table}" (id UUID PRIMARY KEY DEFAULT gen_random_uuid()${definitions.length ? ", " + definitions.join(", ") : ""})`;
      try {
        await database!.query(sql);
      } catch (error) {
        if ((error as { code?: string }).code === "42P07") {
          return reply.code(409).send({ error: "table_already_exists" });
        }
        throw error;
      }

      await database!.query(
        "INSERT INTO audit_logs(project_id, actor_id, action, metadata) VALUES ($1, $2, 'database.table_created', $3::jsonb)",
        [request.params.id, user.id, JSON.stringify({ table, columns: definitions.length })],
      );
      return reply.code(201).send({ schema, table, columns: ["id", ...[...seen].slice(1)] });
    },
  );

  app.get<{ Params: TableParams; Querystring: { limit?: string; offset?: string } }>(
    "/projects/:id/database/tables/:table/rows",
    async (request, reply) => {
      const user = await authorize(request, reply, request.params.id);
      if (!user) return;
      const { id: projectId, table } = request.params;
      if (!identifierPattern.test(table)) return reply.code(400).send({ error: "invalid_table_name" });
      const limit = Math.min(Math.max(Number(request.query.limit ?? 50), 1), 100);
      const offset = Math.max(Number(request.query.offset ?? 0), 0);
      if (!Number.isInteger(limit) || !Number.isInteger(offset)) {
        return reply.code(400).send({ error: "invalid_pagination" });
      }

      const schema = projectSchema(projectId);
      const columns = await tableColumns(schema, table);
      if (!columns.size) return reply.code(404).send({ error: "table_not_found" });
      const result = await database!.query(
        `SELECT * FROM "${schema}"."${table}" ORDER BY id LIMIT $1 OFFSET $2`,
        [limit, offset],
      );
      return { rows: result.rows, limit, offset };
    },
  );

  app.post<{ Params: TableParams; Body: RowBody }>(
    "/projects/:id/database/tables/:table/rows",
    async (request, reply) => {
      const user = await authorize(request, reply, request.params.id, true);
      if (!user) return;
      const { id: projectId, table } = request.params;
      if (!identifierPattern.test(table)) return reply.code(400).send({ error: "invalid_table_name" });
      const schema = projectSchema(projectId);
      const columns = await tableColumns(schema, table);
      if (!columns.size) return reply.code(404).send({ error: "table_not_found" });

      const entries = Object.entries(request.body ?? {});
      if (!entries.length || entries.some(([key]) => !identifierPattern.test(key) || key === "id" || !columns.has(key))) {
        return reply.code(400).send({ error: "invalid_row_fields" });
      }
      const names = entries.map(([key]) => `"${key}"`).join(", ");
      const placeholders = entries.map((_, index) => `$${index + 1}`).join(", ");
      const values = entries.map(([, value]) => value);
      const result = await database!.query(
        `INSERT INTO "${schema}"."${table}" (${names}) VALUES (${placeholders}) RETURNING *`,
        values,
      );
      return reply.code(201).send({ row: result.rows[0] });
    },
  );

  app.patch<{ Params: RowParams; Body: RowBody }>(
    "/projects/:id/database/tables/:table/rows/:rowId",
    async (request, reply) => {
      const user = await authorize(request, reply, request.params.id, true);
      if (!user) return;
      const { id: projectId, table, rowId } = request.params;
      if (!identifierPattern.test(table) || !uuidPattern.test(rowId)) {
        return reply.code(400).send({ error: "invalid_identifier" });
      }
      const schema = projectSchema(projectId);
      const columns = await tableColumns(schema, table);
      if (!columns.size) return reply.code(404).send({ error: "table_not_found" });
      const entries = Object.entries(request.body ?? {});
      if (!entries.length || entries.some(([key]) => !identifierPattern.test(key) || key === "id" || !columns.has(key))) {
        return reply.code(400).send({ error: "invalid_row_fields" });
      }
      const assignments = entries.map(([key], index) => `"${key}" = $${index + 1}`).join(", ");
      const values = entries.map(([, value]) => value);
      const result = await database!.query(
        `UPDATE "${schema}"."${table}" SET ${assignments} WHERE id = $${values.length + 1} RETURNING *`,
        [...values, rowId],
      );
      if (!result.rows[0]) return reply.code(404).send({ error: "row_not_found" });
      return { row: result.rows[0] };
    },
  );

  app.delete<{ Params: RowParams }>(
    "/projects/:id/database/tables/:table/rows/:rowId",
    async (request, reply) => {
      const user = await authorize(request, reply, request.params.id, true);
      if (!user) return;
      const { id: projectId, table, rowId } = request.params;
      if (!identifierPattern.test(table) || !uuidPattern.test(rowId)) {
        return reply.code(400).send({ error: "invalid_identifier" });
      }
      const schema = projectSchema(projectId);
      const columns = await tableColumns(schema, table);
      if (!columns.size) return reply.code(404).send({ error: "table_not_found" });
      const result = await database!.query(
        `DELETE FROM "${schema}"."${table}" WHERE id = $1 RETURNING id`,
        [rowId],
      );
      if (!result.rows[0]) return reply.code(404).send({ error: "row_not_found" });
      return reply.code(204).send();
    },
  );
}
