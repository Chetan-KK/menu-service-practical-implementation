/**
 * Category Utilities
 *
 * Validation and sanitization for category-related data
 */

import config from "../config/config";

interface ValidationResult {
  valid: boolean;
  message: string;
  sanitized?: string | null;
  validValues?: string[];
}

/**
 * Validate and sanitize category ID input
 */
const validateCategoryId = (catId: unknown): ValidationResult => {
  if (!catId || typeof catId !== "string") {
    return {
      valid: false,
      message: "Category ID is required and must be a string",
      sanitized: null,
    };
  }

  const sanitized = catId.trim();

  if (sanitized.length === 0) {
    return {
      valid: false,
      message: "Category ID cannot be empty",
      sanitized: null,
    };
  }

  if (sanitized.length > 50) {
    return {
      valid: false,
      message: "Category ID must be 50 characters or less",
      sanitized: null,
    };
  }

  const validFormat = /^[a-zA-Z0-9_-]+$/.test(sanitized);
  if (!validFormat) {
    return {
      valid: false,
      message:
        "Category ID can only contain letters, numbers, hyphens, and underscores",
      sanitized: null,
    };
  }

  return { valid: true, message: "Valid category ID", sanitized };
};

/**
 * Validate and sanitize category name input
 */
const validateCategoryName = (categoryName: unknown): ValidationResult => {
  if (!categoryName || typeof categoryName !== "string") {
    return {
      valid: false,
      message: "Category name is required and must be a string",
      sanitized: null,
    };
  }

  const sanitized = categoryName.trim();

  if (sanitized.length === 0) {
    return {
      valid: false,
      message: "Category name cannot be empty",
      sanitized: null,
    };
  }

  if (sanitized.length > 100) {
    return {
      valid: false,
      message: "Category name must be 100 characters or less",
      sanitized: null,
    };
  }

  const cleanedName = sanitized.replace(/<[^>]*>/g, "");

  if (cleanedName !== sanitized) {
    return {
      valid: false,
      message: "Category name cannot contain HTML tags",
      sanitized: null,
    };
  }

  return { valid: true, message: "Valid category name", sanitized: cleanedName };
};

/**
 * Validate priority value
 */
const validatePriority = (
  priority: unknown
): { valid: boolean; message: string } => {
  if (typeof priority !== "number" || isNaN(priority)) {
    return { valid: false, message: "Priority must be a valid number" };
  }

  if (!Number.isInteger(priority)) {
    return { valid: false, message: "Priority must be an integer" };
  }

  return { valid: true, message: "Valid priority" };
};

/**
 * Validate ID format - Future-proof for any ID system
 */
const validateObjectId = (
  id: unknown
): { valid: boolean; message: string } => {
  if (!id || typeof id !== "string") {
    return { valid: false, message: "ID is required and must be a string" };
  }

  const trimmedId = id.trim();

  if (trimmedId.length === 0) {
    return { valid: false, message: "ID cannot be empty" };
  }

  if (trimmedId.length < 5 || trimmedId.length > 100) {
    return { valid: false, message: "Invalid ID format" };
  }

  const validFormat = /^[a-zA-Z0-9_-]+$/.test(trimmedId);
  if (!validFormat) {
    return { valid: false, message: "Invalid ID format" };
  }

  return { valid: true, message: "Valid ID" };
};

/**
 * Validate subdomain format
 */
const validateSubdomain = (subdomain: unknown): ValidationResult => {
  if (!subdomain || typeof subdomain !== "string") {
    return {
      valid: false,
      message: "Subdomain is required",
      sanitized: null,
    };
  }

  const sanitized = subdomain.trim().toLowerCase();

  if (sanitized.length === 0) {
    return {
      valid: false,
      message: "Subdomain cannot be empty",
      sanitized: null,
    };
  }

  if (sanitized.length > 50) {
    return {
      valid: false,
      message: "Subdomain must be 50 characters or less",
      sanitized: null,
    };
  }

  const validFormat = /^[a-z0-9-]+$/.test(sanitized);
  if (!validFormat) {
    return {
      valid: false,
      message:
        "Subdomain can only contain lowercase letters, numbers, and hyphens",
      sanitized: null,
    };
  }

  const reservedSubdomains = [
    "www",
    "api",
    "admin",
    "mail",
    "ftp",
    "localhost",
    "test",
    "staging",
  ];
  if (reservedSubdomains.includes(sanitized)) {
    return {
      valid: false,
      message: "This subdomain is reserved and cannot be used",
      sanitized: null,
    };
  }

  return { valid: true, message: "Valid subdomain", sanitized };
};

interface BulkCategory {
  categoryId?: string;
  priority?: unknown;
}

/**
 * Validate bulk categories array for priority updates
 */
const validateBulkCategories = (
  categories: unknown
): { valid: boolean; message: string } => {
  if (!Array.isArray(categories)) {
    return { valid: false, message: "Categories must be an array" };
  }

  if (categories.length === 0) {
    return { valid: false, message: "Categories array cannot be empty" };
  }

  if (categories.length > 100) {
    return {
      valid: false,
      message: "Cannot update more than 100 categories at once",
    };
  }

  for (let i = 0; i < categories.length; i++) {
    const cat = categories[i] as BulkCategory;

    if (!cat || typeof cat !== "object") {
      return {
        valid: false,
        message: `Category at index ${i} must be an object`,
      };
    }

    const idValidation = validateObjectId(cat.categoryId);
    if (!idValidation.valid) {
      return {
        valid: false,
        message: `Category at index ${i}: ${idValidation.message}`,
      };
    }

    const priorityValidation = validatePriority(cat.priority);
    if (!priorityValidation.valid) {
      return {
        valid: false,
        message: `Category at index ${i}: ${priorityValidation.message}`,
      };
    }
  }

  const categoryIds = (categories as BulkCategory[]).map(
    (cat) => cat.categoryId
  );
  const uniqueIds = new Set(categoryIds);
  if (uniqueIds.size !== categoryIds.length) {
    return {
      valid: false,
      message: "Duplicate category IDs found in the request",
    };
  }

  return { valid: true, message: "Valid bulk categories array" };
};

/**
 * Sanitize error message to prevent information leakage
 */
const sanitizeErrorMessage = (error: Error): string => {
  if (config.isProd) {
    return "Internal server error";
  }
  return error.message || "Internal server error";
};

export {
  validateCategoryId,
  validateCategoryName,
  validatePriority,
  validateObjectId,
  validateSubdomain,
  validateBulkCategories,
  sanitizeErrorMessage,
};
