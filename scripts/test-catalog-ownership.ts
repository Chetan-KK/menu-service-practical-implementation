import assert from "node:assert/strict";

const { enforceCatalogOwnership } = require("../src/middleware/catalog-ownership");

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

type CatalogMiddleware = (
  req: MockRequest,
  res: {
    status: (code: number) => { json: (body: Record<string, unknown>) => unknown };
  },
  next: () => void,
) => unknown;

function invokeMiddleware(middleware: CatalogMiddleware, req: MockRequest): MiddlewareResult {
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

function run(): void {
  const categoriesMiddleware = enforceCatalogOwnership("categories") as CatalogMiddleware;
  const fooditemsMiddleware = enforceCatalogOwnership("fooditems") as CatalogMiddleware;

  const readResult = invokeMiddleware(categoriesMiddleware, {
    method: "GET",
    originalUrl: "/api/categories",
    path: "/",
  });

  assert.equal(readResult.nextCalled, true, "Read requests should pass through ownership middleware");
  assert.equal(readResult.statusCode, 200, "Read requests should not be blocked");

  const writeResult = invokeMiddleware(fooditemsMiddleware, {
    method: "POST",
    originalUrl: "/api/fooditems",
    path: "/",
  });

  assert.equal(writeResult.nextCalled, false, "Mutating requests should be blocked by default");
  assert.equal(writeResult.statusCode, 409, "Mutating requests should return conflict");
  assert.equal(writeResult.body?.code, "CATALOG_OWNERSHIP_ENFORCED", "Expected catalog ownership code");
  assert.equal(
    (writeResult.body?.target as { path?: string }).path,
    "/v1/catalog/fooditems/",
    "Mutating request should point to canonical catalog target",
  );

  console.log("Catalog ownership middleware checks passed.");
}

run();
