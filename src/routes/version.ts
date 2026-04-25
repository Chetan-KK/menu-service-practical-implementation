/**
 * Version Routes
 *
 * API version and service information endpoints.
 * Useful for monitoring, debugging, and CI/CD validation.
 *
 * @module routes/version
 */

import type { Request, Response } from "express";

const express = require("express");
const router = express.Router();
const config = require("../config/config");

/**
 * Get API Version Information
 *
 * GET /api/version
 *
 * @route GET /
 * @access Public
 */
router.get("/", (req: Request, res: Response) => {
  res.json({
    success: true,
    service: "menus-backend",
    version: "1.0.0",
    environment: config.nodeEnv || "production",
    node_version: process.version,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    health: "operational",
  });
});

/**
 * Get Detailed System Information
 *
 * GET /api/version/detailed
 *
 * @route GET /detailed
 * @access Public
 */
router.get("/detailed", (req: Request, res: Response) => {
  const memoryUsage = process.memoryUsage();

  res.json({
    success: true,
    service: "menus-backend",
    version: "1.0.0",
    environment: config.nodeEnv || "production",
    node_version: process.version,
    platform: process.platform,
    architecture: process.arch,
    uptime_seconds: Math.floor(process.uptime()),
    uptime_formatted: formatUptime(process.uptime()),
    memory: {
      rss: `${Math.round(memoryUsage.rss / 1024 / 1024)}MB`,
      heapTotal: `${Math.round(memoryUsage.heapTotal / 1024 / 1024)}MB`,
      heapUsed: `${Math.round(memoryUsage.heapUsed / 1024 / 1024)}MB`,
      external: `${Math.round(memoryUsage.external / 1024 / 1024)}MB`,
    },
    timestamp: new Date().toISOString(),
    health: "operational",
  });
});

/**
 * Format uptime in human-readable format
 */
function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);

  const parts: string[] = [];
  if (days > 0) { parts.push(`${days}d`); }
  if (hours > 0) { parts.push(`${hours}h`); }
  if (minutes > 0) { parts.push(`${minutes}m`); }
  if (secs > 0 || parts.length === 0) { parts.push(`${secs}s`); }

  return parts.join(" ");
}

module.exports = router;
