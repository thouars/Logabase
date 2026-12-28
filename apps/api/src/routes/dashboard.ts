import { readFile } from "node:fs/promises";
import path from "node:path";
import type { FastifyInstance } from "fastify";

const dashboardFile = path.join(process.cwd(), "apps", "dashboard", "index.html");

export async function registerDashboardRoute(app: FastifyInstance): Promise<void> {
  app.get("/", async (_request, reply) => {
    return reply.redirect("/dashboard");
  });

  app.get("/dashboard", async (_request, reply) => {
    try {
      const html = await readFile(dashboardFile, "utf8");
      return reply
        .type("text/html; charset=utf-8")
        .header("Cache-Control", "no-store")
        .send(html);
    } catch {
      return reply.code(503).send({ error: "dashboard_file_unavailable" });
    }
  });
}
