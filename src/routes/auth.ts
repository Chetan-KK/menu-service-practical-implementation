/**
 * Authentication Routes (thin controller)
 *
 * Validates input, delegates to AuthService, returns responses.
 */

import type { Request, Response } from "express";

const express = require("express");
const router = express.Router();

const { getAuthService } = require("../services/auth.service");
const {
  validatePasswordStrength,
  sanitizeEmail,
} = require("../utils/auth-utils");
const {
  validatePhone,
  validateUserInput,
  validateOTP,
} = require("../utils/auth-validators");
const { authenticate } = require("../middleware/auth");
const { asyncHandler } = require("../utils/async-handler");
const { ValidationError } = require("../lib/errors");

// ============================================================================
// REGISTRATION ENDPOINTS
// ============================================================================

/**
 * Request OTP for registration
 * POST /api/auth/register/request-otp
 */
router.post("/register/request-otp", asyncHandler(async (req: Request, res: Response) => {
  const { email: rawEmail, password, confirmPassword, phoneNumber, subdomain } = req.body;

  // ── Validate ──
  const email = sanitizeEmail(rawEmail);
  if (!email) {throw new ValidationError("Please provide a valid email address");}

  const emailInputCheck = validateUserInput(rawEmail, "email");
  if (!emailInputCheck.valid) {throw new ValidationError(emailInputCheck.message);}

  if (!password || !confirmPassword || !phoneNumber) {
    throw new ValidationError("Please provide email, password, confirm password, and phone number");
  }

  if (password !== confirmPassword) {throw new ValidationError("Passwords do not match");}

  const passwordValidation = validatePasswordStrength(password);
  if (!passwordValidation.valid) {throw new ValidationError(passwordValidation.message);}

  const phoneValidation = validatePhone(phoneNumber);
  if (!phoneValidation.valid) {throw new ValidationError(phoneValidation.message);}

  // ── Delegate ──
  const result = await getAuthService().requestRegistrationOTP({
    email,
    password,
    phoneNumber: phoneValidation.sanitized,
    subdomain,
  });

  // ── Respond ──
  res.json({
    success: true,
    message: "Verification OTP sent to your email",
    email: result.email,
    expiresIn: result.expiresIn,
  });
}));

/**
 * Verify OTP and complete registration
 * POST /api/auth/register/verify-otp
 */
router.post("/register/verify-otp", asyncHandler(async (req: Request, res: Response) => {
  const { email: rawEmail, otp: rawOTP } = req.body;

  // ── Validate ──
  const email = sanitizeEmail(rawEmail);
  if (!email) {throw new ValidationError("Please provide a valid email address");}

  const otpValidation = validateOTP(rawOTP);
  if (!otpValidation.valid) {throw new ValidationError(otpValidation.message);}

  const emailInputCheck = validateUserInput(rawEmail, "email");
  if (!emailInputCheck.valid) {throw new ValidationError(emailInputCheck.message);}

  // ── Delegate ──
  const result = await getAuthService().verifyRegistrationOTP({
    email,
    otp: rawOTP.trim(),
  });

  // ── Respond ──
  res.status(201).json({
    success: true,
    message: "Registration successful! Email verified.",
    token: result.token,
    user: result.user,
  });
}));

// ============================================================================
// LOGIN ENDPOINTS
// ============================================================================

/**
 * Request OTP for login
 * POST /api/auth/login/request-otp
 */
router.post("/login/request-otp", asyncHandler(async (req: Request, res: Response) => {
  const { email } = req.body;
  if (!email) {throw new ValidationError("Email is required");}

  const sanitizedEmail = sanitizeEmail(email);

  const result = await getAuthService().requestLoginOTP({ email: sanitizedEmail });

  res.json({
    success: true,
    message: "OTP sent to your email",
    userId: result.userId,
  });
}));

/**
 * Verify OTP and complete login
 * POST /api/auth/login/verify-otp
 */
router.post("/login/verify-otp", asyncHandler(async (req: Request, res: Response) => {
  const { userId, otp } = req.body;
  if (!userId || !otp) {throw new ValidationError("User ID and OTP are required");}

  const otpValidation = validateOTP(otp);
  if (!otpValidation.valid) {throw new ValidationError(otpValidation.message);}

  const result = await getAuthService().verifyLoginOTP({
    userId,
    otp: otpValidation.sanitized,
  });

  res.json({
    success: true,
    message: "Login successful",
    token: result.token,
    user: result.user,
  });
}));

/**
 * Direct login with email and password
 * POST /api/auth/login
 */
router.post("/login", asyncHandler(async (req: Request, res: Response) => {
  const { email, password } = req.body;
  if (!email || !password) {throw new ValidationError("Email and password are required");}

  const sanitizedEmail = sanitizeEmail(email);

  const result = await getAuthService().loginWithPassword({
    email: sanitizedEmail,
    password,
  });

  res.json({
    success: true,
    message: "Login successful",
    token: result.token,
    user: result.user,
  });
}));

// ============================================================================
// PASSWORD RESET ENDPOINTS
// ============================================================================

/**
 * Request password reset OTP
 * POST /api/auth/forgot-password/request
 */
router.post("/forgot-password/request", asyncHandler(async (req: Request, res: Response) => {
  const { email } = req.body;
  if (!email) {throw new ValidationError("Email is required");}

  const sanitizedEmail = sanitizeEmail(email);
  const result = await getAuthService().requestPasswordReset({ email: sanitizedEmail });

  // Anti-enumeration: always return same message
  const response: Record<string, any> = {
    success: true,
    message: "If an account exists with this email, you will receive a password reset OTP",
  };

  if (result.userExists) {
    response.userId = result.userId;
  }

  res.json(response);
}));

/**
 * Verify password reset OTP
 * POST /api/auth/forgot-password/verify-otp
 */
router.post("/forgot-password/verify-otp", asyncHandler(async (req: Request, res: Response) => {
  const { userId, email, otp } = req.body;

  if ((!userId && !email) || !otp) {
    throw new ValidationError("User ID or email and OTP are required");
  }

  const otpValidation = validateOTP(otp);
  if (!otpValidation.valid) {throw new ValidationError(otpValidation.message);}

  const sanitizedEmail = email ? sanitizeEmail(email) : undefined;

  const result = await getAuthService().verifyPasswordResetOTP({
    userId,
    email: sanitizedEmail,
    otp: otpValidation.sanitized,
  });

  res.json({
    success: true,
    message: "OTP verified successfully. You can now reset your password.",
    resetToken: result.resetToken,
  });
}));

/**
 * Reset password with reset token
 * POST /api/auth/forgot-password/reset
 */
router.post("/forgot-password/reset", asyncHandler(async (req: Request, res: Response) => {
  const { resetToken, newPassword } = req.body;
  if (!resetToken || !newPassword) {
    throw new ValidationError("Reset token and new password are required");
  }

  const passwordValidation = validatePasswordStrength(newPassword);
  if (!passwordValidation.valid) {throw new ValidationError(passwordValidation.message);}

  await getAuthService().resetPassword({ resetToken, newPassword });

  res.json({
    success: true,
    message: "Password reset successful. You can now login with your new password.",
  });
}));

// ============================================================================
// TOKEN VERIFICATION
// ============================================================================

/**
 * Verify JWT token
 * POST /api/auth/verify
 */
router.post("/verify", asyncHandler(async (req: Request, res: Response) => {
  const result = await getAuthService().verifyToken(req.headers.authorization);

  res.json({
    success: true,
    valid: true,
    user: result.user,
  });
}));

/**
 * Refresh JWT token
 * POST /api/auth/refresh
 */
router.post("/refresh", asyncHandler(async (req: Request, res: Response) => {
  const result = await getAuthService().refreshToken(req.headers.authorization);

  res.json({
    success: true,
    token: result.token,
    user: result.user,
  });
}));

/**
 * Verify JWT token (GET endpoint for compatibility)
 * GET /api/auth/verify
 */
router.get("/verify", authenticate, asyncHandler(async (req: Request, res: Response) => {
  if (!(req as any).user || !(req as any).user.userId) {
    const { AuthenticationError } = require("../lib/errors");
    throw new AuthenticationError("User information not available");
  }

  const result = await getAuthService().getCurrentUser((req as any).user.userId);

  res.json({
    success: true,
    user: result.user,
  });
}));

module.exports = router;
