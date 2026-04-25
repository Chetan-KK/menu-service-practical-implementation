import type { Request, Response } from "express";

const express = require("express");
const router = express.Router();

const { UserModel } = require("../../models");
const {
  validateSubdomain,
  validateBusinessName,
  sanitizeErrorMessage,
} = require("../../utils/user-validators");

const getUserId = (req: Request): string => (req as any).user.userId;

async function handleSubdomainUpdate(req: Request, res: Response) {
  try {
    const { subdomain, hotelName } = req.body;

    const subdomainValidation = validateSubdomain(subdomain);
    if (!subdomainValidation.valid) {
      return res.status(400).json({ error: subdomainValidation.message });
    }

    const hotelNameValidation = validateBusinessName(hotelName);
    if (!hotelNameValidation.valid) {
      return res.status(400).json({ error: hotelNameValidation.message });
    }

    const sanitizedSubdomain = subdomainValidation.sanitized;
    const sanitizedHotelName = hotelNameValidation.sanitized;

    const existingUser = await UserModel.findBySubdomain(sanitizedSubdomain);
    if (existingUser && existingUser.id !== getUserId(req)) {
      return res.status(400).json({
        error: "This subdomain is already taken. Please choose another one.",
      });
    }

    const updatePayload: Record<string, unknown> = {
      subdomain: sanitizedSubdomain,
    };

    if (hotelName !== undefined) {
      updatePayload.hotelName = sanitizedHotelName;
    }

    const user = await UserModel.update(getUserId(req), updatePayload);

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Subdomain updated successfully",
      user: {
        id: user.id,
        email: user.email,
        subdomain: user.subdomain,
        phone_number: user.user_contacts?.phoneNumber || "",
        whatsapp_number: user.user_contacts?.whatsappNumber || "",
        hotel_name: user.user_profiles?.hotelName || "",
        address: user.user_profiles?.address || "",
      },
    });
  } catch (error: any) {
    console.error("Subdomain update error:", error);
    return res.status(500).json({
      error: sanitizeErrorMessage(error),
    });
  }
}

/**
 * PUT /api/settings/subdomain
 */
router.put("/", handleSubdomainUpdate);

/**
 * PUT /api/settings/subdomain/update
 * Alias of PUT /api/settings/subdomain
 */
router.put("/update", handleSubdomainUpdate);

module.exports = router;
