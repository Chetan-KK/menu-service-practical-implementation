/**
 * Cloudinary Configuration
 *
 * Configures the Cloudinary SDK for image upload and management.
 * Used by the image routes for food item thumbnail uploads.
 *
 * Required environment variables:
 * - CLOUDINARY_CLOUD_NAME
 * - CLOUDINARY_API_KEY
 * - CLOUDINARY_API_SECRET
 *
 * @module config/cloudinary
 */

import type { Logger } from "winston";

const cloudinary = require("cloudinary").v2;
import config from "./config";
import { getLogger } from "../lib/logger";

const logger: Logger = getLogger("cloudinary");

// Configure Cloudinary with centralized config
cloudinary.config({
  cloud_name: config.cloudinary.cloudName,
  api_key: config.cloudinary.apiKey,
  api_secret: config.cloudinary.apiSecret,
  secure: true,
});

/**
 * Validate that all required Cloudinary environment variables are set
 */
const validateCloudinaryConfig = (): boolean => {
  const missing: string[] = [];
  if (!config.cloudinary.cloudName) {missing.push("CLOUDINARY_CLOUD_NAME");}
  if (!config.cloudinary.apiKey) {missing.push("CLOUDINARY_API_KEY");}
  if (!config.cloudinary.apiSecret) {missing.push("CLOUDINARY_API_SECRET");}

  if (missing.length > 0) {
    logger.warn(`Missing Cloudinary config: ${missing.join(", ")}`);
    return false;
  }

  logger.info("Cloudinary configured successfully");
  return true;
};

/**
 * Test Cloudinary connection (optional, call on startup)
 */
const testConnection = async (): Promise<boolean> => {
  try {
    const result = await cloudinary.api.ping();
    logger.info("Cloudinary connection test passed", {
      status: result.status,
    });
    return true;
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Unknown error";
    logger.error("Cloudinary connection test failed", { error: message });
    return false;
  }
};

export {
  cloudinary,
  validateCloudinaryConfig,
  testConnection,
};
