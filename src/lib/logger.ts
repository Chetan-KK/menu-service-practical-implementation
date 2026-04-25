/**
 * API Service Logger
 *
 * Centralized logging using Winston
 */

import type { Logger, Logform } from "winston";

import winston from "winston";
import config from "../config/config";

// Custom format for console output
const consoleFormat = winston.format.combine(
  winston.format.timestamp({ format: "YYYY-MM-DD HH:mm:ss" }),
  winston.format.colorize(),
  winston.format.printf((info: Logform.TransformableInfo) => {
      const {
        timestamp,
        level,
        message,
        service,
        ...meta
      } = info as Logform.TransformableInfo & {
        timestamp?: string;
        service?: string;
      };
      const serviceName = service ? `[${service}]` : "";
      const metaStr = Object.keys(meta).length
        ? ` ${JSON.stringify(meta)}`
        : "";
      return `${timestamp ?? new Date().toISOString()} ${level} ${serviceName} ${String(message)}${metaStr}`;
    })
);

// JSON format for production/logging systems
const jsonFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.json()
);

/**
 * Create a logger for a specific component
 */
function createLogger(componentName: string): Logger {
  const logger: Logger = winston.createLogger({
    level: config.logging.level,
    defaultMeta: { service: componentName },
    transports: [
      // Console output
      new winston.transports.Console({
        format: config.isDev ? consoleFormat : jsonFormat,
      }),
    ],
  });

  // Add file transport in production
  if (config.isProd) {
    logger.add(
      new winston.transports.File({
        filename: `logs/${componentName}-error.log`,
        level: "error",
        format: jsonFormat,
      })
    );

    logger.add(
      new winston.transports.File({
        filename: `logs/${componentName}-combined.log`,
        format: jsonFormat,
      })
    );
  }

  return logger;
}

// Pre-configured loggers
const loggers: Record<string, Logger> = {
  api: createLogger("api"),
  auth: createLogger("auth"),
  menu: createLogger("menu"),
};

/**
 * Get logger for a component
 */
function getLogger(componentName: string): Logger {
  return loggers[componentName] || createLogger(componentName);
}

export { createLogger, getLogger, loggers };
