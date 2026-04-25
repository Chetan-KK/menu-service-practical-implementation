import type { Request, Response } from "express";

const express = require("express");
const { authenticate } = require("../middleware/auth");
const {
  FoodItemModel,
  FoodItemCategoryModel,
  UserModel,
  TimeSlotModel,
} = require("../models");
const { MenuService, TimeSlotService } = require("../services");
const {
  validateSubdomain,
  sanitizeErrorMessage,
} = require("../utils/category-utils");
const { isValidPrismaId } = require("../utils/prisma-utils");
const {
  validateFoodItemName,
  validateFoodItemDescription,
  validatePriceStructure,
  validateAndSanitizeUrl,
  validateBulkFoodItemsRequest,
} = require("../utils/food-item-validators");

const router = express.Router();

const getUserId = (req: Request): string => (req as any).user.userId;

const getCurrentTimeContext = () => {
  const now = new Date();
  const currentTime = `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}`;
  const currentDay = TimeSlotService.getDayName(now);
  return { currentTime, currentDay };
};

const formatItemForApi = (item: Record<string, any>) => {
  const category = item.category
    ? {
        ...(item.category._id ? { _id: item.category._id } : {}),
        ...(item.category.id ? { id: item.category.id } : {}),
        cat_id: item.category.cat_id ?? item.category.catId ?? null,
        category: item.category.category,
        priority: item.category.priority,
      }
    : null;

  const rawPrice = item.price ?? {};
  const fullPrice = rawPrice.fullPrice ?? rawPrice.full ?? rawPrice.full_price;
  const halfPrice = rawPrice.halfPrice ?? rawPrice.half ?? rawPrice.half_price;

  const normalizedPrice: Record<string, number> = {};
  if (fullPrice !== undefined && fullPrice !== null) {
    normalizedPrice.fullPrice = fullPrice;
  }
  if (halfPrice !== undefined && halfPrice !== null) {
    normalizedPrice.halfPrice = halfPrice;
  }

  return {
    id: item.id,
    name: item.name,
    description: item.description,
    price: normalizedPrice,
    type: item.type,
    category,
    thumbnailUrl: item.thumbnailUrl ?? item.thumbnail_url ?? null,
    priority: item.priority,
    isVisible: item.isVisible,
    createdAt: item.createdAt,
    populate_message: item.populate_message ?? item.populateMessage ?? null,
  };
};

const formatGroupedMenuForApiService = (groups: Record<string, any>[]) => {
  return (groups || []).map((group) => ({
    id: group.id ?? null,
    cat_id: group.cat_id ?? group.catId,
    category: group.category,
    priority: group.priority,
    ...(Object.prototype.hasOwnProperty.call(group, "inTime")
      ? { inTime: group.inTime }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(group, "populate_message") ||
    Object.prototype.hasOwnProperty.call(group, "populateMessage")
      ? {
          populate_message:
            group.populate_message ?? group.populateMessage ?? null,
        }
      : {}),
    ...(Object.prototype.hasOwnProperty.call(group, "time_slot") ||
    Object.prototype.hasOwnProperty.call(group, "timeSlot")
      ? { time_slot: group.time_slot ?? group.timeSlot ?? null }
      : {}),
    items: (group.items || []).map((item: Record<string, any>) => {
      const price = item.price || {};
      const fullPrice =
        price.full_price ??
        price.fullPrice ??
        price.full ??
        0;
      const halfPrice =
        price.half_price ??
        price.halfPrice ??
        price.half ??
        null;

      const reservedPriceKeys = new Set([
        "full",
        "half",
        "fullPrice",
        "halfPrice",
        "full_price",
        "half_price",
      ]);

      const customPriceEntries = Object.entries(price).filter(
        ([label]) => !reservedPriceKeys.has(label),
      );

      // Keep only one custom price field and output via Option 1 pattern (custom_label)
      const customLabel = customPriceEntries.length > 0 ? customPriceEntries[0][0] : null;
      const customPriceValue = customPriceEntries.length > 0 ? customPriceEntries[0][1] : null;

      return {
        id: item.id,
        name: item.name,
        description: item.description,
        price: {
          full: fullPrice,
          half: halfPrice,
          full_price: fullPrice,
          half_price: halfPrice,
          ...(customLabel ? { custom_label: customLabel, custom_price: customPriceValue } : {})
        },
        type: item.type,
        thumbnail_url: item.thumbnail_url ?? item.thumbnailUrl,
        priority: item.priority,
        inTime: item.inTime ?? true,
        populate_message: item.populate_message ?? item.populateMessage ?? null,
        time_slot: item.time_slot ?? item.timeSlot ?? null,
        in_combos: (item.in_combos ?? item.inCombos ?? []).map(
          (combo: Record<string, any>) => ({
            combo_id: combo.combo_id ?? combo.comboId,
            combo_name: combo.combo_name ?? combo.comboName,
            combo_price: combo.combo_price ?? combo.comboPrice,
            combo_inTime: combo.combo_inTime ?? combo.comboInTime,
            quantity_in_combo:
              combo.quantity_in_combo ?? combo.quantityInCombo,
          }),
        ),
        available_via_combo:
          item.available_via_combo ?? item.availableViaCombo ?? false,
      };
    }),
    item_count: group.item_count ?? group.itemCount ?? 0,
    is_auto_generated: group.is_auto_generated ?? group.isAutoGenerated ?? false,
  }));
};

// Create food item
router.post("/", authenticate, async (req: Request, res: Response) => {
  try {
    const {
      name,
      description,
      price,
      type,
      category_id,
      thumbnailUrl,
      priority,
      isVisible,
      populate_message,
    } = req.body;

    const nameValidation = validateFoodItemName(name);
    if (!nameValidation.valid) {
      return res.status(400).json({ error: nameValidation.message });
    }

    const descriptionValidation = validateFoodItemDescription(description);
    if (!descriptionValidation.valid) {
      return res.status(400).json({ error: descriptionValidation.message });
    }

    const priceValidation = validatePriceStructure(price);
    if (!priceValidation.valid) {
      return res.status(400).json({ error: priceValidation.message });
    }

    const urlValidation = validateAndSanitizeUrl(thumbnailUrl);
    if (!urlValidation.valid) {
      return res.status(400).json({ error: urlValidation.message });
    }

    if (!type || !["veg", "nonveg", "other"].includes(type)) {
      return res
        .status(400)
        .json({ error: "Type is required and must be veg, nonveg, or other" });
    }

    if (category_id) {
      const categoryDoc = await FoodItemCategoryModel.findById(category_id);
      if (!categoryDoc || categoryDoc.ownerId !== getUserId(req)) {
        return res.status(400).json({
          error: "Invalid category or category does not belong to you",
        });
      }
    }

    if (
      priority !== undefined &&
      (priority < 0 || priority > 1000 || !Number.isInteger(priority))
    ) {
      return res
        .status(400)
        .json({ error: "Priority must be an integer between 0 and 1000" });
    }

    if (isVisible !== undefined && typeof isVisible !== "boolean") {
      return res
        .status(400)
        .json({ error: "isVisible must be a boolean value" });
    }

    if (populate_message !== undefined && populate_message !== null) {
      if (typeof populate_message !== "string") {
        return res.status(400).json({ error: "populate_message must be a string or null" });
      }
      if (populate_message.trim().length > 500) {
        return res.status(400).json({ error: "populate_message must be 500 characters or fewer" });
      }
    }

    const foodItem = await FoodItemModel.create({
      ownerId: getUserId(req),
      name: nameValidation.sanitized,
      description: descriptionValidation.sanitized,
      price: priceValidation.sanitized,
      type,
      categoryId: category_id || null,
      thumbnailUrl: urlValidation.sanitized,
      priority: priority !== undefined ? priority : 500,
      isVisible: isVisible !== undefined ? isVisible : true,
      populateMessage: populate_message !== undefined
        ? (populate_message === null ? null : populate_message.trim() || null)
        : null,
    });

    res.status(201).json(formatItemForApi(foodItem));
  } catch (err: any) {
    if (err?.name === "ValidationError") {
      return res.status(400).json({
        error:
          "Validation failed: " +
          Object.values(err.errors || {})
            .map((e: any) => e.message)
            .join(", "),
      });
    }

    res.status(500).json({
      error: sanitizeErrorMessage(err),
    });
  }
});

// Bulk create food items with categories
router.post("/bulk-create", authenticate, async (req: Request, res: Response) => {
  try {
    const categoriesData = req.body;

    const validation = validateBulkFoodItemsRequest(categoriesData);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.message });
    }

    const results = await MenuService.bulkCreateFoodItems(
      getUserId(req),
      categoriesData
    );

    const statusCode = results.errors > 0 ? 207 : 201;

    res.status(statusCode).json({
      success: true,
      message: `Bulk creation completed: ${results.created} created, ${results.skipped} skipped, ${results.errors} errors`,
      summary: {
        totalCategories: results.totalCategories,
        totalItems: results.totalItems,
        created: results.created,
        skipped: results.skipped,
        errors: results.errors,
      },
      details: results.details,
    });
  } catch (err: any) {
    res.status(500).json({
      error: sanitizeErrorMessage(err),
    });
  }
});

// List food items (authenticated owner)
router.get("/", authenticate, async (req: Request, res: Response) => {
  try {
    if (!(req as any).user || !(req as any).user.userId) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const userId = getUserId(req);
    const foodItems = await FoodItemModel.findByOwnerIdWithTimeSlots(userId);

    const itemsWithTimeSlots = foodItems.map((item: any) => {
      const formattedItem: Record<string, unknown> = {
        ...item,
        category: item.category
          ? {
              ...(item.category._id ? { _id: item.category._id } : {}),
              ...(item.category.id ? { id: item.category.id } : {}),
              cat_id: item.category.cat_id ?? item.category.catId ?? null,
              category: item.category.category,
              priority: item.category.priority,
              populate_message: item.category.populate_message ?? item.category.populateMessage ?? null,
              time_slots: item.category.time_slots,
            }
          : null,
      };

      const categorySlot = item.food_item_categories?.time_slots ?? null;
      const effectiveTimeSlot = TimeSlotService.getEffectiveTimeSlot(item, categorySlot);

      if (effectiveTimeSlot) {
        const { currentTime, currentDay } = getCurrentTimeContext();
        const inTime = TimeSlotService.isInTime(effectiveTimeSlot, currentTime, currentDay);
        formattedItem.time_slot = TimeSlotService.formatTimeSlot(effectiveTimeSlot);
        formattedItem.inTime = inTime;
        formattedItem.populate_message = item.populate_message ?? item.populateMessage ?? null;
        formattedItem.resolved_populate_message = inTime
          ? null
          : TimeSlotService.getItemPopulateMessage(item, categorySlot);
      } else {
        formattedItem.time_slot = null;
        formattedItem.inTime = true;
        formattedItem.populate_message = item.populate_message ?? item.populateMessage ?? null;
        formattedItem.resolved_populate_message = null;
      }

      return formattedItem;
    });

    res.json(itemsWithTimeSlots);
  } catch (err: any) {
    if (err?.message === "Owner ID is required") {
      return res.status(401).json({ error: "Authentication required" });
    }

    res.status(500).json({
      error: sanitizeErrorMessage(err),
    });
  }
});

// Public: list food items by subdomain (no auth)
router.get("/public/:subdomain", async (req: Request, res: Response) => {
  try {
    const { subdomain } = req.params;

    const subdomainValidation = validateSubdomain(subdomain);
    if (!subdomainValidation.valid) {
      return res.status(400).json({ error: subdomainValidation.message });
    }

    const sanitizedSubdomain = subdomainValidation.sanitized;

    const user = await UserModel.findBySubdomain(sanitizedSubdomain);
    if (!user) {
      return res.status(404).json({ error: "Subdomain not found" });
    }

    const foodItems = await FoodItemModel.findVisibleByOwnerId(user.id);

    const visibleItems = foodItems.filter((item: any) => {
      if (!item.food_item_categories) {return true;}
      return item.food_item_categories.isVisible === true;
    });

    const safeItems = visibleItems.map((item: any) => {
      const currentPrice =
        item.food_item_prices && item.food_item_prices.length > 0
          ? item.food_item_prices[0].amount
          : 0;

      const categorySlot = item.food_item_categories?.time_slots ?? null;
      const effectiveTimeSlot = TimeSlotService.getEffectiveTimeSlot(item, categorySlot);
      const { currentTime, currentDay } = getCurrentTimeContext();
      const inTime = effectiveTimeSlot ? TimeSlotService.isInTime(effectiveTimeSlot, currentTime, currentDay) : true;
      const populateMessage = inTime ? null : TimeSlotService.getItemPopulateMessage(item, categorySlot);

      return {
        id: item.id,
        name: item.name,
        description: item.description,
        price: currentPrice,
        type: item.type,
        category: item.food_item_categories
          ? {
              id: item.food_item_categories.id,
              cat_id: item.food_item_categories.externalId ?? item.food_item_categories.external_id,
              category: item.food_item_categories.category,
              priority: item.food_item_categories.priority,
            }
          : null,
        thumbnailUrl: item.thumbnailUrl ?? item.thumbnail_url ?? null,
        priority: item.priority,
        inTime,
        populate_message: populateMessage,
        time_slot: effectiveTimeSlot ? TimeSlotService.formatTimeSlot(effectiveTimeSlot) : null,
      };
    });

    res.json(safeItems);
  } catch (err: any) {
    res.status(500).json({
      error: sanitizeErrorMessage(err),
    });
  }
});

// Public: get optimized grouped menu by subdomain (categories with nested food items)
router.get("/public/:subdomain/grouped", async (req: Request, res: Response) => {
  try {
    const { subdomain } = req.params;

    const subdomainValidation = validateSubdomain(subdomain);
    if (!subdomainValidation.valid) {
      return res.status(400).json({ error: subdomainValidation.message });
    }

    const sanitizedSubdomain = subdomainValidation.sanitized;
    const groupedMenu = await MenuService.getCachedGroupedMenu(sanitizedSubdomain);
    res.json(formatGroupedMenuForApiService(groupedMenu));
  } catch (err: any) {
    if (err?.message?.includes("Subdomain not found")) {
      return res.status(404).json({ error: err.message });
    }

    res.status(500).json({
      error: sanitizeErrorMessage(err),
    });
  }
});

// Public: Get food items count by category (no auth)
router.get("/public/:subdomain/stats", async (req: Request, res: Response) => {
  try {
    const { subdomain } = req.params;

    const subdomainValidation = validateSubdomain(subdomain);
    if (!subdomainValidation.valid) {
      return res.status(400).json({ error: subdomainValidation.message });
    }

    const stats = await MenuService.getMenuStats(subdomainValidation.sanitized);
      res.json({
        total_items: stats.total_items ?? stats.totalItems ?? 0,
        categories_stats: stats.categories_stats ?? stats.categoriesStats ?? [],
        generated_at: stats.generated_at ?? stats.generatedAt ?? new Date().toISOString(),
      });
  } catch (err: any) {
    if (err?.message === "Subdomain not found") {
      return res.status(404).json({ error: "Subdomain not found" });
    }

    res.status(500).json({
      error: sanitizeErrorMessage(err),
    });
  }
});

// Bulk update food item priorities (protected)
router.put("/bulk-priority", authenticate, async (req: Request, res: Response) => {
  try {
    const { items } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res
        .status(400)
        .json({ error: "Items array is required and cannot be empty" });
    }

    for (const item of items) {
      const itemId = item.id || item.itemId;

      if (!itemId || item.priority === undefined) {
        return res
          .status(400)
          .json({ error: "Each item must have id (or itemId) and priority" });
      }

      if (
        item.priority < 0 ||
        item.priority > 1000 ||
        !Number.isInteger(item.priority)
      ) {
        return res
          .status(400)
          .json({ error: "Priority must be an integer between 0 and 1000" });
      }
    }

    let modifiedCount = 0;
    for (const item of items) {
      try {
        const itemId = item.id || item.itemId;
        const updated = await FoodItemModel.updateOne(itemId, getUserId(req), {
          priority: item.priority,
        });
        if (updated) {modifiedCount++;}
      } catch {
        // continue like api-service
      }
    }

    if (modifiedCount === 0) {
      return res.status(404).json({
        error:
          "No food items were updated. Check if items exist and belong to you.",
      });
    }

    res.json({
      success: true,
      updated: modifiedCount,
      total: items.length,
      message: `Successfully updated ${modifiedCount} out of ${items.length} items`,
    });
  } catch (err: any) {
    res.status(500).json({
      error: sanitizeErrorMessage(err),
    });
  }
});

// Bulk update food item visibility (protected)
router.put("/bulk-visibility", authenticate, async (req: Request, res: Response) => {
  try {
    const { items } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res
        .status(400)
        .json({ error: "Items array is required and cannot be empty" });
    }

    for (const item of items) {
      const itemId = item.id || item.itemId;

      if (!itemId || item.isVisible === undefined) {
        return res
          .status(400)
          .json({ error: "Each item must have id (or itemId) and isVisible" });
      }

      if (typeof item.isVisible !== "boolean") {
        return res
          .status(400)
          .json({ error: "isVisible must be a boolean value" });
      }
    }

    let modifiedCount = 0;
    for (const item of items) {
      try {
        const itemId = item.id || item.itemId;
        const updated = await FoodItemModel.updateOne(itemId, getUserId(req), {
          isVisible: item.isVisible,
        });
        if (updated) {modifiedCount++;}
      } catch {
        // continue like api-service
      }
    }

    if (modifiedCount === 0) {
      return res.status(404).json({
        error:
          "No food items were updated. Check if items exist and belong to you.",
      });
    }

    res.json({
      success: true,
      updated: modifiedCount,
      total: items.length,
      message: `Successfully updated visibility for ${modifiedCount} out of ${items.length} items`,
    });
  } catch (err: any) {
    res.status(500).json({
      error: sanitizeErrorMessage(err),
    });
  }
});

// Update food item (protected)
router.put("/:id", authenticate, async (req: Request, res: Response) => {
  try {
  const { id } = req.params;
  const {
    name,
    description,
    price,
    type,
    category_id,
    thumbnailUrl,
    priority,
    isVisible,
    populate_message,
  } = req.body;

  let sanitizedPrice: Record<string, number | null> | undefined;

  // Validate ID format
  if (!isValidPrismaId(id)) {
    return res.status(400).json({ error: "Invalid food item ID format" });
  }

  // Validate and sanitize name if provided
  if (name !== undefined) {
    const nameValidation = validateFoodItemName(name);
    if (!nameValidation.valid) {
      return res.status(400).json({ error: nameValidation.message });
    }
    req.body.name = nameValidation.sanitized;
  }

  // Validate and sanitize description if provided
  if (description !== undefined) {
    const descriptionValidation = validateFoodItemDescription(description);
    if (!descriptionValidation.valid) {
      return res.status(400).json({ error: descriptionValidation.message });
    }
    req.body.description = descriptionValidation.sanitized;
  }

  // Validate price structure if provided
  if (price !== undefined) {
    const priceValidation = validatePriceStructure(price);
    if (!priceValidation.valid) {
      return res.status(400).json({ error: priceValidation.message });
    }
    sanitizedPrice = priceValidation.sanitized;
  }

  // Validate and sanitize thumbnail URL if provided
  if (thumbnailUrl !== undefined) {
    const urlValidation = validateAndSanitizeUrl(thumbnailUrl);
    if (!urlValidation.valid) {
      return res.status(400).json({ error: urlValidation.message });
    }
    req.body.thumbnailUrl = urlValidation.sanitized;
  }

  // If category_id is provided, validate it (null/empty string means remove category)
  if (category_id !== undefined) {
    if (category_id === null || category_id === "") {
      // Allow removing category by setting to null
    } else {
      if (!isValidPrismaId(category_id)) {
        return res.status(400).json({ error: "Invalid category ID format" });
      }

      const categoryDoc = await FoodItemCategoryModel.findByIdAndOwner(
        category_id,
        getUserId(req),
      );

      if (!categoryDoc) {
        return res.status(400).json({
          error: "Invalid category or category does not belong to you",
        });
      }
    }
  }

  // Validate type if provided
  if (type && !["veg", "nonveg", "other"].includes(type)) {
    return res
      .status(400)
      .json({ error: "Type must be veg, nonveg, or other" });
  }

  // Validate priority if provided
  if (
    priority !== undefined &&
    (priority < 0 || priority > 1000 || !Number.isInteger(priority))
  ) {
    return res
      .status(400)
      .json({ error: "Priority must be an integer between 0 and 1000" });
  }

  // Validate isVisible if provided
  if (isVisible !== undefined && typeof isVisible !== "boolean") {
    return res
      .status(400)
      .json({ error: "isVisible must be a boolean value" });
  }

  // Build update fields
  const updateFields: Record<string, any> = {};
  if (name !== undefined) {updateFields.name = name.trim();}
  if (description !== undefined)
    {updateFields.description = description.trim();}
  if (sanitizedPrice !== undefined) {
    updateFields.price = sanitizedPrice;
  }
  if (type !== undefined) {updateFields.type = type;}
  if (category_id !== undefined)
    {updateFields.categoryId = category_id === "" ? null : category_id;}
  if (thumbnailUrl !== undefined) {updateFields.thumbnailUrl = thumbnailUrl;}
  if (priority !== undefined) {updateFields.priority = priority;}
  if (isVisible !== undefined) {updateFields.isVisible = isVisible;}
  if (populate_message !== undefined) {
    if (populate_message === null) {
      updateFields.populateMessage = null;
    } else if (typeof populate_message === "string") {
      if (populate_message.trim().length > 500) {
        return res.status(400).json({ error: "populate_message must be 500 characters or fewer" });
      }
      updateFields.populateMessage = populate_message.trim() || null;
    } else {
      return res.status(400).json({ error: "populate_message must be a string or null" });
    }
  }

  const foodItem = await FoodItemModel.updateOne(
    id,
    getUserId(req),
    updateFields,
  );

  if (!foodItem) {
    return res
      .status(404)
      .json({ error: "Food item not found or does not belong to you" });
  }

  res.json(formatItemForApi(foodItem));
  } catch (err: any) {
    if (err?.name === "ValidationError") {
      return res.status(400).json({
        error:
          "Validation failed: " +
          Object.values(err.errors || {})
            .map((e: any) => e.message)
            .join(", "),
      });
    }

    res.status(500).json({
      error: sanitizeErrorMessage(err),
    });
  }
});

// Delete food item (protected)
router.delete("/:id", authenticate, async (req: Request, res: Response) => {
  try {
  const { id } = req.params;

  const foodItem = await FoodItemModel.deleteOne(id, getUserId(req));

  if (!foodItem) {
    return res.status(404).json({
      error: "Food item not found or does not belong to you",
    });
  }

  res.json({
    success: true,
    message: "Food item deleted successfully",
    deletedItem: {
      id: foodItem.id,
      name: foodItem.name,
    },
  });
  } catch (err: any) {
    res.status(500).json({
      error: sanitizeErrorMessage(err),
    });
  }
});

// Bulk delete food items (protected)
router.post("/bulk-delete", authenticate, async (req: Request, res: Response) => {
  try {
  const { ids } = req.body;

  // Validate input structure
  if (!Array.isArray(ids) || ids.length === 0) {
    return res
      .status(400)
      .json({ error: "IDs array is required and cannot be empty" });
  }

  // Validate each ID format
  for (const id of ids) {
    if (!id || typeof id !== "string") {
      return res
        .status(400)
        .json({ error: "All IDs must be valid non-empty strings" });
    }

    if (!isValidPrismaId(id)) {
      return res.status(400).json({ error: `Invalid ID format: ${id}` });
    }
  }

  // Validate reasonable batch size
  if (ids.length > 500) {
    return res.status(400).json({
      error: "Cannot delete more than 500 items at once",
    });
  }

  // Perform bulk deletion
  const result = await FoodItemModel.bulkDelete(ids, getUserId(req));

  // Determine appropriate status code
  const statusCode = result.notFound > 0 ? 207 : 200;

  res.status(statusCode).json({
    success: true,
    message: `Bulk deletion completed: ${result.deleted} deleted, ${result.notFound} not found`,
    summary: {
      totalRequested: ids.length,
      deleted: result.deleted,
      notFound: result.notFound,
    },
    deletedItems: result.deletedItems.map((item: any) => ({
      id: item.id,
      name: item.name,
    })),
    notFoundIds: result.notFoundIds,
  });
  } catch (err: any) {
    res.status(500).json({
      error: sanitizeErrorMessage(err),
    });
  }
});

/**
 * PUT /api/fooditems/:id/time-slot
 * Assign or remove time slot from food item
 */
router.put("/:id/time-slot", authenticate, async (req: Request, res: Response) => {
  try {
  const { id } = req.params;
  const { time_slot_id } = req.body;
  const userId = getUserId(req);

  // Validate food item exists and belongs to user
  const foodItem = await FoodItemModel.findByIdAndOwner(id, userId);
  if (!foodItem) {
    return res.status(404).json({
      success: false,
      error: "Food item not found",
    });
  }

  // If time_slot_id is provided, validate it exists and belongs to user
  if (time_slot_id !== null && time_slot_id !== undefined) {
    if (typeof time_slot_id !== "string" || time_slot_id.trim() === "") {
      return res.status(400).json({
        success: false,
        error: "Invalid time_slot_id format",
      });
    }

    const timeSlot = await TimeSlotModel.findByIdAndOwner(
      time_slot_id,
      userId,
    );
    if (!timeSlot) {
      return res.status(404).json({
        success: false,
        error: "Time slot not found",
      });
    }
  }

  // Update food item
  const updatedItem = await FoodItemModel.update(id, {
    timeSlotId: time_slot_id || null,
  });

  res.json({
    success: true,
    message: time_slot_id
      ? "Time slot assigned to food item successfully"
      : "Time slot removed from food item successfully",
    food_item: {
      id: updatedItem.id,
      name: updatedItem.name,
      time_slot_id: updatedItem.timeSlotId ?? updatedItem.time_slot_id,
    },
  });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: sanitizeErrorMessage(error),
    });
  }
});

module.exports = router;
