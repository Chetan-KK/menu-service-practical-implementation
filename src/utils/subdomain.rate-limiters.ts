/**
 * Subdomain Rate Limiters
 *
 * Rate limiting middleware for subdomain endpoints.
 */

const { createRateLimiter } = require("../config/rate-limiter");

const subdomainCheckLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: {
    success: false,
    error: "rate_limit_exceeded",
    message: "Too many subdomain checks. Please try again later.",
  },
  prefix: "subdomain:check",
});

const subdomainBulkCheckLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 10,
  message: {
    success: false,
    error: "rate_limit_exceeded",
    message: "Too many bulk subdomain checks. Please try again later.",
  },
  prefix: "subdomain:bulk-check",
});

const subdomainSuggestionsLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message: {
    success: false,
    error: "rate_limit_exceeded",
    message: "Too many subdomain suggestion requests. Please try again later.",
  },
  prefix: "subdomain:suggestions",
});

const subdomainUpdateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 5,
  message: {
    success: false,
    error: "rate_limit_exceeded",
    message: "Too many subdomain updates. Please try again later.",
  },
  prefix: "subdomain:update",
});

const subdomainLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 60,
  message: {
    success: false,
    error: "rate_limit_exceeded",
    message: "Too many subdomain requests. Please try again later.",
  },
  prefix: "subdomain:general",
});

module.exports = {
  subdomainCheckLimiter,
  subdomainBulkCheckLimiter,
  subdomainSuggestionsLimiter,
  subdomainUpdateLimiter,
  subdomainLimiter,
};

export {};
