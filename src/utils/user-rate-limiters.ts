/**
 * User Rate Limiters
 *
 * Rate limiting middleware for user-related endpoints.
 */

import type { Request } from "express";

const { createRateLimiter } = require("../config/rate-limiter");

const subdomainCheckLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message:
    "Too many subdomain check requests from this IP. Please try again in 15 minutes.",
  skipSuccessfulRequests: true,
  prefix: "user:subdomain-check",
});

const userProfileLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message:
    "Too many profile requests from this IP. Please try again in 15 minutes.",
  keyGenerator: (req: Request & { user?: { userId: string } }) =>
    req.user ? `${req.user.userId}-${req.ip}` : req.ip,
  prefix: "user:profile",
});

const profileUpdateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 50,
  message:
    "Too many profile updates from this IP. Please try again in 15 minutes.",
  keyGenerator: (req: Request & { user?: { userId: string } }) =>
    req.user ? `${req.user.userId}-${req.ip}` : req.ip,
  prefix: "user:profile-update",
});

const dangerousOperationLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message:
    "Too many dangerous operations from this IP. Please try again in 1 hour.",
  keyGenerator: (req: Request & { user?: { userId: string } }) =>
    req.user ? `${req.user.userId}-${req.ip}` : req.ip,
  prefix: "user:dangerous-op",
});

module.exports = {
  subdomainCheckLimiter,
  userProfileLimiter,
  profileUpdateLimiter,
  dangerousOperationLimiter,
};
