/**
 * Request Body Size Limits Middleware
 *
 * Implements per-endpoint body size limits to prevent memory exhaustion.
 * Different endpoints have different requirements:
 * - Image uploads: 50MB (high-resolution images)
 * - Auth endpoints: 100KB (credentials only)
 * - General API: 10MB (default)
 * - Tiny endpoints: 10KB (simple toggles/flags)
 *
 * Benefits:
 * - Prevents memory exhaustion from large payloads
 * - Protects against DoS attacks via large requests
 * - Optimizes memory usage per endpoint type
 */

import type { Request, Response, NextFunction, RequestHandler } from "express";

const express = require("express");

interface BodySizeError extends Error {
  type?: string;
  limit?: number;
  length?: number;
}

interface RawBodyRequest extends Request {
  rawBody?: string;
}

/**
 * Create body parser with specific size limit
 */
function createBodyLimit(limit: string, type: string = "json"): RequestHandler {
  if (type === "json") {
    return express.json({
      limit,
      verify: (
        req: RawBodyRequest,
        _res: Response,
        buf: Buffer,
        encoding?: string
      ) => {
        // Store raw body for verification if needed
        req.rawBody = buf.toString((encoding || "utf8") as BufferEncoding);
      },
    });
  } else if (type === "urlencoded") {
    return express.urlencoded({
      limit,
      extended: true,
      verify: (
        req: RawBodyRequest,
        _res: Response,
        buf: Buffer,
        encoding?: string
      ) => {
        req.rawBody = buf.toString((encoding || "utf8") as BufferEncoding);
      },
    });
  }

  throw new Error(`Unknown body parser type: ${type}`);
}

/**
 * Predefined body size limit constants for different use cases
 */
const BodySizeLimits = {
  /** For image/file upload endpoints (50MB) */
  LARGE_UPLOAD: "50mb",

  /** For authentication endpoints (100KB) — login, register, OTP */
  AUTH: "100kb",

  /** For general API endpoints (10MB) — default for most operations */
  DEFAULT: "10mb",

  /** For very small endpoints (10KB) — simple status updates, flags */
  TINY: "10kb",

  /** For menu item creation/update (1MB) — items with descriptions */
  MENU: "1mb",
} as const;

/**
 * Create body parser for auth endpoints (100KB limit)
 */
const authBodyParser = (): RequestHandler[] => [
  createBodyLimit(BodySizeLimits.AUTH, "json"),
  createBodyLimit(BodySizeLimits.AUTH, "urlencoded"),
];

/**
 * Create body parser for menu endpoints (1MB limit)
 */
const menuBodyParser = (): RequestHandler[] => [
  createBodyLimit(BodySizeLimits.MENU, "json"),
  createBodyLimit(BodySizeLimits.MENU, "urlencoded"),
];

/**
 * Create body parser for general endpoints (10MB limit)
 */
const defaultBodyParser = (): RequestHandler[] => [
  createBodyLimit(BodySizeLimits.DEFAULT, "json"),
  createBodyLimit(BodySizeLimits.DEFAULT, "urlencoded"),
];

/**
 * Create body parser for tiny endpoints (10KB limit)
 */
const tinyBodyParser = (): RequestHandler[] => [
  createBodyLimit(BodySizeLimits.TINY, "json"),
  createBodyLimit(BodySizeLimits.TINY, "urlencoded"),
];

/**
 * Custom error handler for body size limit exceeded
 */
function bodySizeLimitErrorHandler(
  err: BodySizeError,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (err.type === "entity.too.large") {
    res.status(413).json({
      success: false,
      error: "payload_too_large",
      message: "Request body exceeds size limit",
      details: {
        limit: err.limit,
        received: err.length,
        endpoint: req.path,
      },
    });
    return;
  }

  next(err);
}

/**
 * Middleware factory for specific size limits
 */
function withBodyLimit(limit: string): RequestHandler[] {
  return [createBodyLimit(limit, "json"), createBodyLimit(limit, "urlencoded")];
}

module.exports = {
  BodySizeLimits,
  authBodyParser,
  menuBodyParser,
  defaultBodyParser,
  tinyBodyParser,
  withBodyLimit,
  bodySizeLimitErrorHandler,
  createBodyLimit,
};
