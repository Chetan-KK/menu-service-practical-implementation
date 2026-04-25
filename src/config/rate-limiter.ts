/**
 * Centralized Rate Limiter Configuration
 *
 * In-memory rate limiting using express-rate-limit's built-in MemoryStore.
 * Suitable for single-instance deployments.
 * If scaling to multiple instances, swap to a Redis/Postgres-backed store.
 *
 * @module config/rate-limiter
 */

import type { Request, Response, NextFunction } from "express";

const rateLimit = require("express-rate-limit");

interface RateLimiterOptions {
  windowMs: number;
  max: number;
  message: string | Record<string, unknown>;
  skipSuccessfulRequests?: boolean;
  keyGenerator?: (req: Request) => string;
}

/**
 * Create a rate limiter
 */
function createRateLimiter(options: RateLimiterOptions) {
  const {
    windowMs,
    max,
    message,
    skipSuccessfulRequests = false,
    keyGenerator,
  } = options;

  const rateLimitConfig: Record<string, unknown> = {
    windowMs,
    max,
    message: typeof message === "string" ? { error: message } : message,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests,
    handler: (_req: Request, res: Response, _next: NextFunction) => {
      res
        .status(429)
        .json(typeof message === "string" ? { error: message } : message);
    },
  };

  if (keyGenerator && typeof keyGenerator === "function") {
    rateLimitConfig.keyGenerator = keyGenerator;
  }

  return rateLimit(rateLimitConfig);
}

/**
 * Create a standard rate limiter with default settings
 */
function createStandardLimiter(
  windowMinutes: number,
  maxRequests: number,
  _prefix?: string,
) {
  return createRateLimiter({
    windowMs: windowMinutes * 60 * 1000,
    max: maxRequests,
    message: `Too many requests from this IP. Please try again in ${windowMinutes} minutes.`,
  });
}

export {
  createRateLimiter,
  createStandardLimiter,
};
