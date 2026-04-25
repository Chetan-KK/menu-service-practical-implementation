/**
 * Takeaway Settings Routes
 *
 * Controls whether the restaurant offers takeaway / pickup orders.
 *
 * When enabled : Customers see a takeaway option on the public menu.
 * When disabled: Takeaway option is hidden (default: disabled).
 *
 * Base URL  : /api/settings/takeaway
 * Auth      : Required (enforced by parent settings.js)
 */

import type { Request, Response } from "express";

const express = require("express");
const router = express.Router();
const { getPrismaClient, getLogger } = require("../../lib");
const { asyncHandler } = require("../../utils/async-handler");
const { ValidationError } = require("../../lib/errors");

const logger = getLogger("settings:takeaway");

/**
 * GET /api/settings/takeaway
 * Get current takeaway setting
 */
router.get("/", asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as any).user.userId;

  const profile = await getPrismaClient().user_profiles.findUnique({
    where: { userId: userId },
    select: { isTakeaway: true },
  });

  const isTakeaway = profile?.isTakeaway ?? false;

  res.json({
    success: true,
    is_takeaway: isTakeaway,
    description: isTakeaway
      ? "Takeaway is enabled. Customers can place takeaway / pickup orders."
      : "Takeaway is disabled. Takeaway option is not shown to customers.",
  });
}));

/**
 * PUT /api/settings/takeaway
 * Enable or disable takeaway
 *
 * Body: { "enabled": true/false }
 */
router.put("/", asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as any).user.userId;
  const { enabled } = req.body;

  if (typeof enabled !== "boolean") {
    throw new ValidationError("Invalid input. 'enabled' must be a boolean (true or false)");
  }

  const prisma = getPrismaClient();

  const profile = await prisma.user_profiles.upsert({
    where: { userId: userId },
    update: {
      isTakeaway: enabled,
      updatedAt: new Date(),
    },
    create: {
      id: require("crypto").randomUUID(),
      userId: userId,
      isTakeaway: enabled,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    select: { isTakeaway: true },
  });

  const msg = enabled
    ? "Takeaway enabled successfully. Customers can now place takeaway / pickup orders."
    : "Takeaway disabled successfully. Takeaway option is now hidden from customers.";

  logger.info(`Takeaway set to ${enabled} for user ${userId}`);

  res.json({
    success: true,
    message: msg,
    is_takeaway: profile.isTakeaway,
  });
}));

module.exports = router;
