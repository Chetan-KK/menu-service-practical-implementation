/**
 * Category & General Rate Limiters
 *
 * Rate limiting for category and public endpoints.
 * Uses the centralized createRateLimiter factory.
 *
 * @module utils/rate-limiters
 */

import type { Request } from "express";

const { createRateLimiter } = require("../config/rate-limiter");

const categoryCreateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: "Too many category creation attempts. Please try again in 15 minutes.",
  prefix: "rl:cat-create",
  keyGenerator: (req: Request & { user?: { userId: string } }) =>
    req.user?.userId || req.ip,
});

const categoryUpdateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 50,
  message: "Too many category update attempts. Please try again in 15 minutes.",
  prefix: "rl:cat-update",
  keyGenerator: (req: Request & { user?: { userId: string } }) =>
    req.user?.userId || req.ip,
});

const publicEndpointLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: "Too many requests from this IP. Please try again in 15 minutes.",
  prefix: "rl:public",
});

const bulkOperationLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: "Too many bulk operations. Please try again in 15 minutes.",
  prefix: "rl:bulk",
  keyGenerator: (req: Request & { user?: { userId: string } }) =>
    req.user?.userId || req.ip,
});

module.exports = {
  categoryCreateLimiter,
  categoryUpdateLimiter,
  publicEndpointLimiter,
  bulkOperationLimiter,
};
