import type { FastifyInstance } from "fastify";
import { checkDatabase } from "../database.js";

export async function registerReadyRoute(app: FastifyInstance): Promise<void> {
  app.get("/health/ready", async (_request, reply) => {
    try {
      const databaseReady = await checkDatabase();
      if (!databaseReady) {
        return reply.code(503).send({
          status: "not_ready",
          database: "not_configured",
        });
      }

      return {
        status: "ready",
        database: "connected",
      };
    } catch {
      return reply.code(503).send({
        status: "not_ready",
        database: "unavailable",
      });
    }
  });
}
