/**
 * Pagination Utility
 *
 * Safely parse and cap pagination parameters to prevent memory exhaustion attacks.
 */

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const DEFAULT_PAGE = 1;

interface PaginationQuery {
  limit?: string | number;
  page?: string | number;
  offset?: string | number;
}

interface PaginationOptions {
  maxLimit?: number;
  defaultLimit?: number;
}

interface PaginationParams {
  limit: number;
  offset: number;
  page: number;
  skip: number;
  take: number;
}

interface PaginationMeta {
  total: number;
  limit: number;
  offset: number;
  page: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/**
 * Parse and validate pagination parameters
 */
function parsePagination(
  query: PaginationQuery,
  options: PaginationOptions = {},
): PaginationParams {
  const maxLimit = options.maxLimit || MAX_LIMIT;
  const defaultLimit = options.defaultLimit || DEFAULT_LIMIT;

  // Parse limit
  let limit = parseInt(String(query.limit)) || defaultLimit;

  // Cap limit at maximum
  if (limit > maxLimit) {
    limit = maxLimit;
  }

  // Ensure limit is positive
  if (limit < 1) {
    limit = defaultLimit;
  }

  // Parse page (1-indexed)
  let page = parseInt(String(query.page)) || DEFAULT_PAGE;
  if (page < 1) {
    page = DEFAULT_PAGE;
  }

  // Parse offset
  let offset = parseInt(String(query.offset));

  // If offset not provided, calculate from page
  if (isNaN(offset)) {
    offset = (page - 1) * limit;
  }

  // Ensure offset is non-negative
  if (offset < 0) {
    offset = 0;
  }

  return {
    limit,
    offset,
    page,
    skip: offset, // Alias for Prisma
    take: limit, // Alias for Prisma
  };
}

/**
 * Generate pagination metadata for responses
 */
function getPaginationMeta(
  total: number,
  params: PaginationParams,
): PaginationMeta {
  const { limit, offset, page } = params;

  const totalPages = Math.ceil(total / limit);
  const currentPage = page;
  const hasNextPage = currentPage < totalPages;
  const hasPreviousPage = currentPage > 1;

  return {
    total,
    limit,
    offset,
    page: currentPage,
    totalPages,
    hasNextPage,
    hasPreviousPage,
  };
}

export {
  parsePagination,
  getPaginationMeta,
  DEFAULT_LIMIT,
  MAX_LIMIT,
};
