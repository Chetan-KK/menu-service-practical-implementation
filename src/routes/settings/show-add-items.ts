/**
 * Show Add Items Settings Router
 *
 * Controls whether the "Add Items" button/section is visible in the UI
 *
 * When enabled (default): Users can add new items through the UI
 * When disabled: Add items functionality is hidden from the UI
 */

import type { Request, Response } from "express";

const express = require("express");
const { getPrismaClient, getLogger } = require("../../lib");
const { asyncHandler } = require("../../utils/async-handler");
const { ValidationError } = require("../../lib/errors");

const router = express.Router();
const logger = getLogger("settings:show-add-items");

// Note: auth middleware is applied in parent router (settings.js)

/**
 * GET /api/settings/show-add-items
 * Get current show add items setting
 */
router.get("/", asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as any).user.userId;
  const prisma = getPrismaClient();

  const profile = await prisma.user_profiles.findUnique({
    where: { userId: userId },
    select: { showAddItems: true },
  });

  const isEnabled = profile?.showAddItems ?? true;

  res.json({
    success: true,
    show_add_items: isEnabled,
    description: isEnabled
      ? "Add items button is visible. Users can add new items through the UI."
      : "Add items button is hidden. Users cannot add new items through the UI.",
  });
}));

/**
 * PUT /api/settings/show-add-items
 * Toggle show add items visibility
 *
 * Body: { "enabled": true/false }
 */
router.put("/", asyncHandler(async (req: Request, res: Response) => {
  const { enabled } = req.body;
  const userId = (req as any).user.userId;

  if (typeof enabled !== "boolean") {
    throw new ValidationError("Invalid input. 'enabled' must be a boolean (true or false)");
  }

  const prisma = getPrismaClient();

  const profile = await prisma.user_profiles.upsert({
    where: { userId: userId },
    update: {
      showAddItems: enabled,
      updatedAt: new Date(),
    },
    create: {
      id: require("crypto").randomUUID(),
      userId: userId,
      showAddItems: enabled,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    select: {
      showAddItems: true,
    },
  });

  logger.info(`Show add items set to ${enabled} for user ${userId}`);

  res.json({
    success: true,
    message: enabled
      ? "Add items button is now visible. Users can add new items through the UI."
      : "Add items button is now hidden. Users cannot add new items through the UI.",
    show_add_items: profile.showAddItems,
    ui_impact: enabled
      ? "Add items button/section will be displayed in the interface"
      : "Add items button/section will be hidden from the interface",
  });
}));

module.exports = router;
