/**
 * Production-ready security middleware configuration
 */

import type { Request, Response, NextFunction } from "express";
import type { Logger } from "winston";

const helmet = require("helmet");
import config from "./config";
import { AppError } from "../lib/errors";
import { getLogger } from "../lib/logger";

interface CorsConfig {
  origin: boolean | ((origin: string | undefined, callback: (err: Error | null, allow?: string | boolean) => void) => void);
  credentials: boolean;
  methods: string[];
  allowedHeaders: string[];
  exposedHeaders: string[];
  optionsSuccessStatus?: number;
  maxAge: number;
}

class SecurityConfig {
  static getHelmetConfig() {
    return helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: ["'self'"],
          imgSrc: ["'self'", "data:", "https:"],
          connectSrc: ["'self'"],
          fontSrc: ["'self'"],
          objectSrc: ["'none'"],
          mediaSrc: ["'self'"],
          frameSrc: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true,
      },
    });
  }

  static getCorsConfig(): CorsConfig {
    if (config.cors.allowAllOrigins) {
      getLogger("security").warn(
        "CORS is configured to allow ALL origins. This is not secure for production!"
      );
      return {
        origin: true,
        credentials: true,
        methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"],
        allowedHeaders: [
          "Content-Type",
          "Authorization",
          "X-Requested-With",
          "Accept",
          "Origin",
          "X-CSRF-Token",
          "X-Restaurant-Subdomain",
        ],
        exposedHeaders: ["Content-Length", "Content-Type"],
        maxAge: 86400,
      };
    }

    // Standard origin validation (more secure)
    const allowedOrigins: string[] = config.cors.allowedOrigins;

    // Wildcard domain patterns - these allow all subdomains
    const wildcardDomains: string[] = [
      "vercel.app",
      "restronear.me",
      "ondigitalocean.app",
    ];

    /**
     * Check if origin matches allowed origins or wildcard patterns
     */
    const isOriginAllowed = (origin: string): boolean => {
      // Check exact match first
      if (allowedOrigins.includes(origin)) {
        return true;
      }

      // Check wildcard domain patterns
      try {
        const url = new URL(origin);
        const hostname = url.hostname;

        // Check if hostname ends with any of the wildcard domains
        for (const domain of wildcardDomains) {
          if (hostname === domain || hostname.endsWith("." + domain)) {
            return true;
          }
        }
      } catch {
        getLogger("security").error("Invalid origin URL:", { origin });
        return false;
      }

      return false;
    };

    return {
      origin: function (
        origin: string | undefined,
        callback: (err: Error | null, allow?: string | boolean) => void
      ) {
        // Allow requests with no origin (mobile apps, postman, etc.)
        if (!origin) {return callback(null, true);}

        if (isOriginAllowed(origin)) {
          callback(null, origin);
        } else {
          getLogger("security").warn(`CORS blocked origin: ${origin}`);
          callback(new Error("Not allowed by CORS"));
        }
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"],
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "X-Requested-With",
        "Accept",
        "Origin",
        "X-CSRF-Token",
        "X-Restaurant-Subdomain",
      ],
      exposedHeaders: ["Content-Length", "Content-Type"],
      optionsSuccessStatus: 204,
      maxAge: 86400,
    };
  }

  static getGlobalRateLimit() {
    const { createRateLimiter } = require("./rate-limiter");
    return createRateLimiter({
      windowMs: config.rateLimit.windowMs,
      max: config.rateLimit.maxRequests,
      message: "Too many requests from this IP, please try again later.",
      prefix: "rl:global",
    });
  }

  static getRequestLoggingMiddleware() {
    const logger: Logger = getLogger("http");

    return (req: Request, res: Response, next: NextFunction): void => {
      logger.info(`${req.method} ${req.path}`, {
        requestId: (req as Request & { id?: string }).id,
        ip: req.ip,
        userAgent: config.isProd
          ? undefined
          : req.get("User-Agent")?.substring(0, 100),
      });
      next();
    };
  }

  static getErrorHandler() {
    const logger: Logger = getLogger("error-handler");

    return (
      err: Error & { statusCode?: number; code?: string; isOperational?: boolean },
      req: Request & { id?: string },
      res: Response,
      _next: NextFunction
    ): void => {
      const errorId = require("node:crypto")
        .randomBytes(8)
        .toString("hex") as string;

      // If it's an AppError (operational), handle gracefully
      if (err instanceof AppError && err.isOperational) {
        logger.warn(`Operational error ${errorId}:`, {
          message: err.message,
          statusCode: err.statusCode,
          code: err.code,
          requestId: req.id,
          url: req.url,
          method: req.method,
        });

        res.status(err.statusCode).json({
          error: err.message,
        });
        return;
      }

      // Programmer error or unknown — log full details
      logger.error(`Unexpected error ${errorId}:`, {
        message: err.message,
        stack: config.isDev ? err.stack : undefined,
        requestId: req.id,
        url: req.url,
        method: req.method,
        ip: req.ip,
      });

      res.status(err.statusCode || 500).json({
        error: config.isProd ? "Internal server error" : err.message,
      });
    };
  }

  static validateEnvironment(): void {
    const logger: Logger = getLogger("security");

    // Required in ALL environments — server cannot function without these
    const required: string[] = ["JWT_SECRET", "DATABASE_URL"];
    const missing = required.filter((v) => !process.env[v]);
    if (missing.length > 0) {
      logger.error("FATAL: Missing required environment variables", {
        missing,
      });
      process.exit(1);
    }

    // Validate JWT secret strength
    if (config.jwt.secret && config.jwt.secret.length < 32) {
      logger.error("FATAL: JWT_SECRET must be at least 32 characters long");
      process.exit(1);
    }

    // Reject known weak secrets
    const weakSecrets: string[] = [
      "your-super-secret-jwt-key-change-in-production",
      "dev-only-secret-key-change-for-production",
      "secret",
      "password",
      "123456",
    ];
    if (config.jwt.secret && weakSecrets.includes(config.jwt.secret)) {
      logger.error(
        "FATAL: Weak JWT_SECRET detected. Use a strong random secret."
      );
      process.exit(1);
    }

    // Warn about missing optional services (non-fatal)
    if (!config.email.user || !config.email.password) {
      logger.warn(
        "Email credentials not configured. OTP/email features will not work."
      );
    }
    if (
      !config.cloudinary.cloudName ||
      !config.cloudinary.apiKey ||
      !config.cloudinary.apiSecret
    ) {
      logger.warn(
        "Cloudinary credentials not configured. Image upload will not work."
      );
    }

    // Production-only strict checks
    if (config.isProd) {
      if (config.cors.allowAllOrigins) {
        logger.warn(
          "WARNING: ALLOW_ALL_ORIGINS=true is enabled in production. This overrides CORS protections."
        );
      }
      if (!config.trustProxy) {
        logger.warn(
          "TRUST_PROXY is not set. Rate limiting may not work behind a load balancer."
        );
      }
    }

    logger.info("Environment validation passed");
  }
}

export = SecurityConfig;
