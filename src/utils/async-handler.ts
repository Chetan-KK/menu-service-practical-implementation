/**
 * Async Handler Wrapper
 *
 * Wraps async route handlers to automatically catch errors
 * and forward them to the centralized error handler via next().
 *
 * Eliminates repetitive try/catch boilerplate in every route handler.
 *
 * @module utils/async-handler
 *
 * @example
 * const { asyncHandler } = require("../utils/async-handler");
 *
 * router.get("/", asyncHandler(async (req, res) => {
 *   const data = await Model.findMany();
 *   res.json({ success: true, data });
 * }));
 */

import type { Request, Response, NextFunction, RequestHandler } from "express";

/**
 * Wrap an async route handler to catch rejected promises
 * and forward errors to Express error handling middleware.
 */
const asyncHandler = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
): RequestHandler => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

export { asyncHandler };
