/**
 * Menus Backend Configuration
 *
 * Centralized configuration from environment variables.
 * Single source of truth — no process.env reads elsewhere.
 */

require("dotenv").config();

interface AppConfig {
  port: number;
  nodeEnv: string;
  isDev: boolean;
  isProd: boolean;

  database: {
    url: string | undefined;
    directUrl: string | undefined;
    pgbouncerEnabled: boolean;
  };

  jwt: {
    secret: string | undefined;
    expiresIn: string;
    refreshExpiresIn: string;
  };

  cors: {
    allowedOrigins: string[];
    allowAllOrigins: boolean;
  };

  rateLimit: {
    windowMs: number;
    maxRequests: number;
  };

  trustProxy: boolean;

  logging: {
    level: string;
  };

  email: {
    user: string | undefined;
    password: string | undefined;
    host: string | undefined;
    port: number;
    service: string;
    from: string | undefined;
  };

  cloudinary: {
    cloudName: string | undefined;
    apiKey: string | undefined;
    apiSecret: string | undefined;
  };

  otpCleanup: {
    intervalMs: number;
  };
}

const config: AppConfig = {
  port: parseInt(process.env.PORT || "3003"),
  nodeEnv: process.env.NODE_ENV || "development",
  isDev: (process.env.NODE_ENV || "development") === "development",
  isProd: process.env.NODE_ENV === "production",

  database: {
    url: process.env.DATABASE_URL,
    directUrl: process.env.DIRECT_URL,
    pgbouncerEnabled: process.env.PGBOUNCER_ENABLED === "true",
  },

  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || "15m",
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
  },

  cors: {
    allowedOrigins: process.env.ALLOWED_ORIGINS
      ? process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim())
      : ["http://localhost:3000", "http://localhost:3005"],
    allowAllOrigins: process.env.ALLOW_ALL_ORIGINS === "true",
  },

  rateLimit: {
    windowMs:
      parseInt(process.env.RATE_LIMIT_WINDOW_MS || "") || 15 * 60 * 1000,
    maxRequests:
      parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || "") || 100,
  },

  trustProxy: process.env.TRUST_PROXY === "true",

  logging: {
    level: process.env.LOG_LEVEL || "info",
  },

  email: {
    user: process.env.EMAIL_USER,
    password: process.env.EMAIL_PASSWORD,
    host: process.env.EMAIL_HOST,
    port: parseInt(process.env.EMAIL_PORT || "587"),
    service: process.env.EMAIL_SERVICE || "gmail",
    from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
  },

  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  },

  otpCleanup: {
    intervalMs:
      parseInt(process.env.OTP_CLEANUP_INTERVAL_MS || "") || 10 * 60 * 1000,
  },
};

export = config;
