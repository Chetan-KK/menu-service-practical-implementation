import type { Request, Response } from "express";

const express = require("express");
const router = express.Router();

const { GalleryModel } = require("../models");
const { sanitizeErrorMessage } = require("../utils/user-validators");

/**
 * GET /api/gallery
 * Get all gallery items (public)
 */
router.get("/", async (req: Request, res: Response) => {
  try {
    const galleryItems = await GalleryModel.findAll();

    res.json({
      count: galleryItems.length,
      gallery: galleryItems.map((item: Record<string, any>) => ({
        id: item.id,
        img_name: item.img_name,
        img_link: item.img_link,
        created_at: item.created_at,
        updated_at: item.updated_at,
      })),
    });
  } catch (error: any) {
    console.error("Get gallery error:", error);
    res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

/**
 * GET /api/gallery/:id
 * Get a specific gallery item by ID (public)
 */
router.get("/:id", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const galleryItem = await GalleryModel.findById(id);

    if (!galleryItem) {
      return res.status(404).json({ error: "Gallery item not found" });
    }

    return res.json({
      id: galleryItem.id,
      img_name: galleryItem.img_name,
      img_link: galleryItem.img_link,
      created_at: galleryItem.created_at,
      updated_at: galleryItem.updated_at,
    });
  } catch (error: any) {
    console.error("Get gallery item error:", error);
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

/**
 * POST /api/gallery
 * Create a new gallery item (public)
 */
router.post("/", async (req: Request, res: Response) => {
  try {
    const { imgName, imgLink } = req.body;

    if (!imgName || !imgLink) {
      return res.status(400).json({
        error: "All fields are required: imgName, imgLink",
      });
    }

    if (typeof imgName !== "string" || typeof imgLink !== "string") {
      return res.status(400).json({
        error: "All fields must be strings",
      });
    }

    if (!imgLink.match(/^https?:\/\/.+/i)) {
      return res.status(400).json({
        error: "imgLink must be a valid URL starting with http:// or https://",
      });
    }

    const galleryItem = await GalleryModel.create({
      imgName: imgName.trim(),
      imgLink: imgLink.trim(),
    });

    return res.status(201).json({
      message: "Gallery item created successfully",
      gallery_item: {
        id: galleryItem.id,
        img_name: galleryItem.img_name,
        img_link: galleryItem.img_link,
        created_at: galleryItem.created_at,
        updated_at: galleryItem.updated_at,
      },
    });
  } catch (error: any) {
    console.error("Create gallery item error:", error);
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

/**
 * PUT /api/gallery/:id
 * Update a gallery item (public)
 */
router.put("/:id", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { imgName, imgLink } = req.body;

    const existingItem = await GalleryModel.findById(id);
    if (!existingItem) {
      return res.status(404).json({ error: "Gallery item not found" });
    }

    if (imgName === undefined && imgLink === undefined) {
      return res.status(400).json({
        error: "At least one field must be provided for update",
      });
    }

    if (imgName !== undefined && typeof imgName !== "string") {
      return res.status(400).json({ error: "imgName must be a string" });
    }
    if (imgLink !== undefined && typeof imgLink !== "string") {
      return res.status(400).json({ error: "imgLink must be a string" });
    }

    if (imgLink && !imgLink.match(/^https?:\/\/.+/i)) {
      return res.status(400).json({
        error: "imgLink must be a valid URL starting with http:// or https://",
      });
    }

    const updateData: Record<string, string> = {};
    if (imgName !== undefined) {updateData.imgName = imgName.trim();}
    if (imgLink !== undefined) {updateData.imgLink = imgLink.trim();}

    const updatedItem = await GalleryModel.update(id, updateData);

    return res.json({
      message: "Gallery item updated successfully",
      gallery_item: {
        id: updatedItem.id,
        img_name: updatedItem.img_name,
        img_link: updatedItem.img_link,
        created_at: updatedItem.created_at,
        updated_at: updatedItem.updated_at,
      },
    });
  } catch (error: any) {
    console.error("Update gallery item error:", error);
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

/**
 * DELETE /api/gallery/:id
 * Delete a specific gallery item (public)
 */
router.delete("/:id", async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const existingItem = await GalleryModel.findById(id);
    if (!existingItem) {
      return res.status(404).json({ error: "Gallery item not found" });
    }

    await GalleryModel.delete(id);

    return res.json({
      message: "Gallery item deleted successfully",
      deleted_item: {
        id: existingItem.id,
        img_name: existingItem.img_name,
      },
    });
  } catch (error: any) {
    console.error("Delete gallery item error:", error);
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

module.exports = router;
