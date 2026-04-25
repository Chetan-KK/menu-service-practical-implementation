/**
 * User Routes (thin controller)
 *
 * Validates input, delegates to UserService.
 */

import type { Request, Response } from "express";

const express = require("express");
const router = express.Router();

const { getUserService } = require("../services/user.service");
const { authenticate } = require("../middleware/auth");
const { asyncHandler } = require("../utils/async-handler");
const { ValidationError } = require("../lib/errors");
const {
  validateSubdomain,
  validatePhoneNumber,
  validateBusinessName,
} = require("../utils/user-validators");

// ============================================================================
// PUBLIC ROUTES
// ============================================================================

/**
 * GET /api/user/check-subdomain/:subdomain
 */
router.get("/check-subdomain/:subdomain", asyncHandler(async (req: Request, res: Response) => {
  const v = validateSubdomain(req.params.subdomain);
  if (!v.valid) {throw new ValidationError(v.message);}

  const result = await getUserService().checkSubdomain(v.sanitized);
  res.json({ success: true, ...result });
}));

/**
 * GET /api/user/hotel-info/:subdomain
 */
router.get("/hotel-info/:subdomain", asyncHandler(async (req: Request, res: Response) => {
  const v = validateSubdomain(req.params.subdomain);
  if (!v.valid) {throw new ValidationError(v.message);}

  const data = await getUserService().getHotelInfoPublic(v.sanitized);
  const response: Record<string, unknown> = {
    success: true,
    hotel_name: (data as any).hotel_name ?? (data as any).hotelName ?? "",
    subdomain: (data as any).subdomain ?? "",
    address: (data as any).address ?? "",
    about_us: (data as any).about_us ?? (data as any).aboutUs ?? "",
    googlemaplink: (data as any).googlemaplink ?? "",
    instagram_link: (data as any).instagram_link ?? (data as any).instagramLink ?? "",
    show_add_items: (data as any).show_add_items ?? (data as any).showAddItems ?? true,
    is_takeaway: (data as any).is_takeaway ?? (data as any).isTakeaway ?? false,
  };

  if ((data as any).phone_number) {
    response.phone_number = (data as any).phone_number;
  }

  if ((data as any).whatsapp_number) {
    response.whatsapp_number = (data as any).whatsapp_number;
  }

  res.json(response);
}));

// ============================================================================
// AUTHENTICATED ROUTES
// ============================================================================

/**
 * PUT /api/user/subdomain — Update subdomain
 */
router.put("/subdomain", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const { subdomain, hotelName } = req.body;

  const subV = validateSubdomain(subdomain);
  if (!subV.valid) {throw new ValidationError(subV.message);}

  const nameV = validateBusinessName(hotelName);
  if (!nameV.valid) {throw new ValidationError(nameV.message);}

  const user = await getUserService().updateSubdomain(
    (req as any).user.userId,
    subV.sanitized,
    nameV.sanitized,
  );

  res.json({ success: true, message: "Subdomain updated successfully", user });
}));

/**
 * GET /api/user/contact-info
 */
router.get("/contact-info", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const result = await getUserService().getContactInfo((req as any).user.userId);
  res.json({
    success: true,
    contact_info: result.contactInfo,
    visibility_settings: result.visibilitySettings,
  });
}));

/**
 * PUT /api/user/contact-info
 */
router.put("/contact-info", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const { phoneNumber, whatsappNumber, instagramLink, hotelName, address } = req.body;

  if (phoneNumber !== undefined) {
    const v = validatePhoneNumber(phoneNumber);
    if (!v.valid) {throw new ValidationError(v.message);}
  }
  if (whatsappNumber !== undefined) {
    const v = validatePhoneNumber(whatsappNumber);
    if (!v.valid) {throw new ValidationError(v.message);}
  }
  if (hotelName !== undefined) {
    const v = validateBusinessName(hotelName);
    if (!v.valid) {throw new ValidationError(v.message);}
  }

  const contactInfo = await getUserService().updateContactInfo((req as any).user.userId, {
    phoneNumber,
    whatsappNumber,
    instagramLink,
    hotelName,
    address,
  });

  res.json({ success: true, message: "Contact information updated successfully", contactInfo });
}));

/**
 * GET /api/user/visibility-settings
 */
router.get("/visibility-settings", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const visibilitySettings = await getUserService().getVisibilitySettings((req as any).user.userId);
  res.json({
    success: true,
    visibility_settings: {
      show_phone_number: visibilitySettings.showPhoneNumber,
      show_whatsapp_number: visibilitySettings.showWhatsappNumber,
    },
  });
}));

/**
 * PUT /api/user/visibility-settings
 */
router.put("/visibility-settings", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const { showPhoneNumber, showWhatsappNumber } = req.body;

  if (showPhoneNumber === undefined && showWhatsappNumber === undefined) {
    throw new ValidationError("At least one visibility setting must be provided");
  }

  const visibilitySettings = await getUserService().updateVisibilitySettings((req as any).user.userId, {
    showPhoneNumber,
    showWhatsappNumber,
  });

  res.json({ success: true, message: "Visibility settings updated successfully", visibilitySettings });
}));

/**
 * GET /api/user/address
 */
router.get("/address", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const address = await getUserService().getAddress((req as any).user.userId);
  res.json({ success: true, address });
}));

/**
 * PUT /api/user/address
 */
router.put("/address", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const { address } = req.body;

  if (address === undefined) {throw new ValidationError("Address field is required");}

  const sanitized = address.trim();
  if (sanitized.length > 500) {throw new ValidationError("Address is too long (maximum 500 characters)");}

  await getUserService().updateAddress((req as any).user.userId, sanitized);
  res.json({ success: true, message: "Address updated successfully", address: sanitized });
}));

/**
 * DELETE /api/user/address
 */
router.delete("/address", authenticate, asyncHandler(async (req: Request, res: Response) => {
  await getUserService().clearAddress((req as any).user.userId);
  res.json({ success: true, message: "Address cleared successfully", address: "" });
}));

/**
 * GET /api/user/my-hotel-info
 */
router.get("/my-hotel-info", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const data = await getUserService().getMyHotelInfo((req as any).user.userId);
  const visibility = (data as any).visibility_settings ?? {
    show_phone_number: (data as any).visibilitySettings?.showPhoneNumber ?? true,
    show_whatsapp_number: (data as any).visibilitySettings?.showWhatsappNumber ?? true,
  };

  res.json({
    success: true,
    hotel_name: (data as any).hotel_name ?? (data as any).hotelName ?? "",
    subdomain: (data as any).subdomain ?? "",
    address: (data as any).address ?? "",
    about_us: (data as any).about_us ?? (data as any).aboutUs ?? "",
    googlemaplink: (data as any).googlemaplink ?? "",
    instagram_link: (data as any).instagram_link ?? (data as any).instagramLink ?? "",
    phone_number: (data as any).phone_number ?? (data as any).phoneNumber ?? "",
    whatsapp_number: (data as any).whatsapp_number ?? (data as any).whatsappNumber ?? "",
    visibility_settings: visibility,
  });
}));

/**
 * DELETE /api/user/reset-hotel-data — Dangerous: deletes all hotel data
 */
router.delete("/reset-hotel-data", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const { confirmationCode } = req.body;

  if (confirmationCode !== "DELETE_ALL_DATA") {
    throw new ValidationError('Confirmation required. Please provide confirmationCode: "DELETE_ALL_DATA"');
  }

  const deletedData = await getUserService().resetHotelData((req as any).user.userId);

  res.json({
    success: true,
    message: "Hotel data reset successfully",
    deletedData,
  });
}));

module.exports = router;
