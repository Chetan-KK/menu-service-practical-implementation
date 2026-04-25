/**
 * Menus Backend Microservice
 *
 * Handles all menu-related operations for RestroNearMe:
 * - Food items CRUD
 * - Categories CRUD
 * - Combos CRUD
 * - Time slots CRUD
 * - Public menu endpoints
 *
 * Shares the same PostgreSQL database and JWT secret with the api-service.
 */

import type { Request, Response, NextFunction } from "express";

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const compression = require("compression");
const config = require("./config/config");
const SecurityConfig = require("./config/security");
const { connectDatabase, disconnectDatabase, getLogger } = require("./lib");

const logger = getLogger("server");

// Import routes
const foodItemsRouter = require("./routes/food-items");
const categoriesRouter = require("./routes/categories");
const combosRouter = require("./routes/combos");
const timeSlotsRouter = require("./routes/time-slots");
const galleryRouter = require("./routes/gallery");
const showAddItemsSettingsRouter = require("./routes/settings/show-add-items");
const takeawaySettingsRouter = require("./routes/settings/takeaway");
const publicRouter = require("./routes/public");
const imagesRouter = require("./routes/images");
const versionRouter = require("./routes/version");
const { authenticate } = require("./middleware/auth");
const { bodySizeLimitErrorHandler } = require("./middleware/body-size-limits");
const { enforceCatalogOwnership } = require("./middleware/catalog-ownership");
const { requestId } = require("./middleware/request-id");
const { startCleanupScheduler, stopCleanupScheduler } = require("./services/otp-cleanup.service");

const app = express();

// Trust proxy (for DigitalOcean / load balancers)
if (config.trustProxy) {
  app.set("trust proxy", 1);
}

// Security middleware
app.use(SecurityConfig.getHelmetConfig());
app.use(cors(SecurityConfig.getCorsConfig()));

// Request parsing
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Compression
app.use(compression());

// Global rate limiter
app.use(SecurityConfig.getGlobalRateLimit());

// Request ID for distributed tracing (before logging so logs include it)
app.use(requestId);

// Request logging
app.use(SecurityConfig.getRequestLoggingMiddleware());

// Server reference for graceful shutdown
let server: ReturnType<typeof app.listen> | null = null;
let isShuttingDown = false;

// Reject new requests during shutdown (return 503 for load balancer awareness)
app.use((req: Request, res: Response, next: NextFunction) => {
  if (isShuttingDown) {
    res.set("Connection", "close");
    return res.status(503).json({
      success: false,
      error: "Service is shutting down",
      service: "menus-backend",
    });
  }
  next();
});

// Health check endpoints (Kubernetes / Docker / load balancer probes)

// Liveness — is the process alive? (lightweight, no I/O)
app.get("/health/live", (req: Request, res: Response) => {
  res.json({
    status: "alive",
    service: "menus-backend",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Readiness — can the service handle requests? (checks DB)
app.get("/health/ready", async (req: Request, res: Response) => {
  try {
    const { checkDatabaseHealth } = require("./lib/db");

    const dbHealth = await checkDatabaseHealth();

    const isReady = dbHealth.healthy;
    const status = isReady ? "ready" : "not-ready";

    res.status(isReady ? 200 : 503).json({
      status,
      service: "menus-backend",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      checks: {
        database: dbHealth,
      },
    });
  } catch (error: any) {
    res.status(503).json({
      status: "not-ready",
      service: "menus-backend",
      timestamp: new Date().toISOString(),
      error: error.message,
    });
  }
});

// Legacy /health route — delegates to readiness check
app.get("/health", async (req: Request, res: Response) => {
  try {
    const { checkDatabaseHealth } = require("./lib/db");
    const dbHealth = await checkDatabaseHealth();

    res.json({
      status: dbHealth.healthy ? "healthy" : "degraded",
      service: "menus-backend",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      database: dbHealth,
    });
  } catch (error: any) {
    res.status(503).json({
      status: "unhealthy",
      service: "menus-backend",
      timestamp: new Date().toISOString(),
      error: error.message,
    });
  }
});

// Add Vary: Origin header (matches api-service behavior)
app.use((req: Request, res: Response, next: NextFunction) => {
  res.append("Vary", "Origin");
  next();
});

// Canonical menu namespace routes
app.use("/v1/menu/fooditems", enforceCatalogOwnership("fooditems"), foodItemsRouter);
app.use("/v1/menu/categories", enforceCatalogOwnership("categories"), categoriesRouter);
app.use("/v1/menu/combos", combosRouter);
app.use("/v1/menu/time-slots", timeSlotsRouter);
app.use("/v1/menu/gallery", galleryRouter);
app.use("/v1/menu/images", imagesRouter);
app.use("/v1/menu/public", publicRouter);
app.use("/v1/menu/version", versionRouter);
app.use("/v1/menu/settings/show-add-items", authenticate, showAddItemsSettingsRouter);
app.use("/v1/menu/settings/takeaway", authenticate, takeawaySettingsRouter);

// Body size limit error handler (before general error handler)
app.use(bodySizeLimitErrorHandler);

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: "Endpoint not found",
  });
});

// Global error handler
app.use(SecurityConfig.getErrorHandler());

// Validate environment variables at startup (all environments)
SecurityConfig.validateEnvironment();

// Start server
async function startServer(): Promise<void> {
  try {
    // Connect to database
    await connectDatabase();
    logger.info("Database connected");

    const port = config.port;
    server = app.listen(port, () => {
      logger.info(`Server running on port ${port}`, {
        env: config.nodeEnv,
        health: `http://localhost:${port}/health`,
      });
    });

    // Start OTP cleanup scheduler (runs every 10 minutes)
    startCleanupScheduler();
    logger.info("OTP cleanup scheduler started");
  } catch (error: any) {
    logger.error("Failed to start server", { error: error.message });
    process.exit(1);
  }
}

// Crash handlers
process.on("uncaughtException", (error: Error) => {
  logger.error("FATAL uncaughtException", { message: error.message, stack: error.stack });
  process.exit(1);
});

process.on("unhandledRejection", (reason: unknown, _promise: Promise<unknown>) => {
  logger.error("unhandledRejection", { reason: String(reason) });
});

// Graceful shutdown — correct drain order per goldbergyoni/nodebestpractices §6.27
const gracefulShutdown = async (signal: string): Promise<void> => {
  if (isShuttingDown) {
    return;
  } // Prevent double shutdown
  isShuttingDown = true;
  logger.info(`${signal} received, starting graceful shutdown...`);

  // Force exit after 30s if graceful shutdown hangs
  const forceExit = setTimeout(() => {
    logger.error("Forced exit after 30s timeout");
    process.exit(1);
  }, 30000);
  forceExit.unref();

  // 1. Stop accepting new connections, wait for in-flight requests to drain
  if (server) {
    await new Promise<void>((resolve) => {
      server!.close((err?: Error) => {
        if (err) {
          logger.error("Error closing HTTP server", { error: err.message });
        } else {
          logger.info("HTTP server closed, all in-flight requests drained");
        }
        resolve();
      });
    });
  }

  // 2. Stop schedulers (no new work)
  stopCleanupScheduler();

  // 3. Disconnect database (last — in-flight requests may still need it during drain)
  await disconnectDatabase();
  logger.info("Database disconnected");

  logger.info("Graceful shutdown complete");
  process.exit(0);
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

// Start if run directly
startServer();

// Export for testing
module.exports = app;
