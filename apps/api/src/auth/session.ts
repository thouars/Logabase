import type { FastifyRequest } from "fastify";
import { database } from "../database.js";
import { hashSessionToken } from "./crypto.js";

export type AuthUser = {
  id: string;
  email: string;
  created_at: Date;
};

export async function getAuthenticatedUser(
  request: FastifyRequest,
): Promise<AuthUser | null> {
  if (!database) return null;
  const token = request.cookies.logabase_session;
  if (!token) return null;

  const result = await database.query<AuthUser>(
    `SELECT u.id, u.email, u.created_at
       FROM auth_sessions s
       JOIN auth_users u ON u.id = s.user_id
      WHERE s.token_hash = $1
        AND s.expires_at > NOW()
        AND u.status = 'active'`,
    [hashSessionToken(token)],
  );

  if (!result.rows[0]) return null;

  await database.query(
    "UPDATE auth_sessions SET last_seen_at = NOW() WHERE token_hash = $1",
    [hashSessionToken(token)],
  );

  return result.rows[0];
}
