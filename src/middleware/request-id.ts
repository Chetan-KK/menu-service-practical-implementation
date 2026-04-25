/**
 * Request ID Middleware
 *
 * Assigns a unique correlation ID to every request for distributed tracing.
 * - Reads `X-Request-ID` header from upstream (load balancer, api-service)
 * - Falls back to `crypto.randomUUID()` if not present
 * - Attaches to `req.id` and sets `X-Request-ID` on the response
 *
 * @module middleware/request-id
 */

import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";

const REQUEST_ID_HEADER = "x-request-id";

/**
 * Middleware that ensures every request has a correlation ID.
 */
const requestId = (req: Request, res: Response, next: NextFunction): void => {
  const id =
    (req.headers[REQUEST_ID_HEADER] as string) || crypto.randomUUID();
  (req as Request & { id: string }).id = id;
  res.setHeader("X-Request-ID", id);
  next();
};

module.exports = { requestId };
