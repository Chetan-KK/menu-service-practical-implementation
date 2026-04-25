import assert from "node:assert/strict";

const { enforceCoreOwnership, enforceCoreOwnershipTarget } = require("../src/middleware/core-ownership");

type MockRequest = {
  method: string;
  originalUrl: string;
  path: string;
};

type MiddlewareResult = {
  statusCode: number;
  body: Record<string, unknown> | null;
  nextCalled: boolean;
};

type OwnershipMiddleware = (
  req: MockRequest,
  res: {
    status: (code: number) => { json: (body: Record<string, unknown>) => unknown };
  },
  next: () => void,
) => unknown;

function invokeMiddleware(middleware: OwnershipMiddleware, req: MockRequest): MiddlewareResult {
  let statusCode = 200;
  let body: Record<string, unknown> | null = null;
  let nextCalled = false;

  const res = {
    status(code: number) {
      statusCode = code;
      return {
        json(payload: Record<string, unknown>) {
          body = payload;
          return payload;
        },
      };
    },
  };

  middleware(req, res, () => {
    nextCalled = true;
  });

  return {
    statusCode,
    body,
    nextCalled,
  };
}

function assertOwnershipEnvelope(result: MiddlewareResult): void {
  assert.equal(result.statusCode, 409, "Expected ownership middleware to return 409");
  assert.equal(result.nextCalled, false, "Ownership middleware should not call next()");
  assert.ok(result.body, "Ownership middleware should return a JSON payload");
  assert.equal(result.body?.success, false, "Payload should indicate unsuccessful handling");
  assert.equal(result.body?.code, "CORE_OWNERSHIP_ENFORCED", "Payload should include ownership code");
}

function run(): void {
  const authMiddleware = enforceCoreOwnership("auth") as OwnershipMiddleware;
  const authResult = invokeMiddleware(authMiddleware, {
    method: "POST",
    originalUrl: "/api/auth/login",
    path: "/login",
  });

  assertOwnershipEnvelope(authResult);
  assert.equal(
    (authResult.body?.target as { path?: string }).path,
    "/v1/core/auth/login",
    "Auth route should map to canonical core auth endpoint",
  );

  const contactMiddleware = enforceCoreOwnershipTarget("/v1/core/user/contact-info") as OwnershipMiddleware;
  const contactResult = invokeMiddleware(contactMiddleware, {
    method: "PUT",
    originalUrl: "/api/settings/contact",
    path: "/",
  });

  assertOwnershipEnvelope(contactResult);
  assert.equal(
    (contactResult.body?.target as { path?: string }).path,
    "/v1/core/user/contact-info",
    "Contact route should map to canonical core contact endpoint",
  );

  const dangerMiddleware = enforceCoreOwnershipTarget((request: MockRequest) => {
    const loweredPath = request.path.toLowerCase();
    if (loweredPath === "/reset-all") {
      return "/v1/core/user/reset-hotel-data";
    }
    if (loweredPath === "/delete-account") {
      return "/v1/core/user/delete-account";
    }
    return `/v1/core/user${request.path}`;
  }) as OwnershipMiddleware;

  const deleteAccountResult = invokeMiddleware(dangerMiddleware, {
    method: "DELETE",
    originalUrl: "/api/settings/danger/delete-account",
    path: "/delete-account",
  });

  assertOwnershipEnvelope(deleteAccountResult);
  assert.equal(
    (deleteAccountResult.body?.target as { path?: string }).path,
    "/v1/core/user/delete-account",
    "Danger delete-account should map to canonical core delete-account endpoint",
  );

  console.log("Core ownership middleware checks passed.");
}

run();
