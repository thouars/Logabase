import assert from "node:assert/strict";
import { after, test } from "node:test";
import { buildApp } from "../src/app.js";

const app = await buildApp();

after(async () => {
  await app.close();
});

test("GET /health reports the API as available", async () => {
  const response = await app.inject({
    method: "GET",
    url: "/health",
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), {
    status: "ok",
    service: "LOGABASE API",
    version: "0.1.0",
  });
});
