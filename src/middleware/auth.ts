/**
 * Authentication Middleware
 *
 * Verifies JWT tokens and attaches user information to request.
 * Handles both required and optional authentication.
 */

import type { Request, Response, NextFunction } from "express";

import { verifyToken, extractTokenFromHeader } from "../utils/jwt.util";
import { getPrismaClient } from "../lib";
import { getLogger } from "../lib/logger";

const logger = getLogger("auth-middleware");

interface UserPayload {
  id: string;
  user_id: string;
  userId: string;
  email: string;
  subdomain: string | null;
}

interface DecodedToken {
  user_id?: string;
  email?: string;
  type: "access" | "refresh";
}

interface AuthRequest extends Request {
  user?: UserPayload | null;
  decoded?: DecodedToken;
}

/**
 * Authenticate user (required)
 * Blocks request if no valid token
 */
async function authenticate(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // Extract token from Authorization header
    const token = extractTokenFromHeader(req.headers.authorization);

    if (!token) {
      res.status(401).json({
        success: false,
        error: "Authentication required",
        message: "No token provided",
      });
      return;
    }

    // Verify token
    const { valid, expired, decoded, error } = verifyToken(token);

    if (!valid) {
      res.status(401).json({
        success: false,
        error: "Invalid token",
        message: expired ? "Token expired" : error,
        expired,
      });
      return;
    }

    // Check if access token (not refresh token)
    if (!decoded || decoded.type !== "access") {
      res.status(401).json({
        success: false,
        error: "Invalid token type",
        message: "Please use access token",
      });
      return;
    }

    // Verify user still exists and is active
    const prisma = getPrismaClient();

    // Support tokens with either user_id or email (backward compatibility)
    let user: { id: string; email: string; subdomain: string | null; isActive: boolean } | null = null;
    if (decoded.user_id) {
      user = await prisma.users.findUnique({
        where: { id: decoded.user_id },
        select: {
          id: true,
          email: true,
          subdomain: true,
          isActive: true,
        },
      });
    } else if (decoded.email) {
      // Fallback for legacy tokens without user_id
      user = await prisma.users.findUnique({
        where: { email: decoded.email },
        select: {
          id: true,
          email: true,
          subdomain: true,
          isActive: true,
        },
      });
    }

    if (!user) {
      res.status(401).json({
        success: false,
        error: "User not found",
        message: "User account no longer exists",
      });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({
        success: false,
        error: "Account disabled",
        message: "Your account has been deactivated",
      });
      return;
    }

    // Attach user info to request
    req.user = {
      id: user.id,
      user_id: user.id,
      userId: user.id, // Backward compatibility with old routes
      email: user.email,
      subdomain: user.subdomain,
    };

    next();
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : String(error);
    logger.error("[Auth Middleware] Error:", errMsg);
    res.status(500).json({
      success: false,
      error: "Authentication failed",
      message: "Internal server error",
    });
  }
}

/**
 * Optional authentication
 * Attaches user if token provided, but doesn't block if missing
 */
async function optionalAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractTokenFromHeader(req.headers.authorization);

    if (!token) {
      // No token, continue without user
      req.user = null;
      return next();
    }

    const { valid, decoded } = verifyToken(token);

    if (valid && decoded && decoded.type === "access") {
      // Valid token, attach user
      const prisma = getPrismaClient();

      // Support tokens with either user_id or email (backward compatibility)
      let user: { id: string; email: string; subdomain: string | null; isActive: boolean } | null = null;
      if (decoded.user_id) {
        user = await prisma.users.findUnique({
          where: { id: decoded.user_id },
          select: {
            id: true,
            email: true,
            subdomain: true,
            isActive: true,
          },
        });
      } else if (decoded.email) {
        user = await prisma.users.findUnique({
          where: { email: decoded.email },
          select: {
            id: true,
            email: true,
            subdomain: true,
            isActive: true,
          },
        });
      }

      if (user && user.isActive) {
        req.user = {
          id: user.id,
          user_id: user.id,
          userId: user.id, // Backward compatibility
          email: user.email,
          subdomain: user.subdomain,
        };
      }
    }

    next();
  } catch (_error: unknown) {
    // Silent fail for optional auth
    req.user = null;
    next();
  }
}

/**
 * Verify refresh token (for token refresh endpoint)
 */
function verifyRefreshToken(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void {
  try {
    const token = extractTokenFromHeader(req.headers.authorization);

    if (!token) {
      res.status(401).json({
        success: false,
        error: "Token required",
        message: "No refresh token provided",
      });
      return;
    }

    const { valid, expired, decoded, error } = verifyToken(token);

    if (!valid) {
      res.status(401).json({
        success: false,
        error: "Invalid refresh token",
        message: expired ? "Refresh token expired" : error,
      });
      return;
    }

    if (!decoded || decoded.type !== "refresh") {
      res.status(401).json({
        success: false,
        error: "Invalid token type",
        message: "Please use refresh token",
      });
      return;
    }

    req.decoded = decoded as DecodedToken;
    next();
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : String(error);
    logger.error("[Refresh Token Middleware] Error:", errMsg);
    res.status(500).json({
      success: false,
      error: "Token verification failed",
      message: "Internal server error",
    });
  }
}

module.exports = { authenticate, optionalAuth, verifyRefreshToken };
