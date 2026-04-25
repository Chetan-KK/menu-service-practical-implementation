import type { Request, Response } from "express";

const express = require("express");
const router = express.Router();

const { UserModel } = require("../../models");
const { sanitizeErrorMessage } = require("../../utils/user-validators");

const getUserId = (req: Request): string => (req as any).user.userId;

/**
 * GET /api/settings/visibility
 * Get visibility settings
 */
router.get("/", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.findById(getUserId(req));

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      visibility_settings: {
        show_phone_number: user.user_contacts?.showPhoneNumber ?? true,
        show_whatsapp_number: user.user_contacts?.showWhatsappNumber ?? true,
      },
    });
  } catch (error: any) {
    console.error("Get visibility settings error:", error);
    return res.status(500).json({
      error: sanitizeErrorMessage(error),
    });
  }
});

/**
 * PUT /api/settings/visibility
 * Update visibility settings (toggle)
 * Accepts both camelCase and snake_case field names for flexibility
 */
router.put("/", async (req: Request, res: Response) => {
  try {
    const {
      showPhoneNumber,
      showWhatsappNumber,
      show_phone_number,
      show_whatsapp_number,
    } = req.body;

    const updateData: Record<string, unknown> = {};

    const phoneNumberValue = showPhoneNumber ?? show_phone_number;
    if (phoneNumberValue !== undefined) {
      updateData.showPhoneNumber = Boolean(phoneNumberValue);
    }

    const whatsappNumberValue = showWhatsappNumber ?? show_whatsapp_number;
    if (whatsappNumberValue !== undefined) {
      updateData.showWhatsappNumber = Boolean(whatsappNumberValue);
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        error:
          "At least one visibility setting must be provided (showPhoneNumber/show_phone_number or showWhatsappNumber/show_whatsapp_number)",
      });
    }

    const user = await UserModel.update(getUserId(req), updateData);

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Visibility settings updated successfully",
      visibility_settings: {
        show_phone_number: user.user_contacts?.showPhoneNumber ?? true,
        show_whatsapp_number: user.user_contacts?.showWhatsappNumber ?? true,
      },
    });
  } catch (error: any) {
    console.error("Update visibility settings error:", error);
    return res.status(500).json({
      error: sanitizeErrorMessage(error),
    });
  }
});

module.exports = router;
