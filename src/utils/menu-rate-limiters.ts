/**
 * Menu Rate Limiters
 *
 * Rate limiting for menu-specific endpoints.
 * Uses the centralized createRateLimiter factory.
 *
 * @module utils/menu-rate-limiters
 */

import type { Request } from "express";

const { createRateLimiter } = require("../config/rate-limiter");

const publicMenuLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 200,
  message: "Too many menu requests from this IP. Please try again in 15 minutes.",
  prefix: "rl:menu-public",
});

const groupedMenuLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: "Too many grouped menu requests from this IP. Please try again in 15 minutes.",
  prefix: "rl:menu-grouped",
});

const authCrudLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 500,
  message: "Too many requests from this IP. Please try again in 15 minutes.",
  prefix: "rl:menu-crud",
  keyGenerator: (req: Request & { user?: { userId: string } }) =>
    req.user ? `${req.user.userId}-${req.ip}` : req.ip,
});

const bulkOperationLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 50,
  message: "Too many bulk operations from this IP. Please try again in 15 minutes.",
  prefix: "rl:menu-bulk",
  keyGenerator: (req: Request & { user?: { userId: string } }) =>
    req.user ? `${req.user.userId}-${req.ip}` : req.ip,
});

module.exports = {
  publicMenuLimiter,
  groupedMenuLimiter,
  authCrudLimiter,
  bulkOperationLimiter,
};
