import type { FastifyInstance, FastifyReply } from "fastify";
import { database } from "../database.js";
import {
  createSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from "../auth/crypto.js";
import { getAuthenticatedUser } from "../auth/session.js";

const SESSION_DAYS = 14;
const COOKIE_NAME = "logabase_session";
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function setSessionCookie(reply: FastifyReply, token: string): void {
  reply.setCookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Body: { email?: string; password?: string } }>(
    "/auth/register",
    { config: { rateLimit: { max: 5, timeWindow: "15 minutes" } } },
    async (request, reply) => {
      if (!database) return reply.code(503).send({ error: "database_unavailable" });

      const email = request.body?.email?.trim().toLowerCase();
      const password = request.body?.password;

      if (!email || email.length > 254 || !emailPattern.test(email)) {
        return reply.code(400).send({ error: "invalid_email" });
      }
      if (!password || password.length < 12 || password.length > 128) {
        return reply.code(400).send({ error: "password_must_be_12_to_128_characters" });
      }

      const passwordHash = await hashPassword(password);
      try {
        const created = await database.query<{ id: string; email: string }>(
          "INSERT INTO auth_users(email, password_hash) VALUES ($1, $2) RETURNING id, email",
          [email, passwordHash],
        );
        const user = created.rows[0];
        const token = createSessionToken();
        await database.query(
          "INSERT INTO auth_sessions(user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '14 days')",
          [user.id, hashSessionToken(token)],
        );
        setSessionCookie(reply, token);
        return reply.code(201).send({ user });
      } catch (error) {
        if ((error as { code?: string }).code === "23505") {
          return reply.code(409).send({ error: "email_already_registered" });
        }
        throw error;
      }
    },
  );

  app.post<{ Body: { email?: string; password?: string } }>(
    "/auth/login",
    { config: { rateLimit: { max: 5, timeWindow: "15 minutes" } } },
    async (request, reply) => {
      if (!database) return reply.code(503).send({ error: "database_unavailable" });

      const email = request.body?.email?.trim().toLowerCase();
      const password = request.body?.password;
      if (!email || !password || email.length > 254 || password.length > 128) {
        return reply.code(400).send({ error: "invalid_credentials" });
      }

      const result = await database.query<{ id: string; email: string; password_hash: string }>(
        "SELECT id, email, password_hash FROM auth_users WHERE email = $1 AND status = 'active'",
        [email],
      );
      const user = result.rows[0];
      const valid = user
        ? await verifyPassword(password, user.password_hash)
        : await verifyPassword(password, "scrypt:16384:8:1:AAAAAAAAAAAAAAAAAAAAAA==:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==");
      if (!user || !valid) {
        return reply.code(401).send({ error: "invalid_credentials" });
      }

      const token = createSessionToken();
      await database.query(
        "INSERT INTO auth_sessions(user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + INTERVAL '14 days')",
        [user.id, hashSessionToken(token)],
      );
      setSessionCookie(reply, token);
      return { user: { id: user.id, email: user.email } };
    },
  );

  app.post("/auth/logout", async (request, reply) => {
    if (database && request.cookies[COOKIE_NAME]) {
      await database.query(
        "DELETE FROM auth_sessions WHERE token_hash = $1",
        [hashSessionToken(request.cookies[COOKIE_NAME])],
      );
    }
    reply.clearCookie(COOKIE_NAME, { path: "/" });
    return reply.code(204).send();
  });

  app.get("/auth/me", async (request, reply) => {
    if (!database) return reply.code(503).send({ error: "database_unavailable" });
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: "not_authenticated" });
    return { user };
  });
}
