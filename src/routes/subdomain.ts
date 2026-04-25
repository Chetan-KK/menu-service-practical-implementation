import type { Request, Response } from "express";

const express = require("express");
const { getSubdomainService } = require("../services/subdomain.service");
const { authenticate } = require("../middleware/auth");
const { getPrismaClient, getLogger } = require("../lib");
const { asyncHandler } = require("../utils/async-handler");
const {
  ValidationError,
  NotFoundError,
  ConflictError,
} = require("../lib/errors");
const logger = getLogger("subdomain-routes");

const throwUsersOwnershipError = () => {
  const error = new ValidationError(
    "Users ownership enforced: subdomain writes are disabled in menu service. Use core service users endpoints."
  ) as Error & { code?: string };
  error.code = "USERS_OWNERSHIP_ENFORCED";
  throw error;
};
const router = express.Router();

/**
 * @route   GET /api/subdomain/check/:subdomain
 * @desc    Check if a subdomain is available
 * @access  Private (requires authentication)
 */
router.get(
  "/check/:subdomain",
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { subdomain } = req.params;

    if (!subdomain) {
      throw new ValidationError("Subdomain parameter is required");
    }

    const subdomainService = getSubdomainService();
    const result = await subdomainService.checkAvailability(subdomain);

    return res.json({
      success: true,
      subdomain: (subdomain as string).toLowerCase().trim(),
      available: result.available,
      reason: result.reason,
      message: result.available
        ? "Subdomain is available"
        : getReasonMessage(result.reason),
    });
  }),
);

/**
 * @route   POST /api/subdomain/check
 * @desc    Check if a subdomain is available (POST version for body data)
 * @access  Private (requires authentication)
 */
router.post(
  "/check",
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { subdomain } = req.body;

    if (!subdomain) {
      throw new ValidationError("Subdomain field is required");
    }

    const subdomainService = getSubdomainService();
    const result = await subdomainService.checkAvailability(subdomain);

    return res.json({
      success: true,
      subdomain: (subdomain as string).toLowerCase().trim(),
      available: result.available,
      reason: result.reason,
      message: result.available
        ? "Subdomain is available"
        : getReasonMessage(result.reason),
    });
  }),
);

/**
 * @route   POST /api/subdomain/bulk-check
 * @desc    Check availability of multiple subdomains at once
 * @access  Private (requires authentication)
 */
router.post(
  "/bulk-check",
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { subdomains } = req.body;

    if (!Array.isArray(subdomains)) {
      throw new ValidationError("Subdomains must be an array");
    }

    if (subdomains.length === 0) {
      throw new ValidationError("At least one subdomain is required");
    }

    if (subdomains.length > 50) {
      throw new ValidationError(
        "Maximum 50 subdomains allowed per request",
      );
    }

    const subdomainService = getSubdomainService();
    const results = await subdomainService.bulkCheckAvailability(subdomains);

    return res.json({
      success: true,
      count: Object.keys(results).length,
      results,
    });
  }),
);

/**
 * @route   GET /api/subdomain/suggestions/:subdomain
 * @desc    Get alternative subdomain suggestions if the desired one is taken
 * @access  Private (requires authentication)
 */
router.get(
  "/suggestions/:subdomain",
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { subdomain } = req.params;
    const limit = Math.min(parseInt(req.query.limit as string) || 10, 20);
    const includeMetadata = req.query.metadata === "true";

    if (!subdomain) {
      throw new ValidationError("Subdomain parameter is required");
    }

    const subdomainService = getSubdomainService();

    // First check if the original is available
    const originalCheck = await subdomainService.checkAvailability(subdomain);

    if (originalCheck.available) {
      return res.json({
        success: true,
        subdomain: (subdomain as string).toLowerCase().trim(),
        available: true,
        suggestions: [],
        message: "Original subdomain is available",
      });
    }

    // Generate intelligent suggestions
    const suggestions = await subdomainService.generateSuggestions(
      subdomain,
      limit,
    );

    // Format response based on metadata flag
    if (includeMetadata) {
      return res.json({
        success: true,
        subdomain: (subdomain as string).toLowerCase().trim(),
        available: false,
        count: suggestions.length,
        suggestions: suggestions.map((s: any) => ({
          subdomain: s.subdomain,
          score: s.score,
          strategy: s.strategy,
          confidence:
            s.score > 70 ? "high" : s.score > 50 ? "medium" : "low",
        })),
        message: `Found ${suggestions.length} available alternatives`,
        metadata: {
          total_candidates_checked: suggestions.length,
          strategies_used: [...new Set(suggestions.map((s: any) => s.strategy))],
          average_score:
            suggestions.reduce((sum: number, s: any) => sum + s.score, 0) /
            suggestions.length,
        },
      });
    } else {
      return res.json({
        success: true,
        subdomain: (subdomain as string).toLowerCase().trim(),
        available: false,
        suggestions: suggestions.map((s: any) => ({
          subdomain: s.subdomain,
          quality:
            s.score > 70 ? "excellent" : s.score > 50 ? "good" : "fair",
        })),
        message: `Found ${suggestions.length} available alternatives`,
      });
    }
  }),
);

/**
 * @route   GET /api/subdomain/validate/:subdomain
 * @desc    Validate subdomain format without checking availability
 * @access  Public
 */
router.get(
  "/validate/:subdomain",
  asyncHandler(async (req: Request, res: Response) => {
    const { subdomain } = req.params;

    if (!subdomain) {
      throw new ValidationError("Subdomain parameter is required");
    }

    const subdomainService = getSubdomainService();
    const normalized = subdomainService.normalizeSubdomain(subdomain);
    const validation = subdomainService.validateSubdomainFormat(normalized);

    // Check reserved and blacklisted
    const isReserved = subdomainService.isReserved(normalized);
    const isBlacklisted = subdomainService.isBlacklisted(normalized);

    return res.json({
      success: true,
      subdomain: normalized,
      valid: validation.valid && !isReserved && !isBlacklisted,
      formatValid: validation.valid,
      isReserved,
      isBlacklisted,
      reason: !validation.valid
        ? validation.reason
        : isReserved
          ? "subdomain_reserved"
          : isBlacklisted
            ? "subdomain_not_allowed"
            : null,
      message:
        validation.valid && !isReserved && !isBlacklisted
          ? "Subdomain format is valid"
          : getReasonMessage(
              validation.reason ||
                (isReserved
                  ? "subdomain_reserved"
                  : "subdomain_not_allowed"),
            ),
    });
  }),
);

/**
 * @route   PUT /api/subdomain/update
 * @desc    Update subdomain for authenticated user
 * @access  Private (requires authentication)
 * @body    { subdomain: string }
 */
router.put(
  "/update",
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const { subdomain } = req.body;
    const userId = (req as any).user.userId;

    // Validate input
    if (!subdomain) {
      throw new ValidationError("Subdomain field is required");
    }

    const prisma = getPrismaClient();

    // Get current user with their subdomain
    const currentUser = await prisma.users.findUnique({
      where: { id: userId },
      select: { subdomain: true, email: true },
    });

    if (!currentUser) {
      throw new NotFoundError("User not found");
    }

    // Normalize new subdomain
    const subdomainService = getSubdomainService();
    const normalized = subdomainService.normalizeSubdomain(subdomain);

    // Check if trying to update to the same subdomain
    if (currentUser.subdomain === normalized) {
      throw new ValidationError(
        "New subdomain is the same as current subdomain",
      );
    }

    // Check availability (validates format, reserved, blacklist, and uniqueness)
    const availability = await subdomainService.checkAvailability(normalized);

    if (!availability.available) {
      throw new ConflictError(getReasonMessage(availability.reason));
    }

    // Update subdomain in database
    throwUsersOwnershipError();
  }),
);

/**
 * @route   GET /api/subdomain/cache/stats
 * @desc    Get cache statistics (for monitoring/debugging)
 * @access  Private (requires authentication)
 */
router.get(
  "/cache/stats",
  authenticate,
  asyncHandler(async (req: Request, res: Response) => {
    const subdomainService = getSubdomainService();
    const stats = subdomainService.getCacheStats();

    return res.json({
      success: true,
      cache: stats,
    });
  }),
);

/**
 * Helper function to get user-friendly error messages
 */
function getReasonMessage(reason: string): string {
  const messages: Record<string, string> = {
    subdomain_taken: "This subdomain is already taken",
    subdomain_reserved: "This subdomain is reserved and cannot be used",
    subdomain_not_allowed: "This subdomain is not allowed",
    subdomain_required: "Subdomain is required",
    subdomain_too_short: "Subdomain must be at least 3 characters long",
    subdomain_too_long: "Subdomain must not exceed 63 characters",
    subdomain_invalid_format:
      "Subdomain can only contain lowercase letters, numbers, and hyphens. It cannot start or end with a hyphen.",
  };

  return messages[reason] || "Subdomain is not available";
}

module.exports = router;
