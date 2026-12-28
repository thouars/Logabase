import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;

export const database = connectionString
  ? new Pool({
      connectionString,
      max: Number(process.env.DATABASE_POOL_MAX ?? 10),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    })
  : null;

export async function checkDatabase(): Promise<boolean> {
  if (!database) return false;
  await database.query("SELECT 1");
  return true;
}

export async function closeDatabase(): Promise<void> {
  if (database) await database.end();
}
