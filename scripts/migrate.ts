import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required to run LOGABASE migrations.");
}

const pool = new Pool({
  connectionString,
  max: 1,
  ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
});

try {
  const directory = path.join(process.cwd(), "database", "migrations");
  const files = (await readdir(directory))
    .filter((file) => /^\d+_[a-z0-9_-]+\.sql$/i.test(file))
    .sort();

  for (const file of files) {
    const sql = await readFile(path.join(directory, file), "utf8");
    console.log(`Applying LOGABASE migration: ${file}`);
    await pool.query(sql);
  }

  console.log(`LOGABASE database ready (${files.length} migration files checked).`);
} finally {
  await pool.end();
}
