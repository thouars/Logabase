import assert from "node:assert/strict";
import { after, test } from "node:test";
import { buildApp } from "../src/app.js";

const app = await buildApp();

after(async () => {
  await app.close();
});

test("protected project routes fail closed when database is unavailable", async () => {
  const response = await app.inject({ method: "GET", url: "/projects" });
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.json(), { error: "database_unavailable" });
});

test("API key verification fails closed when database is unavailable", async () => {
  const response = await app.inject({
    method: "GET",
    url: "/v1/project",
    headers: { "x-logabase-key": "lgb_example" },
  });
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.json(), { error: "database_unavailable" });
});

test("storage endpoints fail closed when database is unavailable", async () => {
  const response = await app.inject({
    method: "GET",
    url: "/projects/00000000-0000-4000-8000-000000000000/storage",
  });
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.json(), { error: "database_unavailable" });
});

test("database table routes fail closed when database is unavailable", async () => {
  const response = await app.inject({
    method: "GET",
    url: "/projects/00000000-0000-4000-8000-000000000000/database/tables",
  });
  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.json(), { error: "database_unavailable" });
});

test("dashboard route serves the LOGABASE console", async () => {
  const response = await app.inject({ method: "GET", url: "/dashboard" });
  assert.equal(response.statusCode, 200);
  assert.match(response.headers["content-type"] ?? "", /text\/html/);
  assert.match(response.body, /LOGABASE/);
});
