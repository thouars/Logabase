import Fastify from "fastify";
import { closeDatabase } from "./database.js";
import { registerHealthRoute } from "./routes/health.js";
import { registerReadyRoute } from "./routes/ready.js";

export async function buildApp() {
  const app = Fastify({ logger: true });

  await registerHealthRoute(app);
  await registerReadyRoute(app);

  app.addHook("onClose", async () => {
    await closeDatabase();
  });

  return app;
}
