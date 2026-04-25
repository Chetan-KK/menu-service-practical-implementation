/**
 * Public Routes
 *
 * Unauthenticated endpoints for customer-facing menu features.
 * These are called by the frontend to check restaurant settings
 * without requiring user login.
 */

import type { Request, Response } from "express";

const express = require("express");
const router = express.Router();
const { getPrismaClient, getLogger } = require("../lib");
const { createStandardLimiter } = require("../config/rate-limiter");
const { asyncHandler } = require("../utils/async-handler");
const { ValidationError, NotFoundError } = require("../lib/errors");

const logger = getLogger("public");

// Rate limit public endpoints (30 requests per minute)
const publicLimiter = createStandardLimiter(1, 30, "public");
router.use(publicLimiter);

/**
 * Check if captain mode is enabled for a restaurant
 * GET /api/public/:subdomain/captain-mode
 *
 * Legacy compatibility endpoint for customer-facing ordering mode checks.
 */
router.get("/:subdomain/captain-mode", asyncHandler(async (req: Request, res: Response) => {
  const { subdomain } = req.params;

  if (!subdomain) {
    throw new ValidationError("Subdomain is required");
  }

  logger.info("[Public API] Captain mode ownership enforced", { subdomain });

  res.status(409).json({
    success: true,
    error: "Captain public mode ownership enforced: endpoint handled by operation service",
    code: "CAPTAIN_OWNERSHIP_ENFORCED",
    source: {
      service: "restronearme-menu-backend-service",
      method: req.method,
      path: req.originalUrl,
    },
    target: {
      service: "restronearme-operation-service",
      path: `/v1/captain/public/${subdomain}/captain-mode`,
    },
    hint: "Use captain canonical endpoint for this operation.",
  });
}));

/**
 * Check if takeaway is enabled for a restaurant
 * GET /api/public/:subdomain/takeaway
 *
 * Public endpoint – no authentication required.
 * Used by the customer-facing menu to show/hide the takeaway option.
 *
 * @param {string} subdomain - Restaurant subdomain
 * @returns {object} { success: true, data: { isTakeaway: boolean, message: string } }
 */
router.get("/:subdomain/takeaway", asyncHandler(async (req: Request, res: Response) => {
  const { subdomain } = req.params;

  if (!subdomain) {
    throw new ValidationError("Subdomain is required");
  }

  logger.info("[Public API] Check takeaway", { subdomain });

  const prisma = getPrismaClient();

  const restaurant = await prisma.users.findFirst({
    where: { subdomain },
    select: {
      id: true,
      user_profiles: {
        select: { isTakeaway: true },
      },
    },
  });

  if (!restaurant) {
    throw new NotFoundError("Restaurant not found");
  }

  const isTakeaway = restaurant.user_profiles?.isTakeaway === true;

  res.json({
    success: true,
    data: {
      isTakeaway,
      message: isTakeaway
        ? "Takeaway orders are available"
        : "Takeaway is not available at this restaurant",
    },
  });
}));

/**
 * Check if showAddItems is enabled for a restaurant
 * GET /api/public/:subdomain/show-add-items
 *
 * Public endpoint - no authentication required.
 */
router.get("/:subdomain/show-add-items", asyncHandler(async (req: Request, res: Response) => {
  const { subdomain } = req.params;

  if (!subdomain) {
    throw new ValidationError("Subdomain is required");
  }

  logger.info("[Public API] Check showAddItems", { subdomain });

  const prisma = getPrismaClient();
  const restaurant = await prisma.users.findFirst({
    where: { subdomain },
    select: {
      id: true,
      user_profiles: {
        select: { showAddItems: true },
      },
    },
  });

  if (!restaurant) {
    throw new NotFoundError("Restaurant not found");
  }

  const showAddItems = restaurant.user_profiles?.showAddItems === true;

  res.json({
    success: true,
    data: { showAddItems },
  });
}));

module.exports = router;
