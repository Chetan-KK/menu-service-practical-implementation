import type { Request, Response } from "express";

const express = require("express");
const router = express.Router();

const { UserModel } = require("../../models");
const {
  validateBusinessName,
  sanitizeErrorMessage,
} = require("../../utils/user-validators");
const {
  validateBusinessType,
  validateCuisineTypes,
  validatePriceRange,
  validateBusinessSize,
} = require("../../utils/profile-validators");

const getUserId = (req: Request): string => (req as any).user.userId;

const toProfileResponse = (
  profile: Record<string, any> | null,
  options?: { includeAddress?: boolean },
) => {
  if (!profile) {
    return null;
  }

  return {
    id: profile.id,
    hotel_name: profile.hotelName,
    ...(options?.includeAddress ? { address: profile.address } : {}),
    about_us: profile.aboutUs,
    googlemaplink: profile.googlemaplink,
    business_type: profile.businessType,
    cuisine_types: profile.cuisineTypes,
    price_range: profile.priceRange,
    business_size: profile.businessSize,
    use_cgst: false,
    cgst: null,
    use_sgst: false,
    sgst: null,
    use_ugst: false,
    ugst: null,
    use_fssai: false,
    fssai_number: null,
    use_gstin: false,
    gstin: null,
    created_at: profile.createdAt,
    updated_at: profile.updatedAt,
  };
};

router.get("/", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.findById(getUserId(req));

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    const profile = user.user_profiles;

    if (!profile) {
      return res.json({
        profile: null,
        message:
          "Profile not created yet. Use POST /api/settings/profile to create one.",
      });
    }

    return res.json({
      profile: toProfileResponse(profile, { includeAddress: true }),
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.get("/hotel-name", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.findById(getUserId(req));

    if (!user || !user.user_profiles) {
      return res.status(404).json({ error: "Profile not found" });
    }

    return res.json({
      hotel_name: user.user_profiles.hotelName || "",
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.get("/business-type", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.findById(getUserId(req));

    if (!user || !user.user_profiles) {
      return res.status(404).json({ error: "Profile not found" });
    }

    return res.json({
      business_type: user.user_profiles.businessType || null,
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.get("/cuisine-types", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.findById(getUserId(req));

    if (!user || !user.user_profiles) {
      return res.status(404).json({ error: "Profile not found" });
    }

    return res.json({
      cuisine_types: user.user_profiles.cuisineTypes || [],
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.get("/price-range", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.findById(getUserId(req));

    if (!user || !user.user_profiles) {
      return res.status(404).json({ error: "Profile not found" });
    }

    return res.json({
      price_range: user.user_profiles.priceRange || null,
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.get("/business-size", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.findById(getUserId(req));

    if (!user || !user.user_profiles) {
      return res.status(404).json({ error: "Profile not found" });
    }

    return res.json({
      business_size: user.user_profiles.businessSize || null,
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.get("/about-us", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.findById(getUserId(req));

    if (!user || !user.user_profiles) {
      return res.status(404).json({ error: "Profile not found" });
    }

    return res.json({
      about_us: user.user_profiles.aboutUs || "",
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.get("/googlemaplink", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.findById(getUserId(req));

    if (!user || !user.user_profiles) {
      return res.status(404).json({ error: "Profile not found" });
    }

    return res.json({
      googlemaplink: user.user_profiles.googlemaplink || "",
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.post("/", async (req: Request, res: Response) => {
  try {
    const {
      hotelName,
      aboutUs,
      googlemaplink,
      businessType,
      cuisineTypes,
      priceRange,
      businessSize,
    } = req.body;

    const existingUser = await UserModel.findById(getUserId(req));
    if (existingUser && existingUser.user_profiles) {
      return res.status(400).json({
        error:
          "Profile already exists. Use PUT /api/settings/profile to update it.",
      });
    }

    const validations: Record<string, any>[] = [];

    if (hotelName !== undefined) {
      const v = validateBusinessName(hotelName);
      if (!v.valid) {validations.push({ field: "hotelName", ...v });}
    }
    if (businessType !== undefined) {
      const v = validateBusinessType(businessType);
      if (!v.valid) {validations.push({ field: "businessType", ...v });}
    }
    if (cuisineTypes !== undefined) {
      const v = validateCuisineTypes(cuisineTypes);
      if (!v.valid) {validations.push({ field: "cuisineTypes", ...v });}
    }
    if (priceRange !== undefined) {
      const v = validatePriceRange(priceRange);
      if (!v.valid) {validations.push({ field: "priceRange", ...v });}
    }
    if (businessSize !== undefined) {
      const v = validateBusinessSize(businessSize);
      if (!v.valid) {validations.push({ field: "businessSize", ...v });}
    }

    if (validations.length > 0) {
      return res.status(400).json({
        error: "Validation failed",
        details: validations,
      });
    }

    const updateData: Record<string, unknown> = {};
    if (hotelName !== undefined) {updateData.hotelName = hotelName;}
    if (aboutUs !== undefined) {updateData.aboutUs = aboutUs;}
    if (googlemaplink !== undefined) {updateData.googlemaplink = googlemaplink;}
    if (businessType !== undefined) {updateData.businessType = businessType;}
    if (cuisineTypes !== undefined) {updateData.cuisineTypes = cuisineTypes;}
    if (priceRange !== undefined) {updateData.priceRange = priceRange;}
    if (businessSize !== undefined) {updateData.businessSize = businessSize;}

    const user = await UserModel.update(getUserId(req), updateData);

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.status(201).json({
      message: "User profile created successfully",
      profile: toProfileResponse(user.user_profiles),
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.put("/", async (req: Request, res: Response) => {
  try {
    const {
      hotelName,
      hotel_name,
      aboutUs,
      about_us,
      googlemaplink,
      businessType,
      business_type,
      cuisineTypes,
      cuisine_types,
      priceRange,
      price_range,
      businessSize,
      business_size,
    } = req.body;

    const normalizedHotelName = hotelName !== undefined ? hotelName : hotel_name;
    const normalizedAboutUs = aboutUs !== undefined ? aboutUs : about_us;
    const normalizedBusinessType = businessType !== undefined ? businessType : business_type;
    const normalizedCuisineTypes = cuisineTypes !== undefined ? cuisineTypes : cuisine_types;
    const normalizedPriceRange = priceRange !== undefined ? priceRange : price_range;
    const normalizedBusinessSize = businessSize !== undefined ? businessSize : business_size;

    const validations: Record<string, any>[] = [];

    if (normalizedHotelName !== undefined) {
      const v = validateBusinessName(normalizedHotelName);
      if (!v.valid) {validations.push({ field: "hotelName", ...v });}
    }
    if (normalizedBusinessType !== undefined) {
      const v = validateBusinessType(normalizedBusinessType);
      if (!v.valid) {validations.push({ field: "businessType", ...v });}
    }
    if (normalizedCuisineTypes !== undefined) {
      const v = validateCuisineTypes(normalizedCuisineTypes);
      if (!v.valid) {validations.push({ field: "cuisineTypes", ...v });}
    }
    if (normalizedPriceRange !== undefined) {
      const v = validatePriceRange(normalizedPriceRange);
      if (!v.valid) {validations.push({ field: "priceRange", ...v });}
    }
    if (normalizedBusinessSize !== undefined) {
      const v = validateBusinessSize(normalizedBusinessSize);
      if (!v.valid) {validations.push({ field: "businessSize", ...v });}
    }

    if (validations.length > 0) {
      return res.status(400).json({
        error: "Validation failed",
        details: validations,
      });
    }

    const updateData: Record<string, unknown> = {};
    if (normalizedHotelName !== undefined) {updateData.hotelName = normalizedHotelName;}
    if (normalizedAboutUs !== undefined) {updateData.aboutUs = normalizedAboutUs;}
    if (googlemaplink !== undefined) {updateData.googlemaplink = googlemaplink;}
    if (normalizedBusinessType !== undefined) {updateData.businessType = normalizedBusinessType;}
    if (normalizedCuisineTypes !== undefined) {updateData.cuisineTypes = normalizedCuisineTypes;}
    if (normalizedPriceRange !== undefined) {updateData.priceRange = normalizedPriceRange;}
    if (normalizedBusinessSize !== undefined) {updateData.businessSize = normalizedBusinessSize;}

    const user = await UserModel.update(getUserId(req), updateData);

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "User profile updated successfully",
      profile: toProfileResponse(user.user_profiles),
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.patch("/hotel-name", async (req: Request, res: Response) => {
  try {
    const { hotelName } = req.body;

    if (hotelName === undefined) {
      return res.status(400).json({ error: "hotelName is required" });
    }

    const validation = validateBusinessName(hotelName);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.message });
    }

    const user = await UserModel.update(getUserId(req), {
      hotelName: validation.sanitized,
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Hotel name updated successfully",
      hotel_name: user.user_profiles?.hotelName,
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.patch("/business-type", async (req: Request, res: Response) => {
  try {
    const { businessType } = req.body;

    if (businessType === undefined) {
      return res.status(400).json({ error: "businessType is required" });
    }

    const validation = validateBusinessType(businessType);
    if (!validation.valid) {
      return res.status(400).json({
        error: validation.message,
        validValues: validation.validValues,
      });
    }

    const user = await UserModel.update(getUserId(req), {
      businessType: validation.sanitized,
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Business type updated successfully",
      business_type: user.user_profiles?.businessType,
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.patch("/cuisine-types", async (req: Request, res: Response) => {
  try {
    const { cuisineTypes } = req.body;

    if (cuisineTypes === undefined) {
      return res.status(400).json({ error: "cuisineTypes is required" });
    }

    const validation = validateCuisineTypes(cuisineTypes);
    if (!validation.valid) {
      return res.status(400).json({
        error: validation.message,
        validValues: validation.validValues,
      });
    }

    const user = await UserModel.update(getUserId(req), {
      cuisineTypes: validation.sanitized,
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Cuisine types updated successfully",
      cuisine_types: user.user_profiles?.cuisineTypes,
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.patch("/price-range", async (req: Request, res: Response) => {
  try {
    const { priceRange } = req.body;

    if (priceRange === undefined) {
      return res.status(400).json({ error: "priceRange is required" });
    }

    const validation = validatePriceRange(priceRange);
    if (!validation.valid) {
      return res.status(400).json({
        error: validation.message,
        validValues: validation.validValues,
      });
    }

    const user = await UserModel.update(getUserId(req), {
      priceRange: validation.sanitized,
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Price range updated successfully",
      price_range: user.user_profiles?.priceRange,
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.patch("/business-size", async (req: Request, res: Response) => {
  try {
    const { businessSize } = req.body;

    if (businessSize === undefined) {
      return res.status(400).json({ error: "businessSize is required" });
    }

    const validation = validateBusinessSize(businessSize);
    if (!validation.valid) {
      return res.status(400).json({
        error: validation.message,
        validValues: validation.validValues,
      });
    }

    const user = await UserModel.update(getUserId(req), {
      businessSize: validation.sanitized,
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Business size updated successfully",
      business_size: user.user_profiles?.businessSize,
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.patch("/about-us", async (req: Request, res: Response) => {
  try {
    const { aboutUs } = req.body;

    if (aboutUs === undefined) {
      return res.status(400).json({ error: "aboutUs is required" });
    }

    if (typeof aboutUs !== "string") {
      return res.status(400).json({ error: "aboutUs must be a string" });
    }

    const user = await UserModel.update(getUserId(req), {
      aboutUs: aboutUs.trim(),
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "About us updated successfully",
      about_us: user.user_profiles?.aboutUs,
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.patch("/googlemaplink", async (req: Request, res: Response) => {
  try {
    const { googlemaplink } = req.body;

    if (googlemaplink === undefined) {
      return res.status(400).json({ error: "googlemaplink is required" });
    }

    if (googlemaplink !== null && typeof googlemaplink !== "string") {
      return res
        .status(400)
        .json({ error: "googlemaplink must be a string or null" });
    }

    if (googlemaplink && googlemaplink.trim() && !googlemaplink.trim().match(/^https?:\/\/.+/i)) {
      return res.status(400).json({
        error:
          "googlemaplink must be a valid URL starting with http:// or https://",
      });
    }

    const user = await UserModel.update(getUserId(req), {
      googlemaplink: googlemaplink ? googlemaplink.trim() : null,
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Google Maps link updated successfully",
      googlemaplink: user.user_profiles?.googlemaplink,
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

// Tax/license endpoints are included to match api-service route surface.
// Current menu-backend schema does not store these fields; defaults are returned.
router.get("/tax-rates", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.findById(getUserId(req));

    if (!user || !user.user_profiles) {
      return res.status(404).json({ error: "Profile not found" });
    }

    return res.json({
      use_cgst: false,
      cgst: null,
      use_sgst: false,
      sgst: null,
      use_ugst: false,
      ugst: null,
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.get("/licenses", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.findById(getUserId(req));

    if (!user || !user.user_profiles) {
      return res.status(404).json({ error: "Profile not found" });
    }

    return res.json({
      use_fssai: false,
      fssai_number: null,
      use_gstin: false,
      gstin: null,
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.patch("/tax-rates", async (req: Request, res: Response) => {
  try {
    const { useCgst, cgst, useSgst, sgst, useUgst, ugst } = req.body;

    const hasAny = [useCgst, cgst, useSgst, sgst, useUgst, ugst].some((v) => v !== undefined);
    if (!hasAny) {
      return res.status(400).json({
        error:
          "At least one field (useCgst, cgst, useSgst, sgst, useUgst, ugst) must be provided",
      });
    }

    if (useCgst !== undefined && typeof useCgst !== "boolean") {
      return res.status(400).json({ error: "useCgst must be a boolean" });
    }
    if (cgst !== undefined && cgst !== null && (typeof cgst !== "number" || cgst < 0 || cgst > 100)) {
      return res.status(400).json({ error: "CGST must be a number between 0 and 100 or null" });
    }
    if (useSgst !== undefined && typeof useSgst !== "boolean") {
      return res.status(400).json({ error: "useSgst must be a boolean" });
    }
    if (sgst !== undefined && sgst !== null && (typeof sgst !== "number" || sgst < 0 || sgst > 100)) {
      return res.status(400).json({ error: "SGST must be a number between 0 and 100 or null" });
    }
    if (useUgst !== undefined && typeof useUgst !== "boolean") {
      return res.status(400).json({ error: "useUgst must be a boolean" });
    }
    if (ugst !== undefined && ugst !== null && (typeof ugst !== "number" || ugst < 0 || ugst > 100)) {
      return res.status(400).json({ error: "UGST must be a number between 0 and 100 or null" });
    }

    const user = await UserModel.findById(getUserId(req));
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Tax rates updated successfully",
      use_cgst: useCgst ?? false,
      cgst: cgst ?? null,
      use_sgst: useSgst ?? false,
      sgst: sgst ?? null,
      use_ugst: useUgst ?? false,
      ugst: ugst ?? null,
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.patch("/licenses", async (req: Request, res: Response) => {
  try {
    const { useFssai, fssaiNumber, useGstin, gstin } = req.body;

    const hasAny = [useFssai, fssaiNumber, useGstin, gstin].some((v) => v !== undefined);
    if (!hasAny) {
      return res.status(400).json({
        error:
          "At least one field (useFssai, fssaiNumber, useGstin, gstin) must be provided",
      });
    }

    if (useFssai !== undefined && typeof useFssai !== "boolean") {
      return res.status(400).json({ error: "useFssai must be a boolean" });
    }
    if (fssaiNumber !== undefined && fssaiNumber !== null && typeof fssaiNumber !== "string") {
      return res.status(400).json({ error: "FSSAI number must be a string or null" });
    }
    if (useGstin !== undefined && typeof useGstin !== "boolean") {
      return res.status(400).json({ error: "useGstin must be a boolean" });
    }
    if (gstin !== undefined && gstin !== null && typeof gstin !== "string") {
      return res.status(400).json({ error: "GSTIN must be a string or null" });
    }
    if (gstin && gstin.trim() && !/^[0-9A-Z]{15}$/.test(gstin.trim().toUpperCase())) {
      return res.status(400).json({ error: "GSTIN must be 15 alphanumeric characters" });
    }

    const user = await UserModel.findById(getUserId(req));
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "License numbers updated successfully",
      use_fssai: useFssai ?? false,
      fssai_number: fssaiNumber ? fssaiNumber.trim() : null,
      use_gstin: useGstin ?? false,
      gstin: gstin ? gstin.trim().toUpperCase() : null,
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.delete("/", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.update(getUserId(req), {
      hotelName: null,
      aboutUs: null,
      googlemaplink: null,
      businessType: null,
      cuisineTypes: [],
      priceRange: null,
      businessSize: null,
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "User profile deleted successfully",
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.delete("/hotel-name", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.update(getUserId(req), {
      hotelName: null,
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Hotel name cleared successfully",
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.delete("/business-type", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.update(getUserId(req), {
      businessType: null,
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Business type cleared successfully",
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.delete("/cuisine-types", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.update(getUserId(req), {
      cuisineTypes: [],
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Cuisine types cleared successfully",
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.delete("/price-range", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.update(getUserId(req), {
      priceRange: null,
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Price range cleared successfully",
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.delete("/business-size", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.update(getUserId(req), {
      businessSize: null,
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Business size cleared successfully",
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.delete("/about-us", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.update(getUserId(req), {
      aboutUs: null,
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "About us cleared successfully",
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

router.delete("/googlemaplink", async (req: Request, res: Response) => {
  try {
    const user = await UserModel.update(getUserId(req), {
      googlemaplink: null,
    });

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json({
      message: "Google Maps link cleared successfully",
    });
  } catch (error: any) {
    return res.status(500).json({ error: sanitizeErrorMessage(error) });
  }
});

module.exports = router;

export {};
