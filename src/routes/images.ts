/**
 * Images Routes (thin controller)
 *
 * Validates input, delegates to ImageService.
 */

import type { Request, Response } from "express";

const express = require("express");
const router = express.Router();

const { getImageService } = require("../services/image.service");
const { authenticate } = require("../middleware/auth");
const { uploadSingle, uploadMultiple, handleMulterError } = require("../middleware/multer");
const { parsePagination } = require("../utils/pagination");
const { asyncHandler } = require("../utils/async-handler");
const { NotFoundError, ValidationError } = require("../lib/errors");

type ImageAuthRequest = Request & {
  file?: Express.Multer.File;
  files?: Express.Multer.File[];
  user?: {
    userId: string;
  };
};

// All image routes require authentication
router.use(authenticate);

// ── Helper ──────────────────────────────────────────────────────────────────

/** Parse comma-separated tags string into array. */
function parseTags(raw: string | undefined): string[] {
  if (!raw) {return [];}
  return raw.split(",").map((t: string) => t.trim()).filter(Boolean);
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error ?? "Unknown error");
}

function isNotFoundError(error: unknown, message: string): boolean {
  if (error instanceof NotFoundError) {
    return true;
  }

  const candidate = error as {
    message?: unknown;
    error?: {
      http_code?: unknown;
    };
  };

  if (candidate?.error?.http_code === 404) {
    return true;
  }

  return candidate?.message === message;
}

// ============================================
// UPLOAD ENDPOINTS
// ============================================

/**
 * POST /api/images/upload — Upload single image
 */
router.post("/upload", uploadSingle, handleMulterError, asyncHandler(async (req: ImageAuthRequest, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({
        success: false,
        error: "no_file",
        message: "No image file provided. Please upload an image.",
      });
      return;
    }

    const folder = (req.query.folder as string) || req.body.folder || "uploads";
    const tags = parseTags((req.query.tags as string) || req.body.tags);

    const image = await getImageService().uploadSingle(req.file.buffer, {
      folder,
      tags,
      userId: req.user?.userId,
    });

    res.status(201).json({
      success: true,
      message: "Image uploaded successfully",
      image,
    });
  } catch (error: unknown) {
    res.status(500).json({
      success: false,
      error: "upload_failed",
      message: "Failed to upload image to Cloudinary",
      details: getErrorMessage(error),
    });
  }
}));

/**
 * POST /api/images/upload-multiple — Upload multiple images (max 10)
 */
router.post("/upload-multiple", uploadMultiple, handleMulterError, asyncHandler(async (req: ImageAuthRequest, res: Response) => {
  try {
    if (!req.files || (req.files as Express.Multer.File[]).length === 0) {
      res.status(400).json({
        success: false,
        error: "no_files",
        message: "No image files provided. Please upload at least one image.",
      });
      return;
    }

    const folder = (req.query.folder as string) || req.body.folder || "uploads";
    const tags = parseTags((req.query.tags as string) || req.body.tags);

    const images = await getImageService().uploadMultiple(req.files, {
      folder,
      tags,
      userId: req.user?.userId,
    });

    res.status(201).json({
      success: true,
      message: `${images.length} image(s) uploaded successfully`,
      count: images.length,
      images,
    });
  } catch (error: unknown) {
    res.status(500).json({
      success: false,
      error: "upload_failed",
      message: "Failed to upload images to Cloudinary",
      details: getErrorMessage(error),
    });
  }
}));

// ============================================
// FOLDER ENDPOINTS
// ============================================

/**
 * GET /api/images/folders — List root folders
 */
router.get("/folders", asyncHandler(async (req: Request, res: Response) => {
  try {
    const folders = await getImageService().listRootFolders();
    res.json({ success: true, count: folders.length, folders });
  } catch (error: unknown) {
    res.status(500).json({
      success: false,
      error: "fetch_failed",
      message: "Failed to fetch folders from Cloudinary",
      details: getErrorMessage(error),
    });
  }
}));

/**
 * GET /api/images/folders/:folderPath — List subfolders
 */
router.get("/folders/:folderPath", asyncHandler(async (req: Request, res: Response) => {
  try {
    const folderPath = decodeURIComponent(req.params.folderPath as string);
    const subfolders = await getImageService().listSubFolders(folderPath);
    res.json({ success: true, folder: folderPath, count: subfolders.length, subfolders });
  } catch (error: unknown) {
    if (isNotFoundError(error, "Folder not found")) {
      res.status(404).json({
        success: false,
        error: "not_found",
        message: "Folder not found",
        folder: req.params.folderPath,
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: "fetch_failed",
      message: "Failed to fetch subfolders from Cloudinary",
      details: getErrorMessage(error),
    });
  }
}));

// ============================================
// IMAGE LISTING ENDPOINTS
// ============================================

/**
 * GET /api/images/food-gallery — Food gallery with pagination
 */
router.get("/food-gallery", asyncHandler(async (req: Request, res: Response) => {
  try {
    const { page, limit } = parsePagination(req.query);

    const result = await getImageService().getFoodGalleryImages({
      page,
      limit,
      nextCursor: (req.query.next_cursor as string) || null,
      sortBy: (req.query.sort_by as string) || "created_at",
      sortOrder: (req.query.sort_order as string) || "desc",
    });

    res.json({ success: true, ...result });
  } catch (error: unknown) {
    if (isNotFoundError(error, "No images found in food-gallery folder")) {
      res.status(404).json({
        success: false,
        error: "not_found",
        message: "No images found in food-gallery folder",
        folder: "food-gallery",
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: "fetch_failed",
      message: "Failed to fetch food-gallery images",
      details: getErrorMessage(error),
    });
  }
}));

/**
 * GET /api/images/folder/:folderName — Images from a specific folder
 */
router.get("/folder/:folderName", asyncHandler(async (req: Request, res: Response) => {
  try {
    const maxResults = Math.min(parseInt(req.query.max_results as string) || 100, 500);
    const folderPath = req.params.folderName.replace(/^\/+|\/+$/g, "");

    const result = await getImageService().getFolderImages(req.params.folderName, {
      maxResults,
      nextCursor: (req.query.next_cursor as string) || null,
    });

    res.json({ success: true, ...result });
  } catch (error: unknown) {
    const folderPath = req.params.folderName.replace(/^\/+|\/+$/g, "");

    if (isNotFoundError(error, "Folder not found or no images in folder")) {
      res.status(404).json({
        success: false,
        error: "not_found",
        message: "Folder not found or no images in folder",
        folder: folderPath,
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: "fetch_failed",
      message: "Failed to fetch images from Cloudinary",
      details: getErrorMessage(error),
    });
  }
}));

/**
 * GET /api/images/all — All images (optionally filtered by tags)
 */
router.get("/all", asyncHandler(async (req: Request, res: Response) => {
  try {
    const maxResults = Math.min(parseInt(req.query.max_results as string) || 100, 500);
    const tags = parseTags(req.query.tags as string);

    const result = await getImageService().getAllImages({
      maxResults,
      nextCursor: (req.query.next_cursor as string) || null,
      tags: tags.length > 0 ? tags : null,
    });

    res.json({ success: true, ...result });
  } catch (error: unknown) {
    res.status(500).json({
      success: false,
      error: "fetch_failed",
      message: "Failed to fetch images from Cloudinary",
      details: getErrorMessage(error),
    });
  }
}));

// ============================================
// SEARCH ENDPOINT
// ============================================

/**
 * GET /api/images/search — Advanced image search
 */
router.get("/search", asyncHandler(async (req: Request, res: Response) => {
  try {
    const result = await getImageService().searchImages({
      folder: req.query.folder as string,
      tags: req.query.tags ? parseTags(req.query.tags as string) : null,
      format: req.query.format as string,
      maxResults: Math.min(parseInt(req.query.max_results as string) || 100, 500),
      sortBy: (req.query.sort_by as string) || "created_at",
      sortOrder: (req.query.sort_order as string) || "desc",
      nextCursor: (req.query.next_cursor as string) || null,
    });

    res.json({ success: true, ...result });
  } catch (error: unknown) {
    res.status(500).json({
      success: false,
      error: "search_failed",
      message: "Failed to search images",
      details: getErrorMessage(error),
    });
  }
}));

// ============================================
// DELETE & DETAILS ENDPOINTS
// ============================================

/**
 * DELETE /api/images/delete/:publicId — Delete an image
 */
router.delete("/delete/:publicId", asyncHandler(async (req: Request, res: Response) => {
  try {
    const publicId = decodeURIComponent(req.params.publicId as string);
    if (!publicId) {
      res.status(400).json({
        success: false,
        error: "missing_id",
        message: "Public ID is required",
      });
      return;
    }

    await getImageService().deleteImage(publicId);

    res.json({ success: true, message: "Image deleted successfully", public_id: publicId });
  } catch (error: unknown) {
    const publicId = decodeURIComponent(req.params.publicId as string);

    if (isNotFoundError(error, "Image not found")) {
      res.status(404).json({
        success: false,
        error: "not_found",
        message: "Image not found",
        public_id: publicId,
      });
      return;
    }

    if (error instanceof ValidationError) {
      res.status(400).json({
        success: false,
        error: "delete_failed",
        message: "Failed to delete image",
        details: getErrorMessage(error),
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: "delete_failed",
      message: "Failed to delete image from Cloudinary",
      details: getErrorMessage(error),
    });
  }
}));

/**
 * GET /api/images/details/:publicId — Get image details
 */
router.get("/details/:publicId", asyncHandler(async (req: Request, res: Response) => {
  try {
    const publicId = decodeURIComponent(req.params.publicId as string);
    if (!publicId) {
      res.status(400).json({
        success: false,
        error: "missing_id",
        message: "Public ID is required",
      });
      return;
    }

    const image = await getImageService().getImageDetails(publicId);

    res.json({ success: true, image });
  } catch (error: unknown) {
    if (isNotFoundError(error, "Image not found")) {
      res.status(404).json({
        success: false,
        error: "not_found",
        message: "Image not found",
      });
      return;
    }

    res.status(500).json({
      success: false,
      error: "fetch_failed",
      message: "Failed to fetch image details from Cloudinary",
      details: getErrorMessage(error),
    });
  }
}));

module.exports = router;
