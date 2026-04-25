import type { Request, Response } from "express";

const express = require("express");
const router = express.Router();

const { UserModel } = require("../../models");
const {
  validatePhoneNumber,
  validateBusinessName,
  sanitizeErrorMessage,
} = require("../../utils/user-validators");

const getUserId = (req: Request): string => (req as any).user.userId;

/**
 * GET /api/settings/contact
 * Get contact information
 */
router.get("/", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.findById(getUserId(req));

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      contact_info: {
        phone_number: user.user_contacts?.phoneNumber || "",
        whatsapp_number: user.user_contacts?.whatsappNumber || "",
        instagram_link: user.user_contacts?.instagramLink || "",
        hotel_name: user.user_profiles?.hotelName || "",
        address: user.user_profiles?.address || "",
      },
      visibility_settings: {
        show_phone_number: user.user_contacts?.showPhoneNumber ?? true,
        show_whatsapp_number: user.user_contacts?.showWhatsappNumber ?? true,
      },
    });
  } catch (error: any) {
    console.error("Get contact info error:", error);
    return res.status(500).json({
      error: sanitizeErrorMessage(error),
    });
  }
});

/**
 * PUT /api/settings/contact
 * Update contact information
 */
router.put("/", async (req: Request, res: Response) => {
  try {
    const {
      phoneNumber,
      whatsappNumber,
      instagramLink,
      hotelName,
      address,
    } = req.body;

    if (phoneNumber !== undefined) {
      const phoneValidation = validatePhoneNumber(phoneNumber);
      if (!phoneValidation.valid) {
        return res.status(400).json({ error: phoneValidation.message });
      }
    }

    if (whatsappNumber !== undefined) {
      const whatsappValidation = validatePhoneNumber(whatsappNumber);
      if (!whatsappValidation.valid) {
        return res.status(400).json({ error: whatsappValidation.message });
      }
    }

    if (hotelName !== undefined) {
      const hotelNameValidation = validateBusinessName(hotelName);
      if (!hotelNameValidation.valid) {
        return res.status(400).json({ error: hotelNameValidation.message });
      }
    }

    const updateData: Record<string, unknown> = {};
    if (phoneNumber !== undefined) {
      const phoneValidation = validatePhoneNumber(phoneNumber);
      updateData.phoneNumber = phoneValidation.sanitized;
    }
    if (whatsappNumber !== undefined) {
      const whatsappValidation = validatePhoneNumber(whatsappNumber);
      updateData.whatsappNumber = whatsappValidation.sanitized;
    }
    if (instagramLink !== undefined) {
      updateData.instagramLink = typeof instagramLink === "string" ? instagramLink.trim() : instagramLink;
    }
    if (hotelName !== undefined) {
      const hotelNameValidation = validateBusinessName(hotelName);
      updateData.hotelName = hotelNameValidation.sanitized;
    }
    if (address !== undefined) {
      updateData.address = typeof address === "string" ? address.trim() : address;
    }

    const user = await UserModel.update(getUserId(req), updateData);

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Contact information updated successfully",
      contact_info: {
        phone_number: user.user_contacts?.phoneNumber || "",
        whatsapp_number: user.user_contacts?.whatsappNumber || "",
        instagram_link: user.user_contacts?.instagramLink || "",
        hotel_name: user.user_profiles?.hotelName || "",
        address: user.user_profiles?.address || "",
      },
      visibility_settings: {
        show_phone_number: user.user_contacts?.showPhoneNumber ?? true,
        show_whatsapp_number: user.user_contacts?.showWhatsappNumber ?? true,
      },
    });
  } catch (error: any) {
    console.error("Update contact info error:", error);
    return res.status(500).json({
      error: sanitizeErrorMessage(error),
    });
  }
});

module.exports = router;
