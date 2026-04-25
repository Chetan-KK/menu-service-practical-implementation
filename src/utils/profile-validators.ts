/**
 * Profile field validators for user_profiles table
 * Validates enum values from Prisma schema
 */

const VALID_BUSINESS_TYPES: string[] = [
  "restaurant", "fast_food", "cafe", "bakery", "food_truck",
  "fine_dining", "casual_dining", "quick_service", "cloud_kitchen",
  "bar", "pub", "juice_bar", "ice_cream", "sweet_shop",
];

const VALID_CUISINE_TYPES: string[] = [
  "indian", "chinese", "italian", "mexican", "thai",
  "japanese", "american", "continental", "south_indian", "north_indian",
  "punjabi", "gujarati", "bengali", "street_food", "desserts", "multi_cuisine",
];

const VALID_PRICE_RANGES: string[] = ["budget", "mid_range", "premium", "luxury"];

const VALID_BUSINESS_SIZES: string[] = ["small", "medium", "large", "chain", "franchise"];

interface ValidationResult {
  valid: boolean;
  message: string;
  sanitized?: unknown;
  validValues?: string[];
}

/**
 * Validate business type
 */
function validateBusinessType(businessType: unknown): ValidationResult {
  if (businessType === null) {
    return { valid: true, sanitized: null, message: "Business type cleared" };
  }

  if (!businessType || typeof businessType !== "string") {
    return {
      valid: false,
      message: "Business type must be a non-empty string",
      validValues: VALID_BUSINESS_TYPES,
    };
  }

  const normalized = businessType
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "_")
    .replace(/-/g, "_");

  if (!VALID_BUSINESS_TYPES.includes(normalized)) {
    return {
      valid: false,
      message: `Invalid business type. Must be one of: ${VALID_BUSINESS_TYPES.join(", ")}`,
      validValues: VALID_BUSINESS_TYPES,
    };
  }

  return { valid: true, sanitized: normalized, message: "Valid business type" };
}

/**
 * Validate cuisine types
 */
function validateCuisineTypes(cuisineTypes: unknown): ValidationResult {
  if (cuisineTypes === null || cuisineTypes === undefined) {
    return { valid: true, sanitized: [], message: "Cuisine types cleared" };
  }

  let cuisineArray: unknown[] = Array.isArray(cuisineTypes) ? cuisineTypes : [cuisineTypes];
  cuisineArray = cuisineArray.filter((c) => c !== null && c !== undefined && c !== "");

  if (cuisineArray.length === 0) {
    return { valid: true, sanitized: [], message: "Cuisine types cleared" };
  }

  const normalized: string[] = [];
  const invalid: unknown[] = [];

  for (const cuisine of cuisineArray) {
    if (typeof cuisine !== "string") {
      invalid.push(cuisine);
      continue;
    }

    const normalizedCuisine = cuisine
      .toString()
      .toLowerCase()
      .trim()
      .replace(/\s+/g, "_")
      .replace(/-/g, "_");

    if (VALID_CUISINE_TYPES.includes(normalizedCuisine)) {
      if (!normalized.includes(normalizedCuisine)) {
        normalized.push(normalizedCuisine);
      }
    } else {
      invalid.push(cuisine);
    }
  }

  if (invalid.length > 0) {
    return {
      valid: false,
      message: `Invalid cuisine types: ${invalid.join(", ")}. Must be one of: ${VALID_CUISINE_TYPES.join(", ")}`,
      validValues: VALID_CUISINE_TYPES,
    };
  }

  return { valid: true, sanitized: normalized, message: "Valid cuisine types" };
}

/**
 * Validate price range
 */
function validatePriceRange(priceRange: unknown): ValidationResult {
  if (priceRange === null) {
    return { valid: true, sanitized: null, message: "Price range cleared" };
  }

  if (!priceRange || typeof priceRange !== "string") {
    return {
      valid: false,
      message: "Price range must be a non-empty string",
      validValues: VALID_PRICE_RANGES,
    };
  }

  let normalized = priceRange
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "_")
    .replace(/-/g, "_");

  const aliases: Record<string, string> = {
    medium: "mid_range",
    moderate: "mid_range",
    middle: "mid_range",
    high: "premium",
    expensive: "premium",
    cheap: "budget",
    affordable: "budget",
    low: "budget",
  };

  if (aliases[normalized]) {
    normalized = aliases[normalized];
  }

  if (!VALID_PRICE_RANGES.includes(normalized)) {
    return {
      valid: false,
      message: `Invalid price range. Must be one of: ${VALID_PRICE_RANGES.join(", ")}`,
      validValues: VALID_PRICE_RANGES,
    };
  }

  return { valid: true, sanitized: normalized, message: "Valid price range" };
}

/**
 * Validate business size
 */
function validateBusinessSize(businessSize: unknown): ValidationResult {
  if (businessSize === null) {
    return { valid: true, sanitized: null, message: "Business size cleared" };
  }

  if (!businessSize || typeof businessSize !== "string") {
    return {
      valid: false,
      message: "Business size must be a non-empty string",
      validValues: VALID_BUSINESS_SIZES,
    };
  }

  const normalized = businessSize.toString().toLowerCase().trim();

  if (!VALID_BUSINESS_SIZES.includes(normalized)) {
    return {
      valid: false,
      message: `Invalid business size. Must be one of: ${VALID_BUSINESS_SIZES.join(", ")}`,
      validValues: VALID_BUSINESS_SIZES,
    };
  }

  return { valid: true, sanitized: normalized, message: "Valid business size" };
}

/**
 * Validate about us text
 */
function validateAboutUs(aboutUs: unknown): ValidationResult {
  if (aboutUs === null || aboutUs === undefined) {
    return { valid: true, sanitized: null, message: "About us cleared" };
  }

  if (typeof aboutUs !== "string") {
    return { valid: false, message: "About us must be a string" };
  }

  const trimmed = aboutUs.trim();

  if (trimmed.length === 0) {
    return { valid: true, sanitized: null, message: "About us cleared" };
  }

  if (trimmed.length > 2000) {
    return { valid: false, message: "About us must be less than 2000 characters" };
  }

  return { valid: true, sanitized: trimmed, message: "Valid about us text" };
}

/**
 * Validate Google Map link
 */
function validateGoogleMapLink(googleMapLink: unknown): ValidationResult {
  if (googleMapLink === null || googleMapLink === undefined) {
    return { valid: true, sanitized: null, message: "Google Map link cleared" };
  }

  if (typeof googleMapLink !== "string") {
    return { valid: false, message: "Google Map link must be a string" };
  }

  const trimmed = googleMapLink.trim();

  if (trimmed.length === 0) {
    return { valid: true, sanitized: null, message: "Google Map link cleared" };
  }

  if (trimmed.length > 500) {
    return { valid: false, message: "Google Map link must be less than 500 characters" };
  }

  try {
    const url = new URL(trimmed);

    const validHosts = [
      "maps.google.com",
      "www.google.com",
      "google.com",
      "goo.gl",
      "maps.app.goo.gl",
    ];

    const isGoogleMaps = validHosts.some((host) => url.hostname.includes(host));

    if (!isGoogleMaps) {
      return { valid: false, message: "Must be a valid Google Maps URL" };
    }

    return { valid: true, sanitized: trimmed, message: "Valid Google Map link" };
  } catch {
    return { valid: false, message: "Invalid URL format" };
  }
}

export {
  validateBusinessType,
  validateCuisineTypes,
  validatePriceRange,
  validateBusinessSize,
  validateAboutUs,
  validateGoogleMapLink,
  VALID_BUSINESS_TYPES,
  VALID_CUISINE_TYPES,
  VALID_PRICE_RANGES,
  VALID_BUSINESS_SIZES,
};
