/**
 * Dangerous Operations Router
 *
 * ⚠️ WARNING: These operations are IRREVERSIBLE ⚠️
 *
 * Handles destructive operations:
 * - Delete ALL hotel data (food items, categories, profile, contacts)
 * - Reset user to first-time registration state
 * - Permanently delete user account
 *
 * Base URL: /api/settings/danger
 * Auth: Required (enforced by parent settings.js)
 */

import type { Request, Response } from "express";

const express = require("express");
const { getPrismaClient, getLogger } = require("../../lib");
const UserModel = require("../../models/user.model");
const { isValidPrismaId } = require("../../utils/prisma-utils");
const { asyncHandler } = require("../../utils/async-handler");
const { ValidationError, NotFoundError } = require("../../lib/errors");

const router = express.Router();
const logger = getLogger("settings:danger");

function throwUsersOwnershipError(routeName: string): never {
  const error = new ValidationError(
    `Users ownership enforced: ${routeName} users writes are disabled in menu service. Use core service users endpoints.`
  ) as Error & { code?: string };
  error.code = "USERS_OWNERSHIP_ENFORCED";
  throw error;
}

/**
 * DELETE /api/settings/danger/reset-all
 * Delete ALL hotel information and reset user to first-time registration state
 *
 * ⚠️ WARNING: This is a DANGEROUS operation that CANNOT be undone
 *
 * Deletes:
 * - All food items and categories
 * - All combos
 * - Business profile
 * - Contact information
 * - Subdomain
 *
 * Requires: confirmationCode = "DELETE_ALL_DATA"
 */
router.delete("/reset-all", asyncHandler(async (req: Request, res: Response) => {
  const { confirmationCode } = req.body;

  if (confirmationCode !== "DELETE_ALL_DATA") {
    throw new ValidationError(
      'Confirmation required. Please provide confirmationCode: "DELETE_ALL_DATA" in request body to confirm this irreversible action.'
    );
  }

  const userId = (req as any).user.userId;

  if (!isValidPrismaId(userId)) {
    throw new ValidationError("Invalid user ID format");
  }

  const prisma = getPrismaClient();

  // Catalog master entities are catalog-owned and are not deleted from menu service.
  const deletedFoodItemsCount = 0;
  const deletedCategoriesCount = 0;

  // Delete all combos
  const deletedCombos = await prisma.combos.deleteMany({
    where: { ownerId: userId },
  });

  // Delete all time slots
  const deletedTimeSlots = await prisma.time_slots.deleteMany({
    where: { ownerId: userId },
  });

  // Reset user subdomain
  throwUsersOwnershipError("settings/danger/reset-all");

  // Reset user profile
  await prisma.user_profiles
    .update({
      where: { userId: userId },
      data: {
        hotelName: null,
        address: null,
        aboutUs: null,
        googlemaplink: null,
        businessType: null,
        cuisineTypes: { set: [] },
        priceRange: null,
        businessSize: null,
        showAddItems: true,
        isTakeaway: false,
        updatedAt: new Date(),
      },
    })
    .catch(() => {}); // Ignore if profile doesn't exist

  // Reset contacts
  await prisma.user_contacts
    .update({
      where: { userId: userId },
      data: {
        phoneNumber: null,
        whatsappNumber: null,
        instagramLink: null,
        showPhoneNumber: true,
        showWhatsappNumber: true,
        updatedAt: new Date(),
      },
    })
    .catch(() => {}); // Ignore if contacts don't exist

  logger.warn(`CRITICAL: User data reset for user ${userId}`, {
    deletedFoodItems: deletedFoodItemsCount,
    deletedCategories: deletedCategoriesCount,
    deletedCombos: deletedCombos.count,
    deletedTimeSlots: deletedTimeSlots.count,
    note: "Catalog master deletion skipped in menu service due ownership boundary",
    timestamp: new Date().toISOString(),
    ip: req.ip,
  });

  res.json({
    success: true,
    message:
      "Hotel data reset successfully. User returned to first-time registration state.",
    deletedData: {
      foodItems: deletedFoodItemsCount,
      categories: deletedCategoriesCount,
      combos: deletedCombos.count,
      timeSlots: deletedTimeSlots.count,
    },
    catalogOwnershipNote:
      "Food item/category master cleanup must be handled by catalog service boundary.",
  });
}));

/**
 * DELETE /api/settings/danger/delete-account
 * Permanently delete user account and ALL associated data
 *
 * ⚠️ WARNING: This is a PERMANENT deletion that CANNOT be undone
 *
 * Deletes EVERYTHING:
 * - User account
 * - All food items and categories
 * - All combos and time slots
 * - Business profile and contact information
 * - All OTP records
 * - Subdomain
 *
 * Requires:
 * - confirmationCode = "PERMANENTLY_DELETE_MY_ACCOUNT"
 * - email = user's registered email (for verification)
 */
router.delete("/delete-account", asyncHandler(async (req: Request, res: Response) => {
  const { confirmationCode, email } = req.body;
  const userId = (req as any).user.userId;

  if (!isValidPrismaId(userId)) {
    throw new ValidationError("Invalid user ID format");
  }

  if (confirmationCode !== "PERMANENTLY_DELETE_MY_ACCOUNT") {
    throw new ValidationError(
      'Confirmation required. Please provide confirmationCode: "PERMANENTLY_DELETE_MY_ACCOUNT" in request body to confirm this irreversible action.'
    );
  }

  const prisma = getPrismaClient();

  // Get user for verification
  const user = await prisma.users.findUnique({
    where: { id: userId },
    select: { id: true, email: true, subdomain: true, createdAt: true },
  });

  if (!user) {
    throw new NotFoundError("User not found");
  }

  // Verify email matches
  if (!email || email.toLowerCase() !== user.email.toLowerCase()) {
    throw new ValidationError(
      "Email verification failed. Please provide your registered email address to confirm deletion."
    );
  }

  // Collect stats before deletion
  const [foodItemsCount, categoriesCount, combosCount, otpRecordsCount] =
    await Promise.all([
      prisma.food_items.count({ where: { ownerId: userId } }),
      prisma.food_item_categories.count({ where: { ownerId: userId } }),
      prisma.combos.count({ where: { ownerId: userId } }),
      prisma.otp_records.count({ where: { userId: userId } }),
    ]);

  // Pre-deletion audit log
  logger.warn(`CRITICAL ACCOUNT DELETION INITIATED for user ${userId}:`, {
    userEmail: user.email,
    subdomain: user.subdomain,
    registeredAt: user.createdAt,
    dataToDelete: {
      foodItems: foodItemsCount,
      categories: categoriesCount,
      combos: combosCount,
      otpRecords: otpRecordsCount,
    },
    timestamp: new Date().toISOString(),
    ip: req.ip,
  });

  // Delete the user - Prisma CASCADE handles all related records:
  // - food_items (onDelete: Cascade)
  // - food_item_categories (onDelete: Cascade)
  // - combos (onDelete: Cascade)
  // - time_slots (onDelete: Cascade)
  // - user_profiles (onDelete: Cascade)
  // - user_contacts (onDelete: Cascade)
  // - otp_records (onDelete: Cascade)
  throwUsersOwnershipError("settings/danger/delete-account");

  // Post-deletion audit log
  logger.warn(`CRITICAL: Account PERMANENTLY DELETED for user ${userId}:`, {
    deletedEmail: user.email,
    deletedSubdomain: user.subdomain,
    wasRegisteredAt: user.createdAt,
    deletedAt: new Date().toISOString(),
    statsBeforeDeletion: {
      foodItems: foodItemsCount,
      categories: categoriesCount,
      combos: combosCount,
      otpRecords: otpRecordsCount,
    },
  });

  res.json({
    success: true,
    message:
      "Account permanently deleted. All your data has been removed from our system.",
    deletionSummary: {
      accountEmail: user.email,
      subdomain: user.subdomain || "N/A",
      deletedAt: new Date().toISOString(),
      dataRemoved: {
        foodItems: foodItemsCount,
        categories: categoriesCount,
        combos: combosCount,
        profileData: true,
        contactData: true,
        otpRecords: otpRecordsCount,
      },
    },
    note: "You will need to register with a new email if you want to use this platform again.",
  });
}));

module.exports = router;
