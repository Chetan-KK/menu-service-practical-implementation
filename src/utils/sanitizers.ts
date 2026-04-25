/**
 * Input Sanitizers
 *
 * XSS protection and input sanitization utilities for menu-related data.
 */

import config from "../config/config";

/**
 * Strip HTML tags from a string
 */
function stripHtml(input: unknown): unknown {
  if (typeof input !== "string") {return input;}
  return input.replace(/<[^>]*>/g, "").trim();
}

/**
 * Escape HTML entities to prevent XSS
 */
function escapeHtml(input: unknown): unknown {
  if (typeof input !== "string") {return input;}

  const entityMap: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#x27;",
    "/": "&#x2F;",
    "`": "&#96;",
  };

  return input.replace(/[&<>"'`/]/g, (char) => entityMap[char]);
}

/**
 * Sanitize a plain-text field (names, titles, short text)
 */
function sanitizeText(input: unknown, maxLength = 255): unknown {
  if (typeof input !== "string") {return input;}

  let clean = stripHtml(input) as string;
  clean = clean.replace(/\s+/g, " ").trim();
  if (clean.length > maxLength) {
    clean = clean.substring(0, maxLength);
  }
  return clean;
}

/**
 * Sanitize a description / long-text field
 */
function sanitizeDescription(input: unknown, maxLength = 2000): unknown {
  if (typeof input !== "string") {return input;}

  let clean = stripHtml(input) as string;
  clean = clean.replace(/\n{3,}/g, "\n\n").trim();
  if (clean.length > maxLength) {
    clean = clean.substring(0, maxLength);
  }
  return clean;
}

interface UrlResult {
  valid: boolean;
  url: string | null;
  error?: string;
}

/**
 * Validate and sanitize a URL
 */
function sanitizeUrl(
  url: unknown,
  allowedProtocols: string[] = ["https:", "http:"]
): UrlResult {
  if (typeof url !== "string" || !url.trim()) {
    return { valid: false, url: null, error: "URL is required" };
  }

  try {
    const parsed = new URL(url.trim());

    if (!allowedProtocols.includes(parsed.protocol)) {
      return {
        valid: false,
        url: null,
        error: `Only ${allowedProtocols.join(", ")} URLs are allowed`,
      };
    }

    if (config.isProd) {
      const hostname = parsed.hostname.toLowerCase();
      const blocked = [
        "localhost",
        "127.0.0.1",
        "0.0.0.0",
        "::1",
        "169.254.",
        "10.",
        "192.168.",
      ];
      if (blocked.some((b: string) => hostname.startsWith(b))) {
        return {
          valid: false,
          url: null,
          error: "Internal URLs are not allowed",
        };
      }
    }

    return { valid: true, url: parsed.href };
  } catch {
    return { valid: false, url: null, error: "Invalid URL format" };
  }
}

interface PriceResult {
  valid: boolean;
  price: number | null;
  error?: string;
}

/**
 * Sanitize a price value
 */
function sanitizePrice(value: unknown): PriceResult {
  const num = Number(value);

  if (isNaN(num) || !isFinite(num)) {
    return { valid: false, price: null, error: "Price must be a valid number" };
  }
  if (num < 0) {
    return { valid: false, price: null, error: "Price cannot be negative" };
  }

  return { valid: true, price: Math.round(num * 100) / 100 };
}

/**
 * Sanitize an object's string fields in-place
 */
function sanitizeFields(
  obj: Record<string, unknown> | null | undefined,
  textFields: string[] = [],
  descFields: string[] = []
): Record<string, unknown> | null | undefined {
  if (!obj || typeof obj !== "object") {return obj;}

  for (const field of textFields) {
    if (obj[field] !== undefined && obj[field] !== null) {
      obj[field] = sanitizeText(obj[field]);
    }
  }
  for (const field of descFields) {
    if (obj[field] !== undefined && obj[field] !== null) {
      obj[field] = sanitizeDescription(obj[field]);
    }
  }
  return obj;
}

export {
  stripHtml,
  escapeHtml,
  sanitizeText,
  sanitizeDescription,
  sanitizeUrl,
  sanitizePrice,
  sanitizeFields,
};
