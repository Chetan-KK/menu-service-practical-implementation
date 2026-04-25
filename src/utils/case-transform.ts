/**
 * Case Transform Utility
 *
 * Industry-standard approach: snake_case in DB, camelCase in API.
 * Transforms Prisma output (snake_case) to API responses (camelCase)
 * and normalizes API request bodies to snake_case for DB operations.
 *
 * Applied at the route/service boundary — NOT in models (to avoid
 * double-transformation).
 */

/**
 * Convert a snake_case string to camelCase
 */
function snakeToCamel(str: string): string {
  if (typeof str !== "string") { return str; }
  return str.replace(/_([a-z0-9])/g, (_, letter: string) => letter.toUpperCase());
}

/**
 * Convert a camelCase string to snake_case
 */
function camelToSnake(str: string): string {
  if (typeof str !== "string") { return str; }
  return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
}

/**
 * Recursively transform all keys in an object/array using a key transformer.
 */
function transformKeys(
  obj: unknown,
  transformer: (key: string) => string,
): unknown {
  if (obj === null || obj === undefined) { return obj; }
  if (obj instanceof Date) { return obj; }
  if (typeof obj === "bigint") { return Number(obj); }

  // Handle Prisma Decimal objects → Number
  if (
    typeof obj === "object" &&
    (obj as Record<string, unknown>).constructor?.name === "Decimal"
  ) {
    return Number(obj as object);
  }

  if (typeof obj !== "object") { return obj; }

  if (Array.isArray(obj)) {
    return obj.map((item) => transformKeys(item, transformer));
  }

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    const newKey = transformer(key);
    result[newKey] = transformKeys(value, transformer);
  }
  return result;
}

/**
 * Transform Prisma output (snake_case) → API response (camelCase)
 *
 * Also handles:
 * - Prisma Decimal → Number conversion
 * - BigInt → Number conversion
 * - Date objects preserved as-is
 */
function toApiResponse(data: unknown): unknown {
  return transformKeys(data, snakeToCamel);
}

/**
 * Transform API request body (camelCase) → DB format (snake_case)
 *
 * Accepts BOTH camelCase and snake_case inputs gracefully.
 * Already-snake_case keys pass through unchanged.
 */
function fromApiRequest(data: unknown): unknown {
  return transformKeys(data, camelToSnake);
}

/**
 * Selectively transform specific fields in an object.
 * Useful when you only want to rename certain keys without
 * touching the rest.
 */
function mapFields(
  obj: Record<string, unknown> | null | undefined,
  fieldMap: Record<string, string>,
): Record<string, unknown> | null | undefined {
  if (!obj || typeof obj !== "object") { return obj; }

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    const newKey = fieldMap[key] || key;
    result[newKey] = value;
  }
  return result;
}

/**
 * Convert Prisma Decimal fields to Number in an object.
 * Call this BEFORE toApiResponse if you need to ensure
 * decimals are numbers (toApiResponse does this automatically).
 */
function convertDecimals(
  obj: Record<string, unknown> | null | undefined,
  fields: string[],
): Record<string, unknown> | null | undefined {
  if (!obj || typeof obj !== "object") { return obj; }

  for (const field of fields) {
    if (obj[field] !== undefined && obj[field] !== null) {
      obj[field] = Number(obj[field]);
    }
  }
  return obj;
}

export {
  snakeToCamel,
  camelToSnake,
  transformKeys,
  toApiResponse,
  fromApiRequest,
  mapFields,
  convertDecimals,
};
