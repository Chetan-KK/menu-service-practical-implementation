/**
 * AuthService - Registration, login, OTP, password reset, token operations.
 *
 * Singleton via `getAuthService()`.
 */

const jwt = require("jsonwebtoken");
import { getPrismaClient, getLogger } from "../lib";
import config from "../config/config";
import { UserModel } from "../models";
import { EmailService } from "./email.service";
import { generateJwtToken } from "../utils/jwt.util";
import {
  AuthenticationError,
  ValidationError,
  NotFoundError,
} from "../lib/errors";

const logger = getLogger("auth-service");

const OTP_EXPIRY_MINUTES = 10;

function throwUsersOwnershipError(methodName: string): never {
  const error = new ValidationError(
    `Users ownership enforced: ${methodName} is disabled in menu service. Use core service users endpoints.`
  ) as ValidationError & { code?: string };
  error.code = "USERS_OWNERSHIP_ENFORCED";
  throw error;
}

interface OTPRequestParams {
  email: string;
  name?: string;
}

interface OTPVerifyParams {
  email: string;
  otp: string;
  name?: string;
}

interface PasswordLoginParams {
  email: string;
  password: string;
}

interface PasswordResetRequestParams {
  email: string;
}

interface PasswordResetVerifyParams {
  userId?: string;
  email?: string;
  otp: string;
}

interface ResetPasswordParams {
  resetToken: string;
  newPassword: string;
}

interface UserInfo {
  id: string;
  email: string;
  name?: string;
  subdomain?: string;
  subdomainName?: string;
  phone?: string;
  isEmailVerified?: boolean;
}

class AuthService {
  private prisma: any;

  constructor() {
    this.prisma = getPrismaClient();
  }

  // ── Registration ──────────────────────────────────────────────────────

  /**
   * Generate & send an OTP for new user registration (or re-send for existing unverified).
   */
  async requestRegistrationOTP({ email, name }: OTPRequestParams): Promise<{ userId: string; isNewUser: boolean }> {
    const sanitizedEmail = email.toLowerCase();

    let user = await this.prisma.users.findFirst({
      where: { email: sanitizedEmail },
    });

    let isNewUser = false;

    if (!user) {
      throwUsersOwnershipError("AuthService.requestRegistrationOTP");
    } else if (user.isEmailVerified) {
      throw new ValidationError(
        "Email already registered. Please login instead.",
      );
    }

    const otp = EmailService.generateOTP();
    await UserModel.createOTP(user.id, "EMAIL_VERIFICATION", otp, OTP_EXPIRY_MINUTES);
    await EmailService.sendOTP(sanitizedEmail, otp);

    logger.info(`Registration OTP sent to ${sanitizedEmail}`);

    return { userId: user.id, isNewUser };
  }

  /**
   * Verify registration OTP → mark email verified → issue JWT.
   */
  async verifyRegistrationOTP({ email, otp, name }: OTPVerifyParams): Promise<{ token: string; user: UserInfo; isNewUser: boolean }> {
    const sanitizedEmail = email.toLowerCase();

    const user = await this.prisma.users.findFirst({
      where: { email: sanitizedEmail },
    });

    if (!user) {
      throw new ValidationError("User not found. Please register first.");
    }

    // Verify OTP
    const otpRecord = await this.prisma.otp_records.findFirst({
      where: {
        userId: user.id,
        type: "EMAIL_VERIFICATION",
        otp,
        expiresAt: { gt: new Date() },
        verified: false,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!otpRecord) {
      throw new ValidationError("Invalid or expired OTP");
    }

    // Mark OTP verified
    await this.prisma.otp_records.update({
      where: { id: otpRecord.id },
      data: { verified: true },
    });

    const isNewUser = !user.isEmailVerified;

    // Mark email verified
    if (!user.isEmailVerified) {
      throwUsersOwnershipError("AuthService.verifyRegistrationOTP");
    }

    // Cleanup used OTPs
    await this.prisma.otp_records.deleteMany({
      where: { userId: user.id, type: "EMAIL_VERIFICATION" },
    });

    const token = generateJwtToken({
      userId: user.id,
      email: user.email,
      subdomain: user.subdomain,
    });

    logger.info(
      `Registration verified for ${sanitizedEmail} (${isNewUser ? "new" : "existing"})`,
    );

    if (isNewUser) {
      EmailService.sendWelcomeEmail(user.email, name || user.name).catch(
        (err: Error) => logger.error("Welcome email failed:", err),
      );
    }

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        name: name || user.name,
        subdomain: user.subdomain,
      },
      isNewUser,
    };
  }

  // ── Login ─────────────────────────────────────────────────────────────

  /**
   * Send a login OTP to an already-verified user.
   */
  async requestLoginOTP({ email }: OTPRequestParams): Promise<{ userId: string }> {
    const sanitizedEmail = email.toLowerCase();

    const user = await this.prisma.users.findFirst({
      where: { email: sanitizedEmail, isEmailVerified: true },
    });

    if (!user) {
      throw new ValidationError("Email not registered or not verified");
    }

    const otp = EmailService.generateOTP();
    await UserModel.createOTP(user.id, "LOGIN", otp, OTP_EXPIRY_MINUTES);
    await EmailService.sendOTP(sanitizedEmail, otp);

    logger.info(`Login OTP sent to ${sanitizedEmail}`);

    return { userId: user.id };
  }

  /**
   * Verify login OTP and issue JWT.
   */
  async verifyLoginOTP({ email, otp }: OTPVerifyParams): Promise<{ token: string; user: UserInfo }> {
    const sanitizedEmail = email.toLowerCase();

    const user = await this.prisma.users.findFirst({
      where: { email: sanitizedEmail, isEmailVerified: true },
    });

    if (!user) {
      throw new ValidationError("Email not registered or not verified");
    }

    const otpRecord = await this.prisma.otp_records.findFirst({
      where: {
        userId: user.id,
        type: "LOGIN",
        otp,
        expiresAt: { gt: new Date() },
        verified: false,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!otpRecord) {
      throw new ValidationError("Invalid or expired OTP");
    }

    await this.prisma.otp_records.update({
      where: { id: otpRecord.id },
      data: { verified: true },
    });

    await this.prisma.otp_records.deleteMany({
      where: { userId: user.id, type: "LOGIN" },
    });

    throwUsersOwnershipError("AuthService.verifyLoginOTP");

    const token = generateJwtToken({
      userId: user.id,
      email: user.email,
      subdomain: user.subdomain,
    });

    logger.info(`Login OTP verified for ${sanitizedEmail}`);

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        subdomain: user.subdomain,
        phone: user.phone,
      },
    };
  }

  /**
   * Login with email + password (for users who set a password).
   */
  async loginWithPassword({ email, password }: PasswordLoginParams): Promise<{ token: string; user: UserInfo }> {
    const sanitizedEmail = email.toLowerCase();

    const user = await this.prisma.users.findFirst({
      where: { email: sanitizedEmail, isEmailVerified: true },
    });

    if (!user) {
      throw new AuthenticationError("Invalid email or password");
    }

    if (!user.password) {
      throw new AuthenticationError(
        "Password not set. Please use OTP login or set a password first.",
      );
    }

    const isValid = await UserModel.comparePassword(password, user.password);
    if (!isValid) {
      throw new AuthenticationError("Invalid email or password");
    }

    const token = generateJwtToken({
      userId: user.id,
      email: user.email,
      subdomain: user.subdomain,
    });

    throwUsersOwnershipError("AuthService.loginWithPassword");

    logger.info(`Direct login successful for ${user.email}`);

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        subdomain: user.subdomain,
        phone: user.phone,
      },
    };
  }

  // ── Password Reset ────────────────────────────────────────────────────

  /**
   * Send password-reset OTP.
   * Returns { userId, userExists } so the route can shape the anti-enumeration response.
   */
  async requestPasswordReset({ email }: PasswordResetRequestParams): Promise<{ userId?: string; userExists: boolean }> {
    const sanitizedEmail = email.toLowerCase();

    const user = await this.prisma.users.findFirst({
      where: { email: sanitizedEmail, isEmailVerified: true },
    });

    if (!user) {
      logger.info(`Password reset requested for non-existent email: ${sanitizedEmail}`);
      return { userExists: false };
    }

    const otp = EmailService.generateOTP();
    await UserModel.createOTP(user.id, "PASSWORD_RESET", otp, OTP_EXPIRY_MINUTES);
    await EmailService.sendPasswordResetOTP(user.email, otp);

    logger.info(`Password reset OTP sent to ${user.email}`);

    return { userId: user.id, userExists: true };
  }

  /**
   * Verify password-reset OTP and return a short-lived reset token.
   */
  async verifyPasswordResetOTP({ userId, email, otp }: PasswordResetVerifyParams): Promise<{ resetToken: string }> {
    let user;
    if (userId) {
      user = await this.prisma.users.findUnique({ where: { id: userId } });
    } else if (email) {
      const sanitizedEmail = email.toLowerCase();
      user = await this.prisma.users.findFirst({
        where: { email: sanitizedEmail, isEmailVerified: true },
      });
    }

    if (!user) {
      throw new ValidationError("User not found");
    }

    const otpRecord = await this.prisma.otp_records.findFirst({
      where: {
        userId: user.id,
        type: "PASSWORD_RESET",
        otp,
        expiresAt: { gt: new Date() },
        verified: false,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!otpRecord) {
      throw new ValidationError("Invalid or expired OTP");
    }

    // Mark verified
    await this.prisma.otp_records.update({
      where: { id: otpRecord.id },
      data: { verified: true },
    });

    const resetToken = generateJwtToken({
      userId: user.id,
      purpose: "password_reset",
      exp: Math.floor(Date.now() / 1000) + 15 * 60, // 15 minutes
    });

    logger.info(`Password reset OTP verified for user ${user.id}`);

    return { resetToken };
  }

  /**
   * Reset password using the short-lived reset token.
   */
  async resetPassword({ resetToken, newPassword }: ResetPasswordParams): Promise<void> {
    let decoded: any;
    try {
      decoded = jwt.verify(resetToken, config.jwt.secret);
    } catch {
      throw new AuthenticationError("Invalid or expired reset token");
    }

    if (decoded.purpose !== "password_reset") {
      throw new AuthenticationError("Invalid reset token");
    }

    const userId = decoded.userId;
    const passwordHash = await UserModel.hashPassword(newPassword);

    throwUsersOwnershipError("AuthService.resetPassword");

    await this.prisma.otp_records.deleteMany({
      where: { userId, type: "PASSWORD_RESET" },
    });

    const user = await this.prisma.users.findUnique({ where: { id: userId } });
    if (user) {
      await EmailService.sendPasswordResetConfirmation(user.email);
    }

    logger.info(`Password reset successful for user ${userId}`);
  }

  // ── Token Operations ──────────────────────────────────────────────────

  /**
   * Verify a bearer token and return the user.
   */
  async verifyToken(bearerToken: string): Promise<{ user: UserInfo }> {
    const token = this._extractBearer(bearerToken);

    let decoded: any;
    try {
      decoded = jwt.verify(token, config.jwt.secret);
    } catch {
      throw new AuthenticationError("Invalid or expired token");
    }

    const user = await this.prisma.users.findUnique({
      where: { id: decoded.userId },
    });

    if (!user || !user.isActive) {
      throw new AuthenticationError("User not found or inactive");
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        subdomain: user.subdomain,
        subdomainName: user.subdomain,
        phone: user.phone,
      },
    };
  }

  /**
   * Refresh a (possibly expired) token. Max refresh age: 7 days.
   */
  async refreshToken(bearerToken: string): Promise<{ token: string; user: UserInfo }> {
    const token = this._extractBearer(bearerToken);

    let decoded: any;
    try {
      decoded = jwt.verify(token, config.jwt.secret, { ignoreExpiration: true });
    } catch {
      throw new AuthenticationError("Invalid token");
    }

    const tokenAge = Date.now() / 1000 - decoded.iat;
    const maxRefreshAge = 7 * 24 * 60 * 60; // 7 days
    if (tokenAge > maxRefreshAge) {
      throw new AuthenticationError("Token too old for refresh. Please login again.");
    }

    const user = await this.prisma.users.findUnique({
      where: { id: decoded.userId },
    });

    if (!user || !user.isActive) {
      throw new AuthenticationError("User not found or inactive");
    }

    const newToken = generateJwtToken({
      userId: user.id,
      email: user.email,
      subdomain: user.subdomain,
    });

    logger.info(`Token refreshed for ${user.email}`);

    return {
      token: newToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        subdomain: user.subdomain,
      },
    };
  }

  /**
   * Get current user data (for GET /verify with auth middleware).
   */
  async getCurrentUser(userId: string): Promise<{ user: Partial<UserInfo> }> {
    const user = await UserModel.findById(userId);
    if (!user) {
      throw new NotFoundError("User not found");
    }

    logger.info(`Token verified for ${user.email}`);

    return {
      user: {
        id: user.id,
        email: user.email,
        subdomain: user.subdomain,
        subdomainName: user.subdomain,
        isEmailVerified: (user as any).isEmailVerified,
      },
    };
  }

  // ── Private Helpers ───────────────────────────────────────────────────

  /**
   * Extract token string from "Bearer <token>" header value.
   */
  _extractBearer(authHeader: string): string {
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      throw new AuthenticationError("No token provided");
    }
    return authHeader.substring(7);
  }
}

// Singleton
let instance: AuthService | undefined;
function getAuthService(): AuthService {
  if (!instance) {
    instance = new AuthService();
  }
  return instance;
}

export { AuthService, getAuthService };
