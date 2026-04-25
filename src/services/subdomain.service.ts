/**
 * SubdomainService - High-performance subdomain availability checker
 *
 * Designed to handle millions of users efficiently with:
 * - In-memory LRU cache with TTL
 * - Reserved/blacklisted word filtering
 * - RFC 1123 compliant validation
 * - Intelligent suggestion generation
 *
 * Singleton via `getSubdomainService()`.
 */

import { getPrismaClient } from "../lib";

interface AvailabilityResult {
  available: boolean;
  reason?: string;
}

interface ValidationResult {
  valid: boolean;
  reason?: string;
}

interface CacheEntry {
  data: AvailabilityResult;
  timestamp: number;
}

interface SuggestionCandidate {
  subdomain: string;
  strategy: string;
  priority: number;
}

interface ScoredSuggestion {
  subdomain: string;
  score: number;
  strategy: string;
}

class SubdomainService {
  private prisma: any;
  private cache: Map<string, CacheEntry>;
  private cacheMaxSize: number;
  private cacheTTL: number;
  private cacheHits: number;
  private cacheMisses: number;
  private reservedSubdomains: Set<string>;
  private blacklistedWords: Set<string>;

  constructor() {
    this.prisma = getPrismaClient();

    // In-memory LRU cache for recently checked subdomains
    this.cache = new Map();
    this.cacheMaxSize = 10000;
    this.cacheTTL = 5 * 60 * 1000; // 5 minutes

    // Cache statistics
    this.cacheHits = 0;
    this.cacheMisses = 0;

    // Reserved subdomains that cannot be used
    this.reservedSubdomains = new Set([
      "www",
      "api",
      "admin",
      "app",
      "mail",
      "email",
      "support",
      "help",
      "blog",
      "docs",
      "status",
      "dashboard",
      "portal",
      "test",
      "staging",
      "dev",
      "development",
      "production",
      "prod",
      "demo",
      "sandbox",
      "cdn",
      "static",
      "assets",
      "media",
      "ftp",
      "ssh",
      "vpn",
      "login",
      "signup",
      "register",
      "auth",
      "oauth",
      "payment",
      "checkout",
      "order",
      "orders",
      "invoice",
      "billing",
      "account",
      "settings",
      "profile",
      "user",
      "users",
      "client",
      "clients",
      "customer",
      "customers",
      "vendor",
      "vendors",
      "partner",
      "partners",
      "affiliate",
      "webhooks",
      "callback",
      "api-docs",
      "swagger",
      "graphql",
      "websocket",
      "ws",
      "socket",
      "realtime",
      "live",
      "monitoring",
      "metrics",
      "analytics",
      "tracking",
      "logs",
      "security",
      "privacy",
      "terms",
      "legal",
      "about",
      "contact",
    ]);

    // Blacklisted/inappropriate words
    this.blacklistedWords = new Set([
      "admin",
      "root",
      "system",
      "null",
      "undefined",
    ]);
  }

  /**
   * Check if subdomain is available
   * Uses cache-aside pattern with database fallback
   */
  async checkAvailability(subdomain: string): Promise<AvailabilityResult> {
    const normalized = this.normalizeSubdomain(subdomain);

    // Validate format
    const validation = this.validateSubdomainFormat(normalized);
    if (!validation.valid) {
      return { available: false, reason: validation.reason };
    }

    // Check reserved words
    if (this.isReserved(normalized)) {
      return { available: false, reason: "subdomain_reserved" };
    }

    // Check blacklist
    if (this.isBlacklisted(normalized)) {
      return { available: false, reason: "subdomain_not_allowed" };
    }

    // Check cache first
    const cached = this.getFromCache(normalized);
    if (cached !== null) {
      this.cacheHits++;
      return cached;
    }
    this.cacheMisses++;

    // Query database
    const existingUser = await this.prisma.users.findUnique({
      where: { subdomain: normalized },
      select: { id: true },
    });

    const result: AvailabilityResult = {
      available: !existingUser,
      reason: existingUser ? "subdomain_taken" : undefined,
    };

    // Cache the result
    this.setCache(normalized, result);

    return result;
  }

  /**
   * Bulk check multiple subdomains
   */
  async bulkCheckAvailability(
    subdomains: string[],
  ): Promise<Record<string, AvailabilityResult>> {
    if (!Array.isArray(subdomains) || subdomains.length === 0) {
      throw new Error("Invalid subdomains array");
    }

    if (subdomains.length > 50) {
      throw new Error("Maximum 50 subdomains per bulk check");
    }

    const results: Record<string, AvailabilityResult> = {};
    const toCheck: string[] = [];

    // Validate and check cache
    for (const subdomain of subdomains) {
      const normalized = this.normalizeSubdomain(subdomain);
      const validation = this.validateSubdomainFormat(normalized);

      if (!validation.valid) {
        results[subdomain] = { available: false, reason: validation.reason };
        continue;
      }

      if (this.isReserved(normalized) || this.isBlacklisted(normalized)) {
        results[subdomain] = {
          available: false,
          reason: this.isReserved(normalized)
            ? "subdomain_reserved"
            : "subdomain_not_allowed",
        };
        continue;
      }

      const cached = this.getFromCache(normalized);
      if (cached !== null) {
        results[subdomain] = cached;
        this.cacheHits++;
      } else {
        toCheck.push(normalized);
        this.cacheMisses++;
      }
    }

    // Batch query remaining
    if (toCheck.length > 0) {
      const existingUsers = await this.prisma.users.findMany({
        where: { subdomain: { in: toCheck } },
        select: { subdomain: true },
      });

      const takenSubdomains = new Set(
        existingUsers.map((u: { subdomain: string }) => u.subdomain),
      );

      for (const subdomain of toCheck) {
        const result: AvailabilityResult = {
          available: !takenSubdomains.has(subdomain),
          reason: takenSubdomains.has(subdomain)
            ? "subdomain_taken"
            : undefined,
        };
        results[subdomain] = result;
        this.setCache(subdomain, result);
      }
    }

    return results;
  }

  /**
   * Generate suggestions if subdomain is taken
   */
  async generateSuggestions(
    baseSubdomain: string,
    limit: number = 10,
  ): Promise<ScoredSuggestion[]> {
    const normalized = this.normalizeSubdomain(baseSubdomain);
    const candidates: SuggestionCandidate[] = [];

    // Strategy 1: Number suffixes
    for (let i = 1; i <= 10; i++) {
      candidates.push({
        subdomain: `${normalized}${i}`,
        strategy: "number_suffix",
        priority: 3,
      });
    }

    // Strategy 2: Contextual suffixes (restaurant-related)
    const contextualSuffixes = [
      "menu",
      "eats",
      "kitchen",
      "dining",
      "food",
      "cafe",
      "bistro",
      "official",
      "hq",
      "online",
      "order",
      "delivery",
    ];
    contextualSuffixes.forEach((suffix, index) => {
      candidates.push({
        subdomain: `${normalized}${suffix}`,
        strategy: "contextual_suffix",
        priority: index < 4 ? 1 : 2,
      });
    });

    // Strategy 3: Prefixes
    const prefixes = ["the", "get", "try", "my", "go", "eat"];
    prefixes.forEach((prefix, index) => {
      candidates.push({
        subdomain: `${prefix}${normalized}`,
        strategy: "prefix",
        priority: index < 3 ? 1 : 2,
      });
    });

    // Strategy 4: Year suffixes
    const currentYear = new Date().getFullYear();
    for (let offset = 0; offset <= 3; offset++) {
      candidates.push({
        subdomain: `${normalized}${currentYear - offset}`,
        strategy: "year_suffix",
        priority: 2,
      });
    }

    // Strategy 5: Memorable numbers
    [123, 777, 101].forEach((num) => {
      candidates.push({
        subdomain: `${normalized}${num}`,
        strategy: "memorable_number",
        priority: 4,
      });
    });

    // Validate and filter candidates
    const validCandidates = candidates.filter((c) => {
      const validation = this.validateSubdomainFormat(c.subdomain);
      return (
        validation.valid &&
        !this.isReserved(c.subdomain) &&
        !this.isBlacklisted(c.subdomain)
      );
    });

    // Bulk check availability
    const uniqueSubdomains = [
      ...new Set(validCandidates.map((c) => c.subdomain)),
    ];
    const availabilityMap = await this.bulkCheckAvailability(uniqueSubdomains);

    // Filter to available and score
    const availableSuggestions = validCandidates
      .filter((c) => availabilityMap[c.subdomain]?.available)
      .map((c) => ({
        subdomain: c.subdomain,
        score: this._calculateScore(c, normalized),
        strategy: c.strategy,
      }));

    // Deduplicate and sort by score
    const seen = new Set<string>();
    const dedupedSuggestions = availableSuggestions.filter((s) => {
      if (seen.has(s.subdomain)) {return false;}
      seen.add(s.subdomain);
      return true;
    });

    return dedupedSuggestions.sort((a, b) => b.score - a.score).slice(0, limit);
  }

  /**
   * Calculate suggestion score
   */
  _calculateScore(candidate: SuggestionCandidate, original: string): number {
    let score = 100;

    // Priority penalty
    score -= (candidate.priority || 3) * 10;

    // Length similarity bonus
    const lengthDiff = Math.abs(candidate.subdomain.length - original.length);
    score -= lengthDiff * 2;

    // Shorter subdomain bonus
    if (candidate.subdomain.length <= 15) {score += 10;}
    if (candidate.subdomain.length > 25) {score -= 20;}

    // Strategy bonuses
    switch (candidate.strategy) {
      case "contextual_suffix":
        score += 10;
        break;
      case "prefix":
        score += 8;
        break;
      case "year_suffix":
        score += 7;
        break;
      case "number_suffix":
        score += 5;
        break;
    }

    return Math.max(0, score);
  }

  /**
   * Validate subdomain format (RFC 1123)
   */
  validateSubdomainFormat(subdomain: string): ValidationResult {
    if (!subdomain || typeof subdomain !== "string") {
      return { valid: false, reason: "subdomain_required" };
    }

    if (subdomain.length < 3) {
      return { valid: false, reason: "subdomain_too_short" };
    }

    if (subdomain.length > 63) {
      return { valid: false, reason: "subdomain_too_long" };
    }

    // RFC 1123: lowercase letters, numbers, hyphens; no start/end with hyphen
    const subdomainRegex = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
    if (!subdomainRegex.test(subdomain)) {
      return { valid: false, reason: "subdomain_invalid_format" };
    }

    // No consecutive hyphens
    if (subdomain.includes("--")) {
      return { valid: false, reason: "subdomain_invalid_format" };
    }

    return { valid: true };
  }

  /**
   * Normalize subdomain
   */
  normalizeSubdomain(subdomain: string): string {
    if (!subdomain) {return "";}
    return subdomain.toString().toLowerCase().trim();
  }

  /**
   * Check if subdomain is reserved
   */
  isReserved(subdomain: string): boolean {
    return this.reservedSubdomains.has(subdomain);
  }

  /**
   * Check if subdomain is blacklisted
   */
  isBlacklisted(subdomain: string): boolean {
    return this.blacklistedWords.has(subdomain);
  }

  /**
   * Get from cache
   */
  getFromCache(subdomain: string): AvailabilityResult | null {
    const entry = this.cache.get(subdomain);
    if (!entry) {return null;}

    if (Date.now() - entry.timestamp > this.cacheTTL) {
      this.cache.delete(subdomain);
      return null;
    }

    return entry.data;
  }

  /**
   * Set cache with LRU eviction
   */
  setCache(subdomain: string, data: AvailabilityResult): void {
    if (this.cache.size >= this.cacheMaxSize) {
      const firstKey = this.cache.keys().next().value;
      if (firstKey) {this.cache.delete(firstKey);}
    }

    this.cache.set(subdomain, {
      data,
      timestamp: Date.now(),
    });
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): Record<string, unknown> {
    const totalRequests = this.cacheHits + this.cacheMisses;
    return {
      size: this.cache.size,
      maxSize: this.cacheMaxSize,
      hits: this.cacheHits,
      misses: this.cacheMisses,
      hitRate:
        totalRequests > 0 ? (this.cacheHits / totalRequests).toFixed(4) : 0,
    };
  }
}

// Singleton instance
let instance: SubdomainService | null = null;

function getSubdomainService(): SubdomainService {
  if (!instance) {
    instance = new SubdomainService();
  }
  return instance;
}

export {
  getSubdomainService,
  SubdomainService,
};
