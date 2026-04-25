import type { NextFunction, Request, Response } from "express";

type ResourceKind = "auth" | "subdomain" | "user" | "userProfiles";
type TargetResolver = string | ((req: Request) => string);

function getTargetBasePath(resourceKind: ResourceKind): string {
  if (resourceKind === "auth") {
    return "/v1/core/auth";
  }

  if (resourceKind === "user") {
    return "/v1/core/user";
  }

  if (resourceKind === "userProfiles") {
    return "/v1/core/user-profiles";
  }

  return "/v1/core/subdomain";
}

function resolveTargetPath(targetResolver: TargetResolver, req: Request): string {
  if (typeof targetResolver === "string") {
    return targetResolver;
  }

  return targetResolver(req);
}

function createOwnershipMiddleware(targetResolver: TargetResolver) {
  return (req: Request, res: Response, _next: NextFunction) => {
    const method = req.method.toUpperCase();
    const targetPath = resolveTargetPath(targetResolver, req);

    return res.status(409).json({
      success: false,
      error: "Core ownership enforced: this endpoint is handled by core service",
      code: "CORE_OWNERSHIP_ENFORCED",
      source: {
        service: "restronearme-menu-backend-service",
        method,
        path: req.originalUrl,
      },
      target: {
        service: "restronearme-core-platform-service",
        path: targetPath,
      },
      hint: "Use core endpoints for this operation.",
    });
  };
}

function enforceCoreOwnership(resourceKind: ResourceKind) {
  const targetBasePath = getTargetBasePath(resourceKind);
  return createOwnershipMiddleware((req) => `${targetBasePath}${req.path}`);
}

function enforceCoreOwnershipTarget(targetResolver: TargetResolver) {
  return createOwnershipMiddleware(targetResolver);
}

module.exports = {
  enforceCoreOwnership,
  enforceCoreOwnershipTarget,
};
