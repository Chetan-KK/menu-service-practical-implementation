import type { NextFunction, Request, Response } from "express";

type ResourceKind = "categories" | "fooditems";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getTargetBasePath(resourceKind: ResourceKind): string {
  if (resourceKind === "categories") {
    return "/v1/catalog/categories";
  }

  return "/v1/catalog/fooditems";
}

function enforceCatalogOwnership(resourceKind: ResourceKind) {
  return (req: Request, res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();

    if (!MUTATING_METHODS.has(method)) {
      return next();
    }

    const targetBasePath = getTargetBasePath(resourceKind);

    return res.status(409).json({
      success: false,
      error: "Catalog ownership enforced: write operations for this resource are handled by catalog service",
      code: "CATALOG_OWNERSHIP_ENFORCED",
      source: {
        service: "restronearme-menu-backend-service",
        method,
        path: req.originalUrl,
      },
      target: {
        service: "restronearme-catalog-service",
        path: `${targetBasePath}${req.path}`,
      },
      hint: "Use catalog endpoints for create/update/delete operations.",
    });
  };
}

module.exports = {
  enforceCatalogOwnership,
};
