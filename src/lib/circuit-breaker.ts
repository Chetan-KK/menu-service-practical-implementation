/**
 * Circuit Breaker Implementation
 *
 * Prevents cascading failures when external services are down.
 * Implements the Circuit Breaker pattern with three states:
 * - CLOSED: Normal operation, requests go through
 * - OPEN: Service is failing, requests fail fast
 * - HALF_OPEN: Testing if service has recovered
 *
 * Features:
 * - Exponential backoff for retry attempts
 * - Configurable failure thresholds
 * - Automatic recovery testing
 * - Fallback support
 * - Metrics tracking
 */

import type { Logger } from "winston";

import { getLogger } from "./logger";

const CircuitState = {
  CLOSED: "CLOSED",
  OPEN: "OPEN",
  HALF_OPEN: "HALF_OPEN",
} as const;

type CircuitStateValue = (typeof CircuitState)[keyof typeof CircuitState];

interface CircuitBreakerOptions {
  name?: string;
  failureThreshold?: number;
  successThreshold?: number;
  timeout?: number;
  resetTimeout?: number;
  fallback?: ((...args: unknown[]) => Promise<unknown>) | null;
}

interface CircuitBreakerStats {
  totalCalls: number;
  successfulCalls: number;
  failedCalls: number;
  rejectedCalls: number;
  fallbackCalls: number;
  lastFailureTime: number | null;
  lastSuccessTime: number | null;
}

interface CircuitBreakerStatus {
  name: string;
  state: CircuitStateValue;
  failureCount: number;
  successCount: number;
  lastError: string | null;
  nextAttempt: string | null;
  stats: CircuitBreakerStats & { successRate: string };
}

class CircuitBreaker {
  private name: string;
  private failureThreshold: number;
  private successThreshold: number;
  private timeout: number;
  private fallback: ((...args: unknown[]) => Promise<unknown>) | null;

  private state: CircuitStateValue;
  private failureCount: number;
  private successCount: number;
  private nextAttempt: number;
  private lastError: string | null;

  private stats: CircuitBreakerStats;
  private logger: Logger;

  constructor(options: CircuitBreakerOptions = {}) {
    this.name = options.name || "CircuitBreaker";
    this.failureThreshold = options.failureThreshold || 5;
    this.successThreshold = options.successThreshold || 2;
    this.timeout = options.timeout || 60000;
    this.fallback = options.fallback || null;

    // State
    this.state = CircuitState.CLOSED;
    this.failureCount = 0;
    this.successCount = 0;
    this.nextAttempt = Date.now();
    this.lastError = null;

    // Metrics
    this.stats = {
      totalCalls: 0,
      successfulCalls: 0,
      failedCalls: 0,
      rejectedCalls: 0,
      fallbackCalls: 0,
      lastFailureTime: null,
      lastSuccessTime: null,
    };

    this.logger = getLogger("circuit-breaker");
  }

  /**
   * Execute a function with circuit breaker protection.
   * Alias: `fire()` delegates here for backward compatibility.
   */
  async execute<T>(fn: (...args: unknown[]) => Promise<T>, ...args: unknown[]): Promise<T> {
    this.stats.totalCalls++;

    // Check if circuit is open
    if (this.state === CircuitState.OPEN) {
      if (Date.now() < this.nextAttempt) {
        // Circuit is open and timeout hasn't elapsed
        this.stats.rejectedCalls++;
        this.logger.warn(
          `[CircuitBreaker:${this.name}] Circuit OPEN, request rejected`
        );

        if (this.fallback) {
          this.stats.fallbackCalls++;
          return (await this.fallback(...args)) as T;
        }

        throw new Error(`Circuit breaker is OPEN for ${this.name}`);
      }

      // Timeout elapsed, transition to half-open
      this.state = CircuitState.HALF_OPEN;
      this.successCount = 0;
      this.logger.info(
        `[CircuitBreaker:${this.name}] Transitioning to HALF_OPEN for testing`
      );
    }

    try {
      // Execute the function
      const result = await fn(...args);

      // Success
      return this.onSuccess(result);
    } catch (error) {
      // Failure
      return this.onFailure(error as Error, ...args);
    }
  }

  /**
   * Handle successful execution
   */
  private onSuccess<T>(result: T): T {
    this.stats.successfulCalls++;
    this.stats.lastSuccessTime = Date.now();

    if (this.state === CircuitState.HALF_OPEN) {
      this.successCount++;

      if (this.successCount >= this.successThreshold) {
        // Enough successes, close the circuit
        this.state = CircuitState.CLOSED;
        this.failureCount = 0;
        this.logger.info(
          `[CircuitBreaker:${this.name}] Circuit CLOSED after recovery`
        );
      }
    } else if (this.state === CircuitState.CLOSED) {
      // Reset failure count on success
      this.failureCount = 0;
    }

    return result;
  }

  /**
   * Handle failed execution
   */
  private async onFailure<T>(error: Error, ...args: unknown[]): Promise<T> {
    this.stats.failedCalls++;
    this.stats.lastFailureTime = Date.now();
    this.lastError = error.message;
    this.failureCount++;

    this.logger.error(
      `[CircuitBreaker:${this.name}] Failure #${this.failureCount}:`,
      error.message
    );

    if (this.state === CircuitState.HALF_OPEN) {
      // Failed in half-open, reopen the circuit
      this.state = CircuitState.OPEN;
      this.nextAttempt = Date.now() + this.timeout;
      this.logger.warn(
        `[CircuitBreaker:${this.name}] Circuit reopened, next attempt in ${this.timeout}ms`
      );
    } else if (this.failureCount >= this.failureThreshold) {
      // Threshold reached, open the circuit
      this.state = CircuitState.OPEN;
      this.nextAttempt = Date.now() + this.timeout;
      this.logger.error(
        `[CircuitBreaker:${this.name}] Circuit OPENED after ${this.failureCount} failures`
      );
    }

    // Try fallback
    if (this.fallback) {
      this.stats.fallbackCalls++;
      this.logger.info(`[CircuitBreaker:${this.name}] Using fallback`);
      return (await this.fallback(...args)) as T;
    }

    throw error;
  }

  /**
   * Alias for `execute()` — used by email.service and other callers.
   */
  async fire<T>(fn: (...args: unknown[]) => Promise<T>, ...args: unknown[]): Promise<T> {
    return this.execute(fn, ...args);
  }

  /**
   * Manually reset the circuit breaker
   */
  reset(): void {
    this.state = CircuitState.CLOSED;
    this.failureCount = 0;
    this.successCount = 0;
    this.nextAttempt = Date.now();
    this.lastError = null;
    this.logger.info(`[CircuitBreaker:${this.name}] Manually reset`);
  }

  /**
   * Get current state and metrics
   */
  getStatus(): CircuitBreakerStatus {
    return {
      name: this.name,
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      lastError: this.lastError,
      nextAttempt:
        this.state === CircuitState.OPEN
          ? new Date(this.nextAttempt).toISOString()
          : null,
      stats: {
        ...this.stats,
        successRate:
          this.stats.totalCalls > 0
            ? (
                (this.stats.successfulCalls / this.stats.totalCalls) *
                100
              ).toFixed(2) + "%"
            : "N/A",
      },
    };
  }
}

/**
 * Create a circuit breaker with default settings
 */
function createCircuitBreaker(
  name: string,
  options: Omit<CircuitBreakerOptions, "name"> = {}
): CircuitBreaker {
  return new CircuitBreaker({
    name,
    ...options,
  });
}

export {
  CircuitBreaker,
  CircuitState,
  createCircuitBreaker,
  type CircuitBreakerStatus,
};
