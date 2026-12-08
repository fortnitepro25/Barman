const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const serverDirectory = path.resolve(__dirname, "..");
const testRunId = `${process.pid}-${Date.now()}`;
const databaseName = `backend-test-${testRunId}.db`;
const sessionDatabaseName = `backend-test-sessions-${testRunId}.db`;
const databaseFiles = [
  databaseName,
  `${databaseName}-journal`,
  `${databaseName}-shm`,
  `${databaseName}-wal`,
  sessionDatabaseName,
  `${sessionDatabaseName}-journal`,
  `${sessionDatabaseName}-shm`,
  `${sessionDatabaseName}-wal`,
].map((file) => path.join(serverDirectory, file));

const environment = {
  ...process.env,
  DATABASE_URL: `file:${path.join(serverDirectory, databaseName).replace(/\\/g, "/")}`,
  SESSION_DB: sessionDatabaseName,
  SESSION_SECRET: "test-session-secret-with-more-than-thirty-two-characters",
  SETUP_CODE: "test-setup-code",
  NODE_ENV: "test",
};

function runNodeScript(args) {
  const result = spawnSync(process.execPath, args, {
    cwd: serverDirectory,
    env: environment,
    stdio: "inherit",
  });

  if (result.error) throw result.error;
  return result.status ?? 1;
}

function cleanup() {
  for (const file of databaseFiles) {
    fs.rmSync(file, { force: true });
  }
}

let exitCode = 1;

try {
  cleanup();

  exitCode = runNodeScript([
    path.join(serverDirectory, "node_modules", "prisma", "build", "index.js"),
    "migrate",
    "deploy",
  ]);

  if (exitCode === 0) {
    exitCode = runNodeScript(["--test", "test/app.test.js"]);
  }
} catch (error) {
  console.error(error);
} finally {
  cleanup();
}

process.exitCode = exitCode;
