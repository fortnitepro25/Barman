const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const app = require("../src/app");

let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("health endpoint reports the application status", async () => {
  const response = await fetch(`${baseUrl}/api/health`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    status: "ok",
    application: "BARMAN",
  });
});

test("management endpoints reject unauthenticated requests", async () => {
  const response = await fetch(`${baseUrl}/api/reservations`);

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { error: "Please log in first." });
});

test("public reservation endpoint validates required fields", async () => {
  const response = await fetch(`${baseUrl}/api/public/test/reservations`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    error: "Please fill in all required fields.",
  });
});
