/**
 * User Validators
 *
 * Input validation for user-related fields:
 * subdomain, phone number, business name, profile sections
 */

import config from "../config/config";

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

interface ValidationResult {
  valid: boolean;
  message?: string;
  sanitized?: unknown;
}

/**
 * Validate subdomain format
 */
function validateSubdomain(subdomain: unknown): ValidationResult {
  if (!subdomain || typeof subdomain !== "string") {
    return {
      valid: false,
      message: "Subdomain is required and must be a string",
    };
  }

  const sanitized = (sanitizeTextInput(subdomain) as string).toLowerCase();

  if (sanitized.length < 3 || sanitized.length > 50) {
    return {
      valid: false,
      message: "Subdomain must be between 3 and 50 characters",
    };
  }

  if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$|^[a-z0-9]$/.test(sanitized)) {
    return {
      valid: false,
      message:
        "Subdomain can only contain letters, numbers, and hyphens, and must start and end with a letter or number",
    };
  }

  const reserved = [
    "www", "api", "admin", "root", "app", "mail", "ftp",
    "localhost", "test", "staging", "dev",
  ];
  if (reserved.includes(sanitized)) {
    return {
      valid: false,
      message: "This subdomain is reserved and cannot be used",
    };
  }

  return { valid: true, sanitized };
}

/**
 * Validate phone number format
 */
function validatePhoneNumber(phoneNumber: unknown): ValidationResult {
  if (!phoneNumber) {
    return { valid: true, sanitized: "" };
  }

  if (typeof phoneNumber !== "string") {
    return { valid: false, message: "Phone number must be a string" };
  }

  const sanitized = phoneNumber.replace(/\D/g, "");

  if (sanitized.length < 7 || sanitized.length > 15) {
    return {
      valid: false,
      message: "Phone number must be between 7 and 15 digits",
    };
  }

  return { valid: true, sanitized };
}

/**
 * Validate hotel/business name
 */
function validateBusinessName(name: unknown): ValidationResult {
  if (!name) {
    return { valid: true, sanitized: "" };
  }

  if (typeof name !== "string") {
    return { valid: false, message: "Business name must be a string" };
  }

  const sanitized = sanitizeTextInput(name) as string;

  if (sanitized.length > 100) {
    return {
      valid: false,
      message: "Business name must be less than 100 characters",
    };
  }

  if (sanitized && !/^[a-zA-Z0-9\s\-_.,&()'/]+$/.test(sanitized)) {
    return {
      valid: false,
      message: "Business name contains invalid characters",
    };
  }

  return { valid: true, sanitized };
}

/**
 * Validate business profile section data
 */
function validateBusinessProfileSection(
  section: string,
  data: unknown
): ValidationResult {
  switch (section) {
    case "businessName":
      return validateBusinessName(data);

    case "businessType":
      if (data && typeof data === "string") {
        const validTypes = [
          "restaurant", "cafe", "bakery", "fast-food", "fine-dining",
          "food-truck", "catering", "other",
        ];
        if (!validTypes.includes((data as string).toLowerCase())) {
          return { valid: false, message: "Invalid business type" };
        }
      }
      return { valid: true, sanitized: data };

    case "cuisineTypes":
    case "foodTypes":
    case "servicesOffered":
    case "targetCustomers":
      if (data && Array.isArray(data)) {
        if (data.length > 20) {
          return {
            valid: false,
            message: `${section} cannot have more than 20 items`,
          };
        }
        const sanitized = data
          .map((item) => sanitizeTextInput(String(item)))
          .filter((item) => (item as string).length > 0);
        return { valid: true, sanitized };
      }
      return { valid: true, sanitized: data };

    case "establishedYear":
      if (data !== undefined && data !== null) {
        const year = Number(data);
        const currentYear = new Date().getFullYear();
        if (isNaN(year) || year < 1800 || year > currentYear) {
          return { valid: false, message: "Invalid established year" };
        }
        return { valid: true, sanitized: year };
      }
      return { valid: true, sanitized: data };

    case "location":
      if (data && typeof data === "object") {
        const locationData = data as Record<string, unknown>;
        if (
          locationData.address &&
          typeof locationData.address === "object"
        ) {
          const address = locationData.address as Record<string, unknown>;
          const sanitizedAddress: Record<string, unknown> = {};
          Object.keys(address).forEach((key) => {
            if (typeof address[key] === "string") {
              sanitizedAddress[key] = sanitizeTextInput(address[key] as string);
            }
          });
          return {
            valid: true,
            sanitized: { ...locationData, address: sanitizedAddress },
          };
        }
      }
      return { valid: true, sanitized: data };

    default:
      if (typeof data === "string") {
        return { valid: true, sanitized: sanitizeTextInput(data) };
      }
      return { valid: true, sanitized: data };
  }
}

/**
 * Sanitize error message for production
 */
function sanitizeErrorMessage(error: Error): string {
  if (config.isProd) {
    return "An error occurred while processing your request";
  }

  return sanitizeTextInput(error.message || "Unknown error") as string;
}

export {
  sanitizeTextInput,
  validateSubdomain,
  validatePhoneNumber,
  validateBusinessName,
  validateBusinessProfileSection,
  sanitizeErrorMessage,
};
