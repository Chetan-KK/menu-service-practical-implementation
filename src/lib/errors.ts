/**
 * Custom Error Classes
 *
 * Centralized error hierarchy for consistent error handling.
 * All errors extend AppError which distinguishes operational errors
 * (expected, like 404s) from programmer errors (bugs).
 *
 * Usage:
 *   throw new NotFoundError("Food item not found");
 *   throw new ValidationError("Name is required");
 *   throw new AuthenticationError("Invalid token");
 *
 * These are caught by the centralized error handler in config/security.js
 * which formats and logs them appropriately.
 */

/**
 * Base application error class
 * All custom errors extend this
 */
class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    statusCode: number,
    code?: string,
    isOperational = true,
  ) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code || this.constructor.name;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * 400 Bad Request — validation failures, malformed input
 */
class ValidationError extends AppError {
  constructor(message = "Validation failed", code = "VALIDATION_ERROR") {
    super(message, 400, code);
  }
}

/**
 * 401 Unauthorized — missing or invalid credentials
 */
class AuthenticationError extends AppError {
  constructor(message = "Authentication required", code = "AUTH_ERROR") {
    super(message, 401, code);
  }
}

/**
 * 403 Forbidden — authenticated but not permitted
 */
class ForbiddenError extends AppError {
  constructor(message = "Access denied", code = "FORBIDDEN") {
    super(message, 403, code);
  }
}

/**
 * 404 Not Found — resource does not exist
 */
class NotFoundError extends AppError {
  constructor(message = "Resource not found", code = "NOT_FOUND") {
    super(message, 404, code);
  }
}

/**
 * 409 Conflict — duplicate resource, name collision
 */
class ConflictError extends AppError {
  constructor(message = "Resource already exists", code = "CONFLICT") {
    super(message, 409, code);
  }
}

/**
 * 429 Too Many Requests — rate limit exceeded
 */
class RateLimitError extends AppError {
  constructor(
    message = "Too many requests, please try again later",
    code = "RATE_LIMITED",
  ) {
    super(message, 429, code);
  }
}

export {
  AppError,
  ValidationError,
  AuthenticationError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  RateLimitError,
};
