/**
 * Database Middleware
 *
 * Ensures database connection and attaches Prisma client to request.
 */

import type { Request, Response, NextFunction } from "express";

import { getPrismaClient, connectDatabase } from "../lib";
import { getLogger } from "../lib/logger";
import config from "../config/config";

const logger = getLogger("database-middleware");

interface DbRequest extends Request {
  prisma?: unknown;
}

// Middleware to ensure database connection and attach Prisma client to request
const ensureDbConnected = async (
  req: DbRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  // Skip database connection for OPTIONS preflight requests
  // This prevents CORS issues when database is slow
  if (req.method === "OPTIONS") {
    return next();
  }

  try {
    // Ensure connection is established before proceeding
    await connectDatabase();
    const prisma = getPrismaClient();
    req.prisma = prisma;
    next();
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : String(error);
    logger.error("Database connection error:", error);
    res.status(500).json({
      error: "Database connection failed",
      details: config.isDev ? errMsg : undefined,
    });
  }
};

module.exports = { ensureDbConnected };
