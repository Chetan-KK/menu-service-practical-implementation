/**
 * Authentication Utilities
 *
 * JWT generation, password validation, and auth helpers
 */

const jwt = require("jsonwebtoken");
const crypto = require("crypto");
import config from "../config/config";

// Security constants
const PASSWORD_MIN_LENGTH = 8;
const OTP_EXPIRY_MINUTES = 10;

interface UserPayload {
  userId?: string;
  id?: string;
  email?: string;
}

interface PasswordValidationResult {
  valid: boolean;
  message: string;
}

/**
 * Generate a secure JWT token with unique identifier
 */
const generateJwtToken = (
  userOrUserId: string | UserPayload,
  email?: string
): string => {
  let userId: string | undefined;
  let userEmail: string | undefined;

  if (typeof userOrUserId === "object") {
    userId = userOrUserId.userId || userOrUserId.id;
    userEmail = userOrUserId.email;
  } else {
    userId = userOrUserId;
    userEmail = email;
  }

  return jwt.sign(
    {
      userId: userId,
      email: userEmail,
      iat: Math.floor(Date.now() / 1000),
      jti: crypto.randomUUID(),
    },
    config.jwt.secret,
    {
      expiresIn: config.jwt.expiresIn,
      issuer: "menus-backend",
      audience: "menus-frontend",
    }
  );
};

/**
 * Sanitize and validate email address
 */
const sanitizeEmail = (email: unknown): string | null => {
  if (!email || typeof email !== "string") {
    return null;
  }

  const trimmedEmail = email.trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  return emailRegex.test(trimmedEmail) ? trimmedEmail : null;
};

/**
 * Validate password strength
 */
const validatePasswordStrength = (
  password: unknown
): PasswordValidationResult => {
  if (!password || typeof password !== "string") {
    return { valid: false, message: "Password is required" };
  }

  if (password.length < PASSWORD_MIN_LENGTH) {
    return {
      valid: false,
      message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters`,
    };
  }

  if (password.length > 128) {
    return { valid: false, message: "Password is too long" };
  }

  return { valid: true, message: "Password is valid" };
};

/**
 * Generate cryptographically secure temporary password
 */
const generateSecureTemporaryPassword = (): string => {
  const randomBytes = crypto.randomBytes(32);
  return (
    "temp_" +
    randomBytes.toString("base64").replace(/[+/=]/g, "").substring(0, 24)
  );
};

/**
 * Generate OTP expiry date
 */
const generateOTPExpiry = (): Date => {
  return new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
};

/**
 * Check if time is expired
 */
const isExpired = (expiryTime: string | Date): boolean => {
  return new Date() > new Date(expiryTime);
};

export {
  generateJwtToken,
  sanitizeEmail,
  validatePasswordStrength,
  generateSecureTemporaryPassword,
  generateOTPExpiry,
  isExpired,
  PASSWORD_MIN_LENGTH,
  OTP_EXPIRY_MINUTES,
};
