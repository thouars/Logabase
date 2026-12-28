import Fastify from "fastify";
import { closeDatabase } from "./database.js";
import { registerHealthRoute } from "./routes/health.js";
import { registerReadyRoute } from "./routes/ready.js";

const app = Fastify({ logger: true });

await registerHealthRoute(app);
await registerReadyRoute(app);

app.addHook("onClose", async () => {
  await closeDatabase();
});

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "0.0.0.0";

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  await app.close();
  process.exit(1);
}
