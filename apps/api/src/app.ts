import Fastify from "fastify";
import cookie from "@fastify/cookie";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import { closeDatabase } from "./database.js";
import { registerHealthRoute } from "./routes/health.js";
import { registerReadyRoute } from "./routes/ready.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerProjectRoutes } from "./routes/projects.js";
import { registerApiKeyRoutes } from "./routes/api-keys.js";
import { registerStorageRoutes } from "./routes/storage.js";
import { registerDashboardRoute } from "./routes/dashboard.js";
import { registerDatabaseRoutes } from "./routes/database.js";
import { registerPublicDataRoutes } from "./routes/public-data.js";

export async function buildApp() {
  const app = Fastify({
    logger: true,
    bodyLimit: 16 * 1024,
    trustProxy: false,
  });

  await app.register(cookie);
  await app.register(multipart, {
    limits: {
      fileSize: 10 * 1024 * 1024,
      files: 1,
      fields: 5,
    },
  });
  await app.register(rateLimit, {
    global: false,
    max: 8,
    timeWindow: "1 minute",
  });

  await registerHealthRoute(app);
  await registerReadyRoute(app);
  await registerAuthRoutes(app);
  await registerProjectRoutes(app);
  await registerApiKeyRoutes(app);
  await registerStorageRoutes(app);
  await registerDatabaseRoutes(app);
  await registerPublicDataRoutes(app);
  await registerDashboardRoute(app);

  app.addHook("onClose", async () => {
    await closeDatabase();
  });

  return app;
}
