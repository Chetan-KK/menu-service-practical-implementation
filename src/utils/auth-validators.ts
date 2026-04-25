/**
 * Authentication Validators
 *
 * Input validation for authentication-related fields
 */

import config from "../config/config";

interface ValidationResult {
  valid: boolean;
  message: string;
  sanitized?: string | null;
}

/**
 * Validate phone number format
 */
const validatePhone = (phoneNumber: unknown): ValidationResult => {
  if (!phoneNumber || typeof phoneNumber !== "string") {
    return {
      valid: false,
      message: "Phone number is required and must be a string",
      sanitized: null,
    };
  }

  const cleanedNumber = phoneNumber.replace(/\D/g, "");

  if (cleanedNumber.length === 0) {
    return {
      valid: false,
      message: "Phone number cannot be empty",
      sanitized: null,
    };
  }

  if (cleanedNumber.length < 10 || cleanedNumber.length > 15) {
    return {
      valid: false,
      message: "Phone number must be between 10 and 15 digits",
      sanitized: null,
    };
  }

  return {
    valid: true,
    message: "Valid phone number",
    sanitized: cleanedNumber,
  };
};

/**
 * Validate OTP format and length
 */
const validateOTP = (otp: unknown): ValidationResult => {
  if (!otp || typeof otp !== "string") {
    return { valid: false, message: "OTP is required and must be a string" };
  }

  const trimmedOTP = otp.trim();

  if (trimmedOTP.length === 0) {
    return { valid: false, message: "OTP cannot be empty" };
  }

  const otpRegex = /^\d{6}$/;
  if (!otpRegex.test(trimmedOTP)) {
    return { valid: false, message: "OTP must be exactly 6 digits" };
  }

  return { valid: true, message: "Valid OTP", sanitized: trimmedOTP };
};

/**
 * Validate user input for potential injection attacks
 */
const validateUserInput = (
  input: unknown,
  fieldName: string
): ValidationResult => {
  if (typeof input !== "string") {
    return { valid: false, message: `${fieldName} must be a string` };
  }

  const injectionPatterns = [
    /\$where/i,
    /\$ne/i,
    /\$gt/i,
    /\$lt/i,
    /\$regex/i,
    /\$or/i,
    /\$and/i,
    /javascript:/i,
    /<script/i,
    /eval\(/i,
    /function\(/i,
  ];

  for (const pattern of injectionPatterns) {
    if (pattern.test(input)) {
      return {
        valid: false,
        message: `${fieldName} contains invalid characters`,
      };
    }
  }

  return { valid: true, message: `Valid ${fieldName}` };
};

/**
 * Validate security inputs (combined validation)
 */
const validateSecurityInputs = (
  inputs: Record<string, unknown>
): Record<string, ValidationResult> => {
  const results: Record<string, ValidationResult> = {};

  for (const [fieldName, value] of Object.entries(inputs)) {
    if (value !== undefined && value !== null) {
      results[fieldName] = validateUserInput(String(value), fieldName);
    }
  }

  return results;
};

/**
 * Sanitize error message for production
 */
const sanitizeAuthError = (
  error: Error & { code?: number; name?: string },
  context = "authentication"
): string => {
  if (config.isProd) {
    if (error.code === 11000) {return "This request conflicts with existing data";}
    if (error.name === "ValidationError") {return "Invalid input data provided";}
    if (error.name === "CastError") {return "Invalid data format";}
    return `${context} failed. Please try again.`;
  }
  return error.message || `${context} failed`;
};

/**
 * Validate password confirmation
 */
const validatePasswordConfirmation = (
  password: string,
  confirmPassword: unknown
): ValidationResult => {
  if (!confirmPassword) {
    return { valid: false, message: "Password confirmation is required" };
  }

  if (password !== confirmPassword) {
    return { valid: false, message: "Passwords do not match" };
  }

  return { valid: true, message: "Passwords match" };
};

export {
  validatePhone,
  validateOTP,
  validateUserInput,
  validateSecurityInputs,
  sanitizeAuthError,
  validatePasswordConfirmation,
};
