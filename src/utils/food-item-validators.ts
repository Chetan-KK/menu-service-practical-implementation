/**
 * Food Item Validators
 *
 * Simple text sanitization and validation for food item data
 */

import { normalizePriceLabel, isReservedPriceLabel } from "./price-label";

/**
 * Simple text sanitization to prevent XSS
 */
function sanitizeTextInput(input: unknown): unknown {
  if (typeof input !== "string") {
    return input;
  }

  const sanitized = input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/javascript:/gi, "")
    .replace(/vbscript:/gi, "")
    .replace(/on\w+\s*=/gi, "")
    .trim();

  return sanitized;
}

interface UrlValidationResult {
  valid: boolean;
  sanitized?: string | null;
  message?: string;
}

/**
 * Validate and sanitize URL input
 */
function validateAndSanitizeUrl(url: unknown): UrlValidationResult {
  if (!url) {
    return { valid: true, sanitized: null };
  }

  if (typeof url !== "string") {
    return { valid: false, message: "URL must be a string" };
  }

  if (url.length > 500) {
    return { valid: false, message: "URL must be less than 500 characters" };
  }

  const sanitized = url.trim();

  try {
    const urlObj = new URL(sanitized);

    if (urlObj.protocol !== "http:" && urlObj.protocol !== "https:") {
      return { valid: false, message: "URL must use HTTP or HTTPS protocol" };
    }

    const hostname = urlObj.hostname.toLowerCase();

    if (
      sanitized.toLowerCase().includes("javascript:") ||
      sanitized.toLowerCase().includes("data:") ||
      sanitized.toLowerCase().includes("vbscript:")
    ) {
      return { valid: false, message: "Potentially dangerous URL detected" };
    }

    if (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname.startsWith("192.168.") ||
      hostname.startsWith("10.") ||
      hostname.startsWith("169.254.") ||
      /^172\.(1[6-9]|2[0-9]|3[01])\./.test(hostname)
    ) {
      return { valid: false, message: "Local/private URLs are not allowed" };
    }

    return { valid: true, sanitized };
  } catch {
    return {
      valid: false,
      message: "Invalid URL format. Must be a valid HTTP/HTTPS URL",
    };
  }
}

interface TextValidationResult {
  valid: boolean;
  sanitized?: string;
  message?: string;
}

/**
 * Validate food item name
 */
function validateFoodItemName(name: unknown): TextValidationResult {
  if (!name || typeof name !== "string") {
    return { valid: false, message: "Name is required and must be a string" };
  }

  const sanitized = sanitizeTextInput(name) as string;

  if (sanitized.length === 0) {
    return { valid: false, message: "Name cannot be empty after sanitization" };
  }

  if (sanitized.length > 100) {
    return { valid: false, message: "Name must be less than 100 characters" };
  }

  if (!/^[a-zA-Z0-9\s\-_.,&()'/]+$/.test(sanitized)) {
    return { valid: false, message: "Name contains invalid characters" };
  }

  return { valid: true, sanitized };
}

/**
 * Validate food item description
 */
function validateFoodItemDescription(description: unknown): TextValidationResult {
  if (description === undefined || description === null) {
    return { valid: true, sanitized: description as undefined };
  }

  if (typeof description !== "string") {
    return { valid: false, message: "Description must be a string" };
  }

  const sanitized = sanitizeTextInput(description) as string;

  if (sanitized.length > 500) {
    return {
      valid: false,
      message: "Description must be less than 500 characters",
    };
  }

  return { valid: true, sanitized };
}

interface PriceInput {
  [key: string]: unknown;
}

type SanitizedPriceMap = Record<string, number | null>;

interface PriceValidationResult {
  valid: boolean;
  sanitized?: SanitizedPriceMap;
  message?: string;
}

/**
 * Validate price structure
 */
function validatePriceStructure(price: unknown): PriceValidationResult {
  if (price === undefined) {
    return { valid: true, sanitized: undefined };
  }

  if (typeof price !== "object" || price === null) {
    return {
      valid: false,
      message: "Price must be an object with one or more numeric fields",
    };
  }

  const p = price as Record<string, any>;
  const sanitized: SanitizedPriceMap = {};

  // Extract Full
  const fullVal = p.full ?? p.full_price ?? p.fullPrice;
  if (fullVal === undefined || fullVal === null) {
    return { valid: false, message: "Price.full (or full_price) is required" };
  }
  if (typeof fullVal !== "number" || fullVal < 0 || fullVal > 999999 || !Number.isFinite(fullVal)) {
    return { valid: false, message: "Price.full must be a number between 0 and 999999" };
  }
  sanitized.full = fullVal;

  // Extract Half
  const halfVal = p.half ?? p.half_price ?? p.halfPrice;
  if (halfVal === null) {
    sanitized.half = null;
  } else if (halfVal !== undefined) {
    if (typeof halfVal !== "number" || halfVal < 0 || halfVal > 999999 || !Number.isFinite(halfVal)) {
      return { valid: false, message: "Price.half must be a number between 0 and 999999 or null" };
    }
    sanitized.half = halfVal;
  }

  // Extract Explicit Custom Price (Option 1)
  if (p.custom_label || p.custom_price !== undefined) {
    if (!p.custom_label || typeof p.custom_label !== "string" || !p.custom_label.trim()) {
      return { valid: false, message: "custom_price requires a valid custom_label string" };
    }
    if (p.custom_price === undefined || p.custom_price === null) {
      return { valid: false, message: "custom_label requires a custom_price number" };
    }

    const label = normalizePriceLabel(p.custom_label);
    if (!label || isReservedPriceLabel(label)) {
      return { valid: false, message: "Invalid custom_label format or reserved keyword used" };
    }

    if (typeof p.custom_price !== "number" || p.custom_price < 0 || p.custom_price > 999999 || !Number.isFinite(p.custom_price)) {
      return { valid: false, message: "custom_price must be a number between 0 and 999999" };
    }

    sanitized[label] = p.custom_price;
  }

  // Fallback for old dynamic format just to easily preserve backwards combatibility during migration
  if (!p.custom_label && p.custom_price === undefined) {
    for (const [rawLabel, rawAmount] of Object.entries(p)) {
      const label = normalizePriceLabel(rawLabel);
      if (!label || label === "full" || label === "half") continue;
      
      if (rawAmount !== null && typeof rawAmount === "number") {
          sanitized[label] = rawAmount;
      }
    }
  }

  const customLabels = Object.keys(sanitized).filter((label) => label !== "full" && label !== "half");
  if (customLabels.length > 1) {
    return {
      valid: false,
      message: "Only one custom price field is allowed in addition to full and optional half",
    };
  }

  return {
    valid: true,
    sanitized,
  };
}

interface BulkEntry {
  category?: string;
  items?: BulkItem[];
  name?: string;
  description?: string;
  price?: { full_price?: unknown; half_price?: unknown };
  type?: string;
}

interface BulkItem {
  name?: string;
  description?: string;
  price?: { full_price?: unknown; half_price?: unknown };
  type?: string;
}

interface BulkValidationResult {
  valid: boolean;
  message?: string;
  totalItems?: number;
  totalCategories?: number;
  hasUncategorized?: boolean;
}

/**
 * Validate bulk food items request structure
 */
function validateBulkFoodItemsRequest(data: unknown): BulkValidationResult {
  if (!Array.isArray(data)) {
    return { valid: false, message: "Request body must be an array" };
  }

  if (data.length === 0) {
    return { valid: false, message: "Request body cannot be empty" };
  }

  if (data.length > 550) {
    return {
      valid: false,
      message: "Cannot process more than 550 entries at once",
    };
  }

  let totalItems = 0;
  let totalCategories = 0;

  const validateItem = (
    item: unknown,
    context: string
  ): { valid: boolean; message?: string } => {
    if (typeof item !== "object" || item === null) {
      return { valid: false, message: `Item ${context} must be an object` };
    }

    const i = item as BulkItem;

    if (!i.name || typeof i.name !== "string") {
      return {
        valid: false,
        message: `Item ${context} must have a valid 'name'`,
      };
    }

    if (i.name.trim().length === 0) {
      return {
        valid: false,
        message: `Item ${context} cannot have an empty name`,
      };
    }

    if (i.name.length > 100) {
      return {
        valid: false,
        message: `Item '${i.name}' ${context} name must be less than 100 characters`,
      };
    }

    if (
      i.description !== undefined &&
      i.description !== null &&
      typeof i.description !== "string"
    ) {
      return {
        valid: false,
        message: `Item '${i.name}' description must be a string`,
      };
    }

    if (i.description && i.description.length > 500) {
      return {
        valid: false,
        message: `Item '${i.name}' description must be less than 500 characters`,
      };
    }

    if (!i.price || typeof i.price !== "object") {
      return {
        valid: false,
        message: `Item '${i.name}' must have a valid 'price' object`,
      };
    }

    if (!i.price.full_price && i.price.full_price !== 0) {
      return {
        valid: false,
        message: `Item '${i.name}' must have 'price.full_price'`,
      };
    }

    const fullPrice =
      typeof i.price.full_price === "string"
        ? parseFloat(i.price.full_price)
        : (i.price.full_price as number);

    if (isNaN(fullPrice) || fullPrice < 0 || fullPrice > 999999) {
      return {
        valid: false,
        message: `Item '${i.name}' full_price must be a valid number between 0 and 999999`,
      };
    }

    if (i.price.half_price !== undefined && i.price.half_price !== null) {
      const halfPrice =
        typeof i.price.half_price === "string"
          ? parseFloat(i.price.half_price)
          : (i.price.half_price as number);

      if (isNaN(halfPrice) || halfPrice < 0 || halfPrice > 999999) {
        return {
          valid: false,
          message: `Item '${i.name}' half_price must be a valid number between 0 and 999999 or null`,
        };
      }
    }

    const validTypes = [
      "veg",
      "nonveg",
      "vegan",
      "jain",
      "halal",
      "mixed",
      "other",
    ];
    if (i.type && !validTypes.includes(i.type)) {
      return {
        valid: false,
        message: `Item '${i.name}' type must be one of: ${validTypes.join(", ")}`,
      };
    }

    return { valid: true };
  };

  for (let i = 0; i < data.length; i++) {
    const entry = data[i] as BulkEntry;

    if (typeof entry !== "object" || entry === null) {
      return { valid: false, message: `Entry at index ${i} must be an object` };
    }

    const hasCategory = entry.category !== undefined;
    const hasItems = entry.items !== undefined;
    const hasItemFields = entry.name !== undefined;

    if (hasCategory && hasItems) {
      totalCategories++;

      if (typeof entry.category !== "string") {
        return {
          valid: false,
          message: `Category at index ${i} must have a valid 'category' name`,
        };
      }

      if (entry.category.trim().length === 0) {
        return {
          valid: false,
          message: `Category at index ${i} cannot have an empty name`,
        };
      }

      if (entry.category.length > 100) {
        return {
          valid: false,
          message: `Category at index ${i} name must be less than 100 characters`,
        };
      }

      if (!Array.isArray(entry.items)) {
        return {
          valid: false,
          message: `Category '${entry.category}' must have an 'items' array`,
        };
      }

      totalItems += entry.items.length;

      for (let j = 0; j < entry.items.length; j++) {
        const validation = validateItem(
          entry.items[j],
          `at index ${j} in category '${entry.category}'`
        );
        if (!validation.valid) {
          return validation;
        }
      }
    } else if (hasItemFields && !hasCategory && !hasItems) {
      totalItems++;
      const validation = validateItem(entry, `at index ${i} (uncategorized)`);
      if (!validation.valid) {
        return validation;
      }
    } else {
      return {
        valid: false,
        message: `Entry at index ${i} must be either a category with items array, or an item with name and price fields`,
      };
    }
  }

  if (totalItems === 0) {
    return { valid: false, message: "No items found in the request" };
  }

  if (totalItems > 500) {
    return {
      valid: false,
      message: "Cannot process more than 500 items at once",
    };
  }

  if (totalCategories > 50) {
    return {
      valid: false,
      message: "Cannot process more than 50 categories at once",
    };
  }

  return {
    valid: true,
    totalItems,
    totalCategories,
    hasUncategorized:
      totalItems >
      (data as BulkEntry[])
        .filter((e) => e.items)
        .reduce((sum, e) => sum + (e.items?.length || 0), 0),
  };
}

export {
  sanitizeTextInput,
  validateAndSanitizeUrl,
  validateFoodItemName,
  validateFoodItemDescription,
  validatePriceStructure,
  validateBulkFoodItemsRequest,
};
