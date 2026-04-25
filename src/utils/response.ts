/**
 * Response Helpers
 *
 * Standardized response envelope for all API endpoints.
 * Every response MUST include `success: true/false`.
 * Data can use domain-specific keys (token, user, combo, etc.)
 * alongside the `success` field.
 *
 * @module utils/response
 */

import type { Response } from "express";

/**
 * Send a success response (200)
 * @example sendSuccess(res, { user, token, message: "Login successful" })
 * @example sendSuccess(res, { data: items, total: items.length })
 */
function sendSuccess(res: Response, body: Record<string, unknown> = {}): void {
  res.json({ success: true, ...body });
}

/**
 * Send a created response (201)
 * @example sendCreated(res, { data: newItem, message: "Created" })
 */
function sendCreated(res: Response, body: Record<string, unknown> = {}): void {
  res.status(201).json({ success: true, ...body });
}

export {
  sendSuccess,
  sendCreated,
};
