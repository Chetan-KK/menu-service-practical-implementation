/**
 * Menus Backend Database Connection
 *
 * Prisma client singleton for menu-related database operations.
 * Connects to the shared PostgreSQL database.
 */

import type { PrismaClient as PrismaClientType } from "@prisma/client";
import type { Logger } from "winston";

const { PrismaClient } = require("@prisma/client");
import config from "../config/config";
import { getLogger } from "./logger";

const logger: Logger = getLogger("database");

let prismaInstance: PrismaClientType | null = null;

function shouldUsePgBouncerMode(rawUrl: string): boolean {
  if (config.database.pgbouncerEnabled) {
    return true;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return false;
  }

  // Respect explicit URL override when already provided
  if (parsedUrl.searchParams.get("pgbouncer") === "true") {
    return true;
  }

  // Auto-detect common pooled/pgbouncer hosts and ports
  const pooledHostPattern = /(pooler|pgbouncer|proxy)/i;
  const pooledPorts = new Set(["6432", "6543"]);

  return (
    pooledHostPattern.test(parsedUrl.hostname) ||
    pooledPorts.has(parsedUrl.port)
  );
}

function buildDatabaseUrl(rawUrl?: string): string {
  if (!rawUrl) {
    throw new Error("DATABASE_URL is not configured");
  }

  const usePgBouncerMode = shouldUsePgBouncerMode(rawUrl);

  // If PgBouncer compatibility isn't needed, keep URL unchanged
  if (!usePgBouncerMode) {
    return rawUrl;
  }

  const url = new URL(rawUrl);

  // Required for transaction-pooling PgBouncer with Prisma
  if (!url.searchParams.has("pgbouncer")) {
    url.searchParams.set("pgbouncer", "true");
  }

  // Reduces prepared-statement collisions through poolers
  if (!url.searchParams.has("statement_cache_size")) {
    url.searchParams.set("statement_cache_size", "0");
  }

  if (!config.database.pgbouncerEnabled) {
    logger.warn(
      "PgBouncer compatibility auto-enabled from DATABASE_URL. Set PGBOUNCER_ENABLED=true to make this explicit.",
    );
  }

  return url.toString();
}

/**
 * Get or create Prisma client instance (singleton)
 */
function getPrismaClient(): PrismaClientType {
  if (!prismaInstance) {
    const databaseUrl = buildDatabaseUrl(config.database.url);

    prismaInstance = new PrismaClient({
      datasources: {
        db: {
          url: databaseUrl,
        },
      },
      log: config.isDev ? ["query", "error", "warn"] : ["error"],
    });

    if (shouldUsePgBouncerMode(databaseUrl)) {
      logger.info(
        "Prisma initialized with PgBouncer-compatible settings",
      );
    }

    // Graceful shutdown
    process.on("beforeExit", async () => {
      await prismaInstance?.$disconnect();
    });
  }

  return prismaInstance!;
}

/**
 * Connect to database
 */
async function connectDatabase(): Promise<boolean> {
  const prisma = getPrismaClient();

  try {
    await prisma.$connect();
    logger.info("Connected to PostgreSQL");
    return true;
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Unknown error";
    logger.error("Connection failed:", message);
    throw error;
  }
}

/**
 * Disconnect from database
 */
async function disconnectDatabase(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
    logger.info("Disconnected");
  }
}

interface DatabaseHealthResult {
  healthy: boolean;
  error?: string;
}

/**
 * Health check
 */
async function checkDatabaseHealth(): Promise<DatabaseHealthResult> {
  try {
    const prisma = getPrismaClient();
    await prisma.$queryRaw`SELECT 1`;
    return { healthy: true };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Unknown error";
    return { healthy: false, error: message };
  }
}

export {
  getPrismaClient,
  connectDatabase,
  disconnectDatabase,
  checkDatabaseHealth,
};
