/**
 * Lib Index - Re-exports all library modules
 */

const {
  getPrismaClient,
  connectDatabase,
  disconnectDatabase,
  checkDatabaseHealth,
} = require("./db");
const { getLogger } = require("./logger");
const { CircuitBreaker, createCircuitBreaker } = require("./circuit-breaker");
const {
  AppError,
  ValidationError,
  AuthenticationError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  RateLimitError,
} = require("./errors");

export {
  getPrismaClient,
  connectDatabase,
  disconnectDatabase,
  checkDatabaseHealth,
  getLogger,
  CircuitBreaker,
  createCircuitBreaker,
  AppError,
  ValidationError,
  AuthenticationError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  RateLimitError,
};
