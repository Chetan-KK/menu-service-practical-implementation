/**
 * OTP cleanup scheduler.
 *
 * Periodically removes expired OTP records from the database.
 */

import { UserModel } from "../models";
import { getLogger } from "../lib";
import config from "../config/config";

const logger = getLogger("otp-cleanup");

const OTP_CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

let cleanupInterval: ReturnType<typeof setInterval> | null = null;

/**
 * Delete all expired OTP records.
 * @returns Count of deleted records.
 */
async function cleanupExpiredOTPs(): Promise<number> {
  try {
    const result = await UserModel.deleteExpiredOTPs();
    const deletedCount = result?.count || 0;

    if (deletedCount > 0) {
      logger.info(`Cleaned up ${deletedCount} expired OTP records`);
    }

    return deletedCount;
  } catch (error) {
    logger.error("OTP cleanup failed:", error);
    return 0;
  }
}

/**
 * Start the cleanup scheduler.
 */
function startCleanupScheduler(): void {
  if (cleanupInterval) {
    logger.warn("OTP cleanup scheduler already running");
    return;
  }

  const interval = config.otpCleanup.intervalMs || OTP_CLEANUP_INTERVAL_MS;

  // Run immediately on start
  cleanupExpiredOTPs();

  cleanupInterval = setInterval(() => {
    cleanupExpiredOTPs();
  }, interval);

  // Don't keep the process alive just for cleanup
  if (cleanupInterval && typeof cleanupInterval === "object" && "unref" in cleanupInterval) {
    cleanupInterval.unref();
  }

  logger.info(`OTP cleanup scheduler started (interval: ${interval}ms)`);
}

/**
 * Stop the cleanup scheduler.
 */
function stopCleanupScheduler(): void {
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
    logger.info("OTP cleanup scheduler stopped");
  }
}

/**
 * Check if the scheduler is running.
 */
function isSchedulerRunning(): boolean {
  return cleanupInterval !== null;
}

export {
  cleanupExpiredOTPs,
  startCleanupScheduler,
  stopCleanupScheduler,
  isSchedulerRunning,
  OTP_CLEANUP_INTERVAL_MS,
};
