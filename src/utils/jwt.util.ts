/**
 * JWT Utility Functions
 *
 * Handles JWT token generation, verification, and refresh logic.
 */

const jwt = require("jsonwebtoken");
import config from "../config/config";

const JWT_SECRET = config.jwt.secret;
const JWT_EXPIRES_IN: string = config.jwt.expiresIn;
const JWT_REFRESH_EXPIRES_IN: string = config.jwt.refreshExpiresIn;

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not defined in environment variables");
}

interface TokenPayload {
  user_id: string;
  email: string;
  subdomain?: string;
}

interface DecodedToken {
  user_id?: string;
  userId?: string;
  email?: string;
  subdomain?: string;
  type?: string;
  exp?: number;
  [key: string]: unknown;
}

interface VerifyResult {
  valid: boolean;
  expired: boolean;
  decoded: DecodedToken | null;
  error?: string;
}

/**
 * Generate access token (short-lived)
 */
function generateAccessToken(payload: TokenPayload): string {
  const { user_id, email, subdomain } = payload;

  return jwt.sign(
    { user_id, email, subdomain, type: "access" },
    JWT_SECRET,
    {
      expiresIn: JWT_EXPIRES_IN,
      issuer: "restronearme",
      audience: "restronearme-api",
    }
  );
}

/**
 * Generate refresh token (long-lived)
 */
function generateRefreshToken(payload: Pick<TokenPayload, "user_id" | "email">): string {
  const { user_id, email } = payload;

  return jwt.sign(
    { user_id, email, type: "refresh" },
    JWT_SECRET,
    {
      expiresIn: JWT_REFRESH_EXPIRES_IN,
      issuer: "restronearme",
      audience: "restronearme-api",
    }
  );
}

interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  tokenType: string;
}

/**
 * Generate both access and refresh tokens
 */
function generateTokenPair(payload: TokenPayload): TokenPair {
  return {
    accessToken: generateAccessToken(payload),
    refreshToken: generateRefreshToken(payload),
    expiresIn: JWT_EXPIRES_IN,
    tokenType: "Bearer",
  };
}

/**
 * Verify token and return payload
 * Supports both old (menus-frontend) and new (restronearme-api) token formats
 */
function verifyToken(token: string): VerifyResult {
  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      issuer: "restronearme",
      audience: "restronearme-api",
    }) as DecodedToken;

    return { valid: true, expired: false, decoded };
  } catch (error: unknown) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET, {
        issuer: "menus-backend",
        audience: "menus-frontend",
      }) as DecodedToken;

      if (decoded.userId && !decoded.user_id) {
        decoded.user_id = decoded.userId;
      }

      if (!decoded.type) {
        decoded.type = "access";
      }

      return { valid: true, expired: false, decoded };
    } catch (legacyError: unknown) {
      const err = error as Error;
      const legacyErr = legacyError as Error;
      return {
        valid: false,
        expired:
          err.message.includes("expired") ||
          legacyErr.message.includes("expired"),
        decoded: null,
        error: legacyErr.message,
      };
    }
  }
}

/**
 * Decode token without verification (for expired tokens)
 */
function decodeToken(token: string): DecodedToken | null {
  try {
    return jwt.decode(token) as DecodedToken | null;
  } catch {
    return null;
  }
}

/**
 * Extract token from Authorization header
 */
function extractTokenFromHeader(authHeader: string | undefined): string | null {
  if (!authHeader) {
    return null;
  }

  const parts = authHeader.split(" ");

  if (parts.length !== 2 || parts[0] !== "Bearer") {
    return null;
  }

  return parts[1];
}

/**
 * Get token expiry time
 */
function getTokenExpiry(token: string): Date | null {
  try {
    const decoded = jwt.decode(token) as DecodedToken | null;
    if (decoded && decoded.exp) {
      return new Date(decoded.exp * 1000);
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Check if token is about to expire (within 5 minutes)
 */
function isTokenExpiringSoon(token: string): boolean {
  const expiry = getTokenExpiry(token);
  if (!expiry) {return false;}

  const now = new Date();
  const fiveMinutes = 5 * 60 * 1000;

  return expiry.getTime() - now.getTime() < fiveMinutes;
}

/**
 * Generate a single JWT token (access-style) from { userId, email, subdomain }.
 * Used by AuthService for login/register flows.
 * Accepts optional extra claims (e.g. purpose, exp) for specialized tokens.
 */
function generateJwtToken(payload: { userId: string; email?: string; subdomain?: string; [key: string]: unknown }): string {
  const { userId, email, subdomain, ...extraClaims } = payload;
  const tokenPayload: Record<string, unknown> = {
    user_id: userId,
    email,
    subdomain,
    type: "access",
    ...extraClaims,
  };
  return jwt.sign(tokenPayload, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
    issuer: "restronearme",
    audience: "restronearme-api",
  });
}

export {
  generateAccessToken,
  generateRefreshToken,
  generateTokenPair,
  generateJwtToken,
  verifyToken,
  decodeToken,
  extractTokenFromHeader,
  getTokenExpiry,
  isTokenExpiringSoon,
};
