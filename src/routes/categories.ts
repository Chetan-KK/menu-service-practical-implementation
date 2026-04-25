/**
 * Categories Routes
 *
 * Response format aligned with restronearme-api-service/routes/categories.js
 */

import type { Request, Response } from "express";

const express = require("express");
const router = express.Router();

const { authenticate } = require("../middleware/auth");
const {
  FoodItemCategoryModel,
  FoodItemModel,
  UserModel,
  TimeSlotModel,
} = require("../models");
const { TimeSlotService } = require("../services/time-slot.service");
const { fromApiRequest } = require("../utils/case-transform");
const {
  validateCategoryId,
  validateCategoryName,
  validateObjectId,
  validateSubdomain,
  validateBulkCategories,
  sanitizeErrorMessage,
} = require("../utils/category-utils");

const getUserId = (req: Request): string => (req as any).user.userId;

const getCurrentTimeContext = () => {
  const now = new Date();
  const currentTime = `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}`;
  const currentDay = TimeSlotService.getDayName(now);
  return { now, currentTime, currentDay };
};

/**
 * Format category for API response - maps externalId to cat_id
 */
const formatCategory = (cat: Record<string, any>) => {
  const externalId = cat.externalId ?? cat.external_id ?? null;
  const populateMessage = cat.populateMessage ?? cat.populate_message ?? null;

  const formatted: Record<string, unknown> = {
    id: cat.id,
    cat_id: externalId,
    category: cat.category,
    priority: cat.priority,
    isVisible: cat.isVisible,
    populate_message: populateMessage,
    createdAt: cat.createdAt,
    updatedAt: cat.updatedAt,
  };

  if (cat.time_slots) {
    const { currentTime, currentDay } = getCurrentTimeContext();
    const inTime = TimeSlotService.isInTime(cat.time_slots, currentTime, currentDay);
    formatted.time_slot = TimeSlotService.formatTimeSlot(cat.time_slots);
    formatted.inTime = inTime;
    formatted.resolved_populate_message = inTime ? null : TimeSlotService.getCategoryPopulateMessage(cat);
  } else {
    formatted.time_slot = null;
    formatted.inTime = true;
    formatted.resolved_populate_message = null;
  }

  return formatted;
};

const formatCategories = (categories: Record<string, any>[]) => categories.map(formatCategory);

const getNextPriority = async (userId: string): Promise<number> => {
  try {
    const allCategories = await FoodItemCategoryModel.findByOwnerId(userId);

    if (allCategories.length === 0) {
      return 100;
    }

    const sortedCategories = allCategories.sort((a: any, b: any) => b.priority - a.priority);
    const highestPriorityCategory = sortedCategories[0];
    return highestPriorityCategory.priority + 1;
  } catch {
    return 100;
  }
};

// ============================================================================
// CRUD
// ============================================================================

/**
 * POST /api/categories — Create category
 */
router.post("/", authenticate, async (req: Request, res: Response) => {
  try {
    const { cat_id, category, isVisible, populate_message } = req.body;

    const catIdValidation = validateCategoryId(cat_id);
    if (!catIdValidation.valid) {
      return res.status(400).json({ error: catIdValidation.message });
    }

    const categoryNameValidation = validateCategoryName(category);
    if (!categoryNameValidation.valid) {
      return res.status(400).json({ error: categoryNameValidation.message });
    }

    const sanitizedCatId = catIdValidation.sanitized;
    const sanitizedCategoryName = categoryNameValidation.sanitized;

    const existingCategory = await FoodItemCategoryModel.findByCatIdAndOwner(
      sanitizedCatId,
      getUserId(req)
    );

    if (existingCategory) {
      return res.status(400).json({
        error:
          "You already have a category with this ID. Each category ID must be unique within your account.",
        existingCategory: {
          id: existingCategory.id,
          cat_id: existingCategory.externalId ?? existingCategory.external_id ?? existingCategory.catId,
          category: existingCategory.category,
        },
      });
    }

    if (isVisible !== undefined && typeof isVisible !== "boolean") {
      return res.status(400).json({ error: "isVisible must be a boolean value" });
    }

    if (populate_message !== undefined && populate_message !== null) {
      if (typeof populate_message !== "string") {
        return res.status(400).json({ error: "populate_message must be a string or null" });
      }
      if (populate_message.trim().length > 500) {
        return res.status(400).json({ error: "populate_message must be 500 characters or fewer" });
      }
    }

    const userId = getUserId(req);
    const priority = await getNextPriority(userId);

    const newCategory = await FoodItemCategoryModel.create({
      externalId: sanitizedCatId,
      category: sanitizedCategoryName,
      ownerId: userId,
      priority,
      isVisible: isVisible !== undefined ? isVisible : true,
      populateMessage: populate_message !== undefined
        ? (populate_message === null ? null : populate_message.trim() || null)
        : null,
    });

    res.status(201).json(formatCategory(newCategory));
  } catch (err: any) {
    if (err?.code === 11000) {
      return res.status(400).json({
        error:
          "Category ID already exists in your account. Please choose a different ID.",
      });
    }
    res.status(500).json({ error: sanitizeErrorMessage(err) });
  }
});

/**
 * GET /api/categories — Get all categories for authenticated user
 */
router.get("/", authenticate, async (req: Request, res: Response) => {
  try {
    if (!(req as any).user || !(req as any).user.userId) {
      return res.status(401).json({ error: "Authentication required" });
    }

    const categories = await FoodItemCategoryModel.findByOwnerIdWithTimeSlots(
      getUserId(req)
    );

    res.json(formatCategories(categories));
  } catch (err: any) {
    if (err?.message === "Owner ID is required") {
      return res.status(401).json({ error: "Authentication required" });
    }
    res.status(500).json({ error: sanitizeErrorMessage(err) });
  }
});

/**
 * PUT /api/categories/priorities — Bulk update priorities
 */
router.put("/priorities", authenticate, async (req: Request, res: Response) => {
  try {
    const { categories } = req.body;

    const validation = validateBulkCategories(categories);
    if (!validation.valid) {
      return res.status(400).json({
        error: validation.message,
      });
    }

    const updates: { id: string; priority: number }[] = [];
    for (const cat of categories) {
      const catId = cat.categoryId || cat.id;

      const existingCategory = await FoodItemCategoryModel.findById(catId);
      if (!existingCategory || existingCategory.ownerId !== getUserId(req)) {
        return res.status(400).json({
          error: `Category ${catId} not found or you don't own it.`,
        });
      }
      updates.push({ id: catId, priority: cat.priority });
    }

    const result = await FoodItemCategoryModel.updatePriorities(updates);

    res.json({
      success: true,
      message: "Priorities updated successfully",
      updated_count: result.length,
    });
  } catch (err: any) {
    res.status(500).json({ error: sanitizeErrorMessage(err) });
  }
});

/**
 * PUT /api/categories/bulk-visibility — Bulk update visibility
 */
router.put("/bulk-visibility", authenticate, async (req: Request, res: Response) => {
  try {
    const { categories } = req.body;

    if (!Array.isArray(categories) || categories.length === 0) {
      return res
        .status(400)
        .json({ error: "Categories array is required and cannot be empty" });
    }

    for (const category of categories) {
      const catId = category.categoryId || category.id;

      if (!catId || category.isVisible === undefined) {
        return res.status(400).json({
          error: "Each category must have categoryId (or id) and isVisible",
        });
      }

      if (typeof category.isVisible !== "boolean") {
        return res
          .status(400)
          .json({ error: "isVisible must be a boolean value" });
      }
    }

    const updates: { id: string; isVisible: boolean }[] = [];
    for (const cat of categories) {
      const catId = cat.categoryId || cat.id;

      const existingCategory = await FoodItemCategoryModel.findById(catId);
      if (!existingCategory || existingCategory.ownerId !== getUserId(req)) {
        return res.status(400).json({
          error: `Category ${catId} not found or you don't own it.`,
        });
      }
      updates.push({ id: catId, isVisible: cat.isVisible });
    }

    const result = await FoodItemCategoryModel.updateVisibilities(updates);

    if (result.length === 0) {
      return res.status(404).json({
        error:
          "No categories were updated. Check if categories exist and belong to you.",
      });
    }

    res.json({
      success: true,
      updated: result.length,
      total: categories.length,
      message: `Successfully updated visibility for ${result.length} out of ${categories.length} categories`,
    });
  } catch (err: any) {
    res.status(500).json({ error: sanitizeErrorMessage(err) });
  }
});

/**
 * POST /api/categories/bulk-delete — Bulk delete
 */
router.post("/bulk-delete", authenticate, async (req: Request, res: Response) => {
  try {
    const { ids } = req.body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return res
        .status(400)
        .json({ error: "IDs array is required and cannot be empty" });
    }

    for (const id of ids) {
      if (!id || typeof id !== "string") {
        return res
          .status(400)
          .json({ error: "All IDs must be valid non-empty strings" });
      }

      const idValidation = validateObjectId(id);
      if (!idValidation.valid) {
        return res.status(400).json({ error: `Invalid ID format: ${id}` });
      }
    }

    if (ids.length > 100) {
      return res.status(400).json({
        error: "Cannot delete more than 100 categories at once",
      });
    }

    const result = await FoodItemCategoryModel.bulkDelete(ids, getUserId(req));

    if (result.categoriesWithItems && result.categoriesWithItems.length > 0) {
      return res.status(400).json({
        success: false,
        error: result.error,
        message:
          "Cannot delete categories that have food items associated with them",
        categoriesWithItems: result.categoriesWithItems,
        summary: {
          totalRequested: ids.length,
          deleted: result.deleted,
          notFound: result.notFound,
          blockedByItems: result.categoriesWithItems.length,
        },
      });
    }

    const statusCode = result.notFound > 0 ? 207 : 200;

    res.status(statusCode).json({
      success: true,
      message: `Bulk deletion completed: ${result.deleted} deleted, ${result.notFound} not found`,
      summary: {
        totalRequested: ids.length,
        deleted: result.deleted,
        notFound: result.notFound,
      },
      deletedCategories: result.deletedCategories.map((cat: any) => ({
        id: cat.id,
        cat_id: cat.externalId ?? cat.external_id,
        category: cat.category,
      })),
      notFoundIds: result.notFoundIds,
    });
  } catch (err: any) {
    res.status(500).json({
      error: sanitizeErrorMessage(err),
    });
  }
});

// ============================================================================
// SINGLE CATEGORY
// ============================================================================

/**
 * GET /api/categories/:id — Get single category
 */
router.get("/:id", authenticate, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const idValidation = validateObjectId(id);
    if (!idValidation.valid) {
      return res.status(400).json({ error: idValidation.message });
    }

    const category = await FoodItemCategoryModel.findById(id);

    if (!category || category.ownerId !== getUserId(req)) {
      return res.status(404).json({ error: "Category not found" });
    }

    res.json(fromApiRequest(category));
  } catch (err: any) {
    res.status(500).json({ error: sanitizeErrorMessage(err) });
  }
});

/**
 * PUT /api/categories/:id — Update category
 */
router.put("/:id", authenticate, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { cat_id, category, isVisible, populate_message } = req.body;

    const idValidation = validateObjectId(id);
    if (!idValidation.valid) {
      return res.status(400).json({ error: idValidation.message });
    }

    const updateFields: Record<string, any> = {};

    if (cat_id !== undefined) {
      const catIdValidation = validateCategoryId(cat_id);
      if (!catIdValidation.valid) {
        return res.status(400).json({ error: catIdValidation.message });
      }

      const sanitizedCatId = catIdValidation.sanitized;

      const existingCategory =
        await FoodItemCategoryModel.findByCatIdAndOwnerExcluding(
          sanitizedCatId,
          getUserId(req),
          id
        );

      if (existingCategory) {
        return res.status(400).json({
          error:
            "You already have a category with this ID. Each category ID must be unique within your account.",
          existingCategory: {
            id: existingCategory.id,
            cat_id: existingCategory.externalId ?? existingCategory.external_id,
            category: existingCategory.category,
          },
        });
      }

      updateFields.cat_id = sanitizedCatId;
    }

    if (category !== undefined) {
      const categoryNameValidation = validateCategoryName(category);
      if (!categoryNameValidation.valid) {
        return res.status(400).json({ error: categoryNameValidation.message });
      }

      updateFields.category = categoryNameValidation.sanitized;
    }

    if (isVisible !== undefined) {
      if (typeof isVisible !== "boolean") {
        return res
          .status(400)
          .json({ error: "isVisible must be a boolean value" });
      }
      updateFields.isVisible = isVisible;
    }

    if (populate_message !== undefined) {
      if (populate_message === null) {
        updateFields.populate_message = null;
      } else if (typeof populate_message === "string") {
        if (populate_message.trim().length > 500) {
          return res.status(400).json({ error: "populate_message must be 500 characters or fewer" });
        }
        updateFields.populate_message = populate_message.trim() || null;
      } else {
        return res.status(400).json({ error: "populate_message must be a string or null" });
      }
    }

    if (Object.keys(updateFields).length === 0) {
      return res.status(400).json({
        error:
          "At least one field (cat_id, category, isVisible, or populate_message) must be provided for update",
      });
    }

    const prismaUpdateFields: Record<string, unknown> = {};
    if (updateFields.cat_id)
      {prismaUpdateFields.externalId = updateFields.cat_id;}
    if (updateFields.category)
      {prismaUpdateFields.category = updateFields.category;}
    if (updateFields.isVisible !== undefined)
      {prismaUpdateFields.isVisible = updateFields.isVisible;}
    if ("populate_message" in updateFields)
      {prismaUpdateFields.populateMessage = updateFields.populate_message;}

    const updatedCategory = await FoodItemCategoryModel.updateOne(
      id,
      getUserId(req),
      prismaUpdateFields
    );

    if (!updatedCategory) {
      return res.status(404).json({ error: "Category not found" });
    }

    res.json(formatCategory(updatedCategory));
  } catch (err: any) {
    if (err?.code === 11000) {
      return res.status(400).json({
        error:
          "Category ID already exists in your account. Please choose a different ID.",
      });
    }
    res.status(500).json({ error: sanitizeErrorMessage(err) });
  }
});

/**
 * DELETE /api/categories/:id — Delete category
 */
router.delete("/:id", authenticate, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const idValidation = validateObjectId(id);
    if (!idValidation.valid) {
      return res.status(400).json({ error: idValidation.message });
    }

    const foodItemsUsingCategory = await FoodItemModel.countByOwnerAndCategory(
      getUserId(req),
      id
    );

    if (foodItemsUsingCategory > 0) {
      return res.status(400).json({
        error: `Cannot delete category. ${foodItemsUsingCategory} food item(s) are using this category`,
      });
    }

    const deletedCategory = await FoodItemCategoryModel.deleteOne(
      id,
      getUserId(req)
    );

    if (!deletedCategory) {
      return res.status(404).json({ error: "Category not found" });
    }

    res.json({ success: true, message: "Category deleted successfully" });
  } catch (err: any) {
    res.status(500).json({ error: sanitizeErrorMessage(err) });
  }
});

// ============================================================================
// PUBLIC
// ============================================================================

/**
 * GET /api/categories/public/:subdomain — Public categories (no auth)
 */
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

    const categories = await FoodItemCategoryModel.findVisibleByOwnerId(
      user.id
    );

    const safeCategories = categories.map((cat: Record<string, any>) => {
      const { currentTime, currentDay } = getCurrentTimeContext();
      const inTime = cat.time_slots ? TimeSlotService.isInTime(cat.time_slots, currentTime, currentDay) : true;
      const populateMessage = inTime ? null : TimeSlotService.getCategoryPopulateMessage(cat);
      return {
        id: cat.id,
        cat_id: cat.externalId ?? cat.external_id,
        category: cat.category,
        priority: cat.priority,
        inTime,
        populate_message: populateMessage,
        time_slot: cat.time_slots ? TimeSlotService.formatTimeSlot(cat.time_slots) : null,
      };
    });

    res.json(safeCategories);
  } catch (err: any) {
    res.status(500).json({ error: sanitizeErrorMessage(err) });
  }
});

// ============================================================================
// PRIORITY & TIME-SLOT
// ============================================================================

/**
 * PUT /api/categories/:id/priority — Update single priority
 */
router.put("/:id/priority", authenticate, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { priority } = req.body;

    if (typeof priority !== "number" || !Number.isInteger(priority)) {
      return res.status(400).json({
        error: "Priority must be an integer",
      });
    }

    const category = await FoodItemCategoryModel.updateOne(
      id,
      getUserId(req),
      { priority }
    );

    if (!category) {
      return res.status(404).json({ error: "Category not found" });
    }

    res.json({
      success: true,
      message: "Priority updated successfully",
      category: formatCategory(category),
    });
  } catch {
    res.status(500).json({ error: "Internal server error" });
  }
});

/**
 * PUT /api/categories/:id/time-slot — Assign or remove time slot
 */
router.put("/:id/time-slot", authenticate, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { time_slot_id } = req.body;
    const userId = getUserId(req);

    const category = await FoodItemCategoryModel.findByIdAndOwner(id, userId);
    if (!category) {
      return res.status(404).json({
        success: false,
        error: "Category not found",
      });
    }

    if (time_slot_id !== null && time_slot_id !== undefined) {
      if (typeof time_slot_id !== "string" || time_slot_id.trim() === "") {
        return res.status(400).json({
          success: false,
          error: "Invalid time_slot_id format",
        });
      }

      const timeSlot = await TimeSlotModel.findByIdAndOwner(time_slot_id, userId);
      if (!timeSlot) {
        return res.status(404).json({
          success: false,
          error: "Time slot not found",
        });
      }
    }

    const updatedCategory = await FoodItemCategoryModel.update(id, {
      timeSlotId: time_slot_id || null,
    });

    res.json({
      success: true,
      message: time_slot_id
        ? "Time slot assigned to category successfully"
        : "Time slot removed from category successfully",
      category: {
        id: updatedCategory.id,
        category: updatedCategory.category,
        time_slot_id: updatedCategory.timeSlotId ?? updatedCategory.time_slot_id,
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
