/**
 * Multer Middleware Configuration
 *
 * Handles file uploads for images to be processed by Cloudinary.
 * Uses memory storage since files are uploaded directly to Cloudinary.
 *
 * @module middleware/multer
 */

import type { Request, Response, NextFunction } from "express";

const multer = require("multer");

interface MulterError extends Error {
  code?: string;
}

interface MulterFile {
  mimetype: string;
}

type MulterCallback = (error: Error | null, accept: boolean) => void;

// Use memory storage since we're uploading directly to Cloudinary
const storage = multer.memoryStorage();

// File filter to only allow images
const fileFilter = (
  _req: Request,
  file: MulterFile,
  cb: MulterCallback
): void => {
  if (file.mimetype.startsWith("image/")) {
    cb(null, true);
  } else {
    cb(new Error("Only image files are allowed"), false);
  }
};

// Single file upload configuration
const uploadSingle = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max file size
  },
  fileFilter,
}).single("image");

// Multiple files upload configuration
const uploadMultiple = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB per file
    files: 10, // Maximum 10 files
  },
  fileFilter,
}).array("images", 10);

/**
 * Error handling middleware for multer upload errors
 */
const handleMulterError = (
  err: MulterError,
  _req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      res.status(400).json({
        success: false,
        error: "File size too large. Maximum size is 10MB per file.",
      });
      return;
    }
    if (err.code === "LIMIT_FILE_COUNT") {
      res.status(400).json({
        success: false,
        error: "Too many files. Maximum is 10 files per upload.",
      });
      return;
    }
    if (err.code === "LIMIT_UNEXPECTED_FILE") {
      res.status(400).json({
        success: false,
        error:
          'Unexpected field name. Use "image" for single upload or "images" for multiple.',
      });
      return;
    }
    res.status(400).json({
      success: false,
      error: `Upload error: ${err.message}`,
    });
    return;
  }

  if (err) {
    res.status(400).json({
      success: false,
      error: err.message || "File upload error",
    });
    return;
  }

  next();
};

module.exports = {
  uploadSingle,
  uploadMultiple,
  handleMulterError,
};
