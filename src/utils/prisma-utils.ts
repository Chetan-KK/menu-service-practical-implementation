/**
 * Utility functions for Prisma ID validation and formatting
 */

interface ValidationResult {
  valid: boolean;
  message: string;
}

/**
 * Validate Prisma ID format - Future-proof for any ID system
 * Supports: CUID, CUID2, UUID, nanoid, ULID, custom formats, etc.
 */
const validatePrismaId = (id: unknown): ValidationResult => {
  if (!id) {
    return { valid: false, message: "ID is required" };
  }

  if (typeof id !== "string") {
    return { valid: false, message: "ID must be a string" };
  }

  const trimmedId = id.trim();

  if (trimmedId.length === 0) {
    return { valid: false, message: "ID cannot be empty" };
  }

  if (trimmedId.length < 5 || trimmedId.length > 100) {
    return { valid: false, message: "ID must be between 5 and 100 characters" };
  }

  const safeIdRegex = /^[a-zA-Z0-9_-]+$/;

  if (
    trimmedId.includes("..") ||
    trimmedId.includes("//") ||
    trimmedId.includes("\\")
  ) {
    return { valid: false, message: "ID contains invalid patterns" };
  }

  if (safeIdRegex.test(trimmedId)) {
    return { valid: true, message: "Valid ID format" };
  }

  return {
    valid: false,
    message:
      "ID contains invalid characters. Only alphanumeric, hyphens, and underscores are allowed",
  };
};

/**
 * Check if a string is a valid Prisma ID - Future-proof version
 */
const isValidPrismaId = (id: unknown): boolean => {
  if (!id || typeof id !== "string") {
    return false;
  }

  const trimmedId = id.trim();

  if (trimmedId.length === 0) {
    return false;
  }

  if (trimmedId.length < 5 || trimmedId.length > 100) {
    return false;
  }

  const safeIdRegex = /^[a-zA-Z0-9_-]+$/;

  if (
    trimmedId.includes("..") ||
    trimmedId.includes("//") ||
    trimmedId.includes("\\")
  ) {
    return false;
  }

  return safeIdRegex.test(trimmedId);
};

/**
 * Safe email validation using basic regex
 */
const isValidEmail = (email: unknown): boolean => {
  if (!email || typeof email !== "string") {return false;}
  const emailPattern = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  return emailPattern.test(email) && email.length <= 254;
};

/**
 * Safe URL validation
 */
const isValidUrl = (url: unknown): boolean => {
  if (!url || typeof url !== "string") {return false;}
  try {
    const urlObj = new URL(url);
    return ["http:", "https:"].includes(urlObj.protocol);
  } catch {
    return false;
  }
};

/**
 * Sanitize input string to prevent XSS and injection attacks
 */
const sanitizeInput = (input: unknown): string => {
  if (!input || typeof input !== "string") {return "";}

  return input
    .trim()
    .replace(/[<>"'&]/g, function (char: string) {
      switch (char) {
        case "<":
          return "&lt;";
        case ">":
          return "&gt;";
        case '"':
          return "&quot;";
        case "'":
          return "&#x27;";
        case "&":
          return "&amp;";
        default:
          return char;
      }
    })
    .substring(0, 1000);
};

export {
  validatePrismaId,
  isValidPrismaId,
  isValidEmail,
  isValidUrl,
  sanitizeInput,
};
