/**
 * EmailService - OTP generation & email delivery via nodemailer.
 *
 * Uses a circuit breaker around the SMTP transport.
 */

import type { Transporter } from "nodemailer";

import nodemailer from "nodemailer";
const crypto = require("node:crypto");
import { CircuitBreaker } from "../lib/circuit-breaker";
import config from "../config/config";
import { getLogger } from "../lib";

const logger = getLogger("email-service");

// ── Module-level transport setup ────────────────────────────────────────────

let transporter: Transporter | null = null;

const emailBreaker = new CircuitBreaker({
  failureThreshold: 3,
  resetTimeout: 30_000,
  name: "email",
});

function getTransporter(): Transporter {
  if (transporter) {
    return transporter;
  }

  const emailConfig = config.email;

  if (!emailConfig.host || !emailConfig.user || !emailConfig.password) {
    logger.warn("Email configuration missing — emails will not be sent");
    // Return a stub that resolves
    transporter = {
      sendMail: async () => {
        logger.warn("Email not configured — skipping send");
        return { messageId: "not-configured" };
      },
    } as unknown as Transporter;
    return transporter;
  }

  transporter = nodemailer.createTransport({
    host: emailConfig.host,
    port: emailConfig.port,
    secure: emailConfig.port === 465,
    auth: { user: emailConfig.user, pass: emailConfig.password },
    pool: true,
    maxConnections: 3,
    maxMessages: 50,
    rateLimit: 5,
  });

  logger.info("Email transporter created", { host: emailConfig.host });
  return transporter;
}

// ── EmailService ────────────────────────────────────────────────────────────

class EmailService {
  /**
   * Generate a 6-digit numeric OTP.
   */
  static generateOTP(): string {
    return crypto.randomInt(100_000, 999_999).toString();
  }

  /**
   * Send a registration / login OTP.
   */
  static async sendOTP(email: string, otp: string): Promise<void> {
    const transport = getTransporter();
    const emailConfig = config.email;

    const mailOptions = {
      from: `"RestroNearMe" <${emailConfig.user}>`,
      to: email,
      subject: "Your Verification Code - RestroNearMe",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #FF6B35;">RestroNearMe Verification</h2>
          <p>Your verification code is:</p>
          <div style="background-color: #f4f4f4; padding: 20px; text-align: center; margin: 20px 0;">
            <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #333;">${otp}</span>
          </div>
          <p>This code will expire in <strong>10 minutes</strong>.</p>
          <p style="color: #666; font-size: 12px;">If you didn't request this code, please ignore this email.</p>
        </div>
      `,
    };

    try {
      await emailBreaker.fire(() => transport.sendMail(mailOptions));
      logger.info(`OTP sent to ${email}`);
    } catch (error) {
      logger.error("Failed to send OTP email:", error);
      throw new Error("Failed to send verification email");
    }
  }

  /**
   * Send a password-reset OTP.
   */
  static async sendPasswordResetOTP(email: string, otp: string): Promise<void> {
    const transport = getTransporter();
    const emailConfig = config.email;

    const mailOptions = {
      from: `"RestroNearMe" <${emailConfig.user}>`,
      to: email,
      subject: "Password Reset Code - RestroNearMe",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #FF6B35;">Password Reset</h2>
          <p>Your password reset code is:</p>
          <div style="background-color: #f4f4f4; padding: 20px; text-align: center; margin: 20px 0;">
            <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #333;">${otp}</span>
          </div>
          <p>This code will expire in <strong>10 minutes</strong>.</p>
          <p>If you didn't request a password reset, please ignore this email or contact support.</p>
          <p style="color: #666; font-size: 12px;">For security reasons, never share this code with anyone.</p>
        </div>
      `,
    };

    try {
      await emailBreaker.fire(() => transport.sendMail(mailOptions));
      logger.info(`Password reset OTP sent to ${email}`);
    } catch (error) {
      logger.error("Failed to send password reset OTP:", error);
      throw new Error("Failed to send password reset email");
    }
  }

  /**
   * Send password-reset confirmation.
   */
  static async sendPasswordResetConfirmation(email: string): Promise<void> {
    const transport = getTransporter();
    const emailConfig = config.email;

    const mailOptions = {
      from: `"RestroNearMe" <${emailConfig.user}>`,
      to: email,
      subject: "Password Successfully Reset - RestroNearMe",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #4CAF50;">Password Reset Successful</h2>
          <p>Your password has been successfully reset.</p>
          <p>If you did not make this change, please contact our support team immediately.</p>
          <p style="color: #666; font-size: 12px;">This is an automated message from RestroNearMe.</p>
        </div>
      `,
    };

    try {
      await emailBreaker.fire(() => transport.sendMail(mailOptions));
      logger.info(`Password reset confirmation sent to ${email}`);
    } catch (error) {
      logger.error("Failed to send password reset confirmation:", error);
      // Non-critical — don't throw
    }
  }

  /**
   * Send welcome email after registration.
   */
  static async sendWelcomeEmail(email: string, name: string): Promise<void> {
    const transport = getTransporter();
    const emailConfig = config.email;

    const mailOptions = {
      from: `"RestroNearMe" <${emailConfig.user}>`,
      to: email,
      subject: "Welcome to RestroNearMe! 🎉",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #FF6B35;">Welcome to RestroNearMe!</h2>
          <p>Hi ${name || "there"},</p>
          <p>Your account has been successfully created. You can now:</p>
          <ul>
            <li>Set up your restaurant menu</li>
            <li>Manage food items and categories</li>
            <li>Share your menu with customers</li>
          </ul>
          <p>Get started by logging into your dashboard.</p>
          <p style="color: #666; font-size: 12px;">Thank you for choosing RestroNearMe!</p>
        </div>
      `,
    };

    try {
      await emailBreaker.fire(() => transport.sendMail(mailOptions));
      logger.info(`Welcome email sent to ${email}`);
    } catch (error) {
      logger.error("Failed to send welcome email:", error);
      // Non-critical — don't throw
    }
  }

  /**
   * Return the current circuit-breaker status.
   */
  static getCircuitStatus() {
    return emailBreaker.getStatus();
  }
}

export { EmailService };
