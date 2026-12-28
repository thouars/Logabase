import type { FastifyInstance } from "fastify";
import { database } from "../database.js";
import { authenticateApiKey } from "../auth/api-key.js";

type TableParams = { table: string };
type RowParams = { table: string; rowId: string };
type RowBody = Record<string, unknown>;
const identifierPattern = /^[a-z][a-z0-9_]{1,62}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function projectSchema(projectId: string): string {
  return `project_${projectId.replaceAll("-", "")}`;
}

async function getColumns(schema: string, table: string): Promise<Set<string>> {
  if (!database) return new Set();
  const result = await database.query<{ column_name: string }>(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2",
    [schema, table],
  );
  return new Set(result.rows.map((row) => row.column_name));
}

export async function registerPublicDataRoutes(app: FastifyInstance): Promise<void> {
  app.get<{ Params: TableParams; Querystring: { limit?: string; offset?: string } }>(
    "/v1/data/:table",
    async (request, reply) => {
      if (!database) return reply.code(503).send({ error: "database_unavailable" });
      const project = await authenticateApiKey(request, "database:read");
      if (!project) return reply.code(401).send({ error: "invalid_api_key_or_scope" });
      const table = request.params.table;
      if (!identifierPattern.test(table)) return reply.code(400).send({ error: "invalid_table_name" });
      const limit = Math.min(Math.max(Number(request.query.limit ?? 50), 1), 100);
      const offset = Math.max(Number(request.query.offset ?? 0), 0);
      if (!Number.isInteger(limit) || !Number.isInteger(offset)) {
        return reply.code(400).send({ error: "invalid_pagination" });
      }

      const schema = projectSchema(project.id);
      if (!(await getColumns(schema, table)).size) return reply.code(404).send({ error: "table_not_found" });
      const result = await database.query(
        `SELECT * FROM "${schema}"."${table}" ORDER BY id LIMIT $1 OFFSET $2`,
        [limit, offset],
      );
      return { data: result.rows, limit, offset };
    },
  );

  app.post<{ Params: TableParams; Body: RowBody }>(
    "/v1/data/:table",
    async (request, reply) => {
      if (!database) return reply.code(503).send({ error: "database_unavailable" });
      const project = await authenticateApiKey(request, "database:write");
      if (!project) return reply.code(401).send({ error: "invalid_api_key_or_scope" });
      const table = request.params.table;
      if (!identifierPattern.test(table)) return reply.code(400).send({ error: "invalid_table_name" });
      const schema = projectSchema(project.id);
      const columns = await getColumns(schema, table);
      if (!columns.size) return reply.code(404).send({ error: "table_not_found" });

      const entries = Object.entries(request.body ?? {});
      if (!entries.length || entries.some(([key]) => !identifierPattern.test(key) || key === "id" || !columns.has(key))) {
        return reply.code(400).send({ error: "invalid_row_fields" });
      }
      const names = entries.map(([key]) => `"${key}"`).join(", ");
      const placeholders = entries.map((_, index) => `$${index + 1}`).join(", ");
      const result = await database.query(
        `INSERT INTO "${schema}"."${table}" (${names}) VALUES (${placeholders}) RETURNING *`,
        entries.map(([, value]) => value),
      );
      return reply.code(201).send({ data: result.rows[0] });
    },
  );

  app.patch<{ Params: RowParams; Body: RowBody }>(
    "/v1/data/:table/:rowId",
    async (request, reply) => {
      if (!database) return reply.code(503).send({ error: "database_unavailable" });
      const project = await authenticateApiKey(request, "database:write");
      if (!project) return reply.code(401).send({ error: "invalid_api_key_or_scope" });
      const { table, rowId } = request.params;
      if (!identifierPattern.test(table) || !uuidPattern.test(rowId)) {
        return reply.code(400).send({ error: "invalid_identifier" });
      }
      const schema = projectSchema(project.id);
      const columns = await getColumns(schema, table);
      if (!columns.size) return reply.code(404).send({ error: "table_not_found" });
      const entries = Object.entries(request.body ?? {});
      if (!entries.length || entries.some(([key]) => !identifierPattern.test(key) || key === "id" || !columns.has(key))) {
        return reply.code(400).send({ error: "invalid_row_fields" });
      }
      const assignments = entries.map(([key], index) => `"${key}" = $${index + 1}`).join(", ");
      const result = await database.query(
        `UPDATE "${schema}"."${table}" SET ${assignments} WHERE id = $${entries.length + 1} RETURNING *`,
        [...entries.map(([, value]) => value), rowId],
      );
      if (!result.rows[0]) return reply.code(404).send({ error: "row_not_found" });
      return { data: result.rows[0] };
    },
  );

  app.delete<{ Params: RowParams }>(
    "/v1/data/:table/:rowId",
    async (request, reply) => {
      if (!database) return reply.code(503).send({ error: "database_unavailable" });
      const project = await authenticateApiKey(request, "database:write");
      if (!project) return reply.code(401).send({ error: "invalid_api_key_or_scope" });
      const { table, rowId } = request.params;
      if (!identifierPattern.test(table) || !uuidPattern.test(rowId)) {
        return reply.code(400).send({ error: "invalid_identifier" });
      }
      const schema = projectSchema(project.id);
      if (!(await getColumns(schema, table)).size) return reply.code(404).send({ error: "table_not_found" });
      const result = await database.query(
        `DELETE FROM "${schema}"."${table}" WHERE id = $1 RETURNING id`,
        [rowId],
      );
      if (!result.rows[0]) return reply.code(404).send({ error: "row_not_found" });
      return reply.code(204).send();
    },
  );
}
