/**
 * User Profiles Routes (thin controller)
 *
 * Validates input, delegates to UserProfileService.
 * Individual field endpoints are generated from a config map to eliminate repetition.
 */

import type { Request, Response } from "express";

const express = require("express");
const router = express.Router();

const { getUserProfileService } = require("../services/user-profile.service");
const { authenticate } = require("../middleware/auth");
const { asyncHandler } = require("../utils/async-handler");
const { ValidationError } = require("../lib/errors");

const {
  validateBusinessName,
} = require("../utils/user-validators");

const {
  validateBusinessType,
  validateCuisineTypes,
  validatePriceRange,
  validateBusinessSize,
  validateAboutUs,
  validateGoogleMapLink,
} = require("../utils/profile-validators");

// ============================================================================
// Field config interface
// ============================================================================

interface FieldConfig {
  path: string;
  dbField: string;
  bodyKey: string;
  validator: (value: any) => { valid: boolean; message?: string; sanitized?: any };
  defaultVal: any;
  trim?: boolean;
  useSanitized?: boolean;
}

// ============================================================================
// FULL PROFILE CRUD
// ============================================================================

/**
 * GET /api/user-profiles — Get full merged profile
 */
router.get("/", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const result = await getUserProfileService().getFullProfile((req as any).user.userId);
  res.json({ profile: result.profile });
}));

/**
 * POST /api/user-profiles — Create profile (initial setup)
 */
router.post("/", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const {
    hotel_name, address, about_us, googlemaplink,
    business_type, cuisine_types, price_range, business_size,
  } = req.body;

  // ── Validate ──
  if (hotel_name) {
    const v = validateBusinessName(hotel_name);
    if (!v.valid) {throw new ValidationError(v.message);}
  }
  if (business_type) {
    const v = validateBusinessType(business_type);
    if (!v.valid) {throw new ValidationError(v.message);}
  }
  if (cuisine_types) {
    const v = validateCuisineTypes(cuisine_types);
    if (!v.valid) {throw new ValidationError(v.message);}
  }
  if (price_range) {
    const v = validatePriceRange(price_range);
    if (!v.valid) {throw new ValidationError(v.message);}
  }
  if (business_size) {
    const v = validateBusinessSize(business_size);
    if (!v.valid) {throw new ValidationError(v.message);}
  }

  // ── Delegate ──
  const result = await getUserProfileService().createProfile((req as any).user.userId, {
    hotelName: hotel_name?.trim() || null,
    address: address?.trim() || null,
    aboutUs: about_us?.trim() || null,
    googlemaplink: googlemaplink?.trim() || null,
    businessType: business_type || null,
    cuisineTypes: cuisine_types || [],
    priceRange: price_range || null,
    businessSize: business_size || null,
  });

  res.status(201).json({
    success: true,
    message: "Profile created successfully",
    profile: result.profile,
  });
}));

/**
 * PUT /api/user-profiles — Update profile (partial)
 */
router.put("/", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const {
    hotel_name, address, about_us, googlemaplink,
    business_type, cuisine_types, price_range, business_size,
    show_add_items, is_takeaway,
  } = req.body;

  // ── Validate ──
  if (hotel_name !== undefined) {
    const v = validateBusinessName(hotel_name);
    if (!v.valid) {throw new ValidationError(v.message);}
  }
  if (business_type !== undefined && business_type !== null) {
    const v = validateBusinessType(business_type);
    if (!v.valid) {throw new ValidationError(v.message);}
  }
  if (cuisine_types !== undefined) {
    const v = validateCuisineTypes(cuisine_types);
    if (!v.valid) {throw new ValidationError(v.message);}
  }
  if (price_range !== undefined && price_range !== null) {
    const v = validatePriceRange(price_range);
    if (!v.valid) {throw new ValidationError(v.message);}
  }
  if (business_size !== undefined && business_size !== null) {
    const v = validateBusinessSize(business_size);
    if (!v.valid) {throw new ValidationError(v.message);}
  }
  if (about_us !== undefined) {
    const v = validateAboutUs(about_us);
    if (!v.valid) {throw new ValidationError(v.message);}
  }
  if (googlemaplink !== undefined) {
    const v = validateGoogleMapLink(googlemaplink);
    if (!v.valid) {throw new ValidationError(v.message);}
  }

  // ── Build update data ──
  const updateData: Record<string, any> = {};
  if (hotel_name !== undefined) {updateData.hotelName = hotel_name?.trim() || null;}
  if (address !== undefined) {updateData.address = address?.trim() || null;}
  if (about_us !== undefined) {updateData.aboutUs = about_us?.trim() || null;}
  if (googlemaplink !== undefined) {updateData.googlemaplink = googlemaplink?.trim() || null;}
  if (business_type !== undefined) {updateData.businessType = business_type || null;}
  if (cuisine_types !== undefined) {updateData.cuisineTypes = cuisine_types;}
  if (price_range !== undefined) {updateData.priceRange = price_range || null;}
  if (business_size !== undefined) {updateData.businessSize = business_size || null;}
  if (show_add_items !== undefined) {updateData.showAddItems = Boolean(show_add_items);}
  if (is_takeaway !== undefined) {updateData.isTakeaway = Boolean(is_takeaway);}

  const result = await getUserProfileService().updateProfile((req as any).user.userId, updateData);

  res.json({
    success: true,
    message: "Profile updated successfully",
    profile: result.profile,
  });
}));

/**
 * DELETE /api/user-profiles — Delete profile
 */
router.delete("/", authenticate, asyncHandler(async (req: Request, res: Response) => {
  await getUserProfileService().deleteProfile((req as any).user.userId);
  res.json({ success: true, message: "Profile deleted successfully" });
}));

// ============================================================================
// INDIVIDUAL FIELD ENDPOINTS (data-driven to eliminate repetition)
// ============================================================================

/**
 * Field configuration map.
 * Each entry generates GET, PATCH, DELETE endpoints automatically.
 *
 * - path:        URL segment
 * - dbField:     Prisma column name
 * - bodyKey:     req.body key name
 * - validator:   validation function (returns { valid, message, sanitized? })
 * - defaultVal:  value returned on GET when null, and used on DELETE/clear
 * - trim:        whether to .trim() string values
 * - useSanitized: if true, use validator's sanitized value instead of raw input
 */
const FIELD_CONFIG: FieldConfig[] = [
  {
    path: "hotel-name",
    dbField: "hotelName",
    bodyKey: "hotel_name",
    validator: validateBusinessName,
    defaultVal: "",
    trim: true,
    useSanitized: true,
  },
  {
    path: "business-type",
    dbField: "businessType",
    bodyKey: "business_type",
    validator: validateBusinessType,
    defaultVal: null,
  },
  {
    path: "cuisine-types",
    dbField: "cuisineTypes",
    bodyKey: "cuisine_types",
    validator: validateCuisineTypes,
    defaultVal: [],
  },
  {
    path: "price-range",
    dbField: "priceRange",
    bodyKey: "price_range",
    validator: validatePriceRange,
    defaultVal: null,
  },
  {
    path: "business-size",
    dbField: "businessSize",
    bodyKey: "business_size",
    validator: validateBusinessSize,
    defaultVal: null,
  },
  {
    path: "about-us",
    dbField: "aboutUs",
    bodyKey: "about_us",
    validator: validateAboutUs,
    defaultVal: "",
    trim: true,
  },
  {
    path: "googlemaplink",
    dbField: "googlemaplink",
    bodyKey: "googlemaplink",
    validator: validateGoogleMapLink,
    defaultVal: "",
    trim: true,
  },
];

for (const field of FIELD_CONFIG) {
  // GET — read single field
  router.get(`/${field.path}`, authenticate, asyncHandler(async (req: Request, res: Response) => {
    const value = await getUserProfileService().getField(
      (req as any).user.userId,
      field.dbField,
      field.defaultVal,
    );
    res.json({ [field.bodyKey]: value });
  }));

  // PATCH — update single field
  router.patch(`/${field.path}`, authenticate, asyncHandler(async (req: Request, res: Response) => {
    const raw = req.body[field.bodyKey];

    if (raw === undefined) {
      throw new ValidationError(`${field.bodyKey} is required`);
    }

    const validation = field.validator(raw);
    if (!validation.valid) {
      throw new ValidationError(validation.message);
    }

    // Determine the stored value
    let value = field.useSanitized ? validation.sanitized : raw;
    if (field.trim && typeof value === "string") {
      value = value.trim();
    }

    await getUserProfileService().updateField((req as any).user.userId, field.dbField, value);

    const label = field.path.replace(/-/g, " ");
    res.json({
      success: true,
      message: `${label.charAt(0).toUpperCase() + label.slice(1)} updated`,
      [field.dbField]: value,
    });
  }));

  // DELETE — clear single field
  router.delete(`/${field.path}`, authenticate, asyncHandler(async (req: Request, res: Response) => {
    await getUserProfileService().clearField(
      (req as any).user.userId,
      field.dbField,
      field.defaultVal,
    );

    const label = field.path.replace(/-/g, " ");
    res.json({
      success: true,
      message: `${label.charAt(0).toUpperCase() + label.slice(1)} cleared`,
    });
  }));
}

module.exports = router;
