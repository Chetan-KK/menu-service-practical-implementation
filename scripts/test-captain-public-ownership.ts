import assert from "node:assert/strict";

const express = require("express");
const publicRouter = require("../src/routes/public");

async function run(): Promise<void> {
  const app = express();
  app.use("/api/public", publicRouter);

  const server = await new Promise<any>((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });

  const address = server.address();
  const port = typeof address === "object" && address ? address.port : null;

  if (!port) {
    server.close();
    throw new Error("Unable to start test server");
  }

  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/public/demo/captain-mode`);
    const payload = (await response.json()) as Record<string, unknown>;

    assert.equal(response.status, 409, "Expected ownership-enforced captain mode route to return 409");
    assert.equal(payload.code, "CAPTAIN_OWNERSHIP_ENFORCED", "Expected captain ownership code");
    assert.equal(
      (payload.target as { path?: string }).path,
      "/v1/captain/public/demo/captain-mode",
      "Expected canonical captain public target path",
    );

    console.log("Captain public ownership route check passed.");
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error: Error | null | undefined) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
