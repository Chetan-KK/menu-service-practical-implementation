/**
 * CategoryService - Business logic for food item categories
 *
 * Handles CRUD, bulk operations, priority management,
 * time-slot assignment, and public listing.
 *
 * Singleton via `getCategoryService()`.
 */

import {
  FoodItemCategoryModel,
  FoodItemModel,
  UserModel,
  TimeSlotModel,
} from "../models";
import { TimeSlotService } from "./time-slot.service";
import { getLogger } from "../lib";
import { ValidationError, NotFoundError } from "../lib/errors";

const logger = getLogger("category-service");

interface CategoryCreateData {
  catId: string;
  category: string;
  isVisible?: boolean;
  populateMessage?: string | null;
}

interface CategoryUpdateFields {
  cat_id?: string;
  category?: string;
  isVisible?: boolean;
  populate_message?: string | null;
  [key: string]: unknown;
}

interface PriorityItem {
  categoryId?: string;
  id?: string;
  priority: number;
}

interface VisibilityItem {
  categoryId?: string;
  id?: string;
  isVisible: boolean;
}

interface FormattedCategory {
  id: string;
  catId: string;
  category: string;
  priority: number;
  isVisible: boolean;
  populateMessage: string | null;
  createdAt: unknown;
  updatedAt: unknown;
  timeSlot?: string | null;
  inTime?: boolean;
  resolvedPopulateMessage?: string | null;
}

class CategoryService {
  // ── Format helpers ──────────────────────────────────────────────────────

  /**
   * Format a category for owner API response (includes time-slot info).
   */
  static formatCategory(cat: Record<string, any>): FormattedCategory {
    const formatted: Record<string, unknown> = {
      id: cat.id,
      catId: cat.externalId,
      category: cat.category,
      priority: cat.priority,
      isVisible: cat.isVisible,
      populateMessage: cat.populateMessage || null,
      createdAt: cat.createdAt,
      updatedAt: cat.updatedAt,
    };

    if (cat.time_slots) {
      const now = new Date();
      const currentTime = `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}`;
      const currentDay = TimeSlotService.getDayName(now);
      const inTime = TimeSlotService.isInTime(cat.time_slots, currentTime, currentDay);
      formatted.timeSlot = TimeSlotService.formatTimeSlot(cat.time_slots);
      formatted.inTime = inTime;
      formatted.resolvedPopulateMessage = inTime
        ? null
        : TimeSlotService.getCategoryPopulateMessage(cat);
    } else {
      formatted.timeSlot = null;
      formatted.inTime = true;
      formatted.resolvedPopulateMessage = null;
    }

    return formatted as unknown as FormattedCategory;
  }

  static formatCategories(categories: Record<string, any>[]): FormattedCategory[] {
    return categories.map(CategoryService.formatCategory);
  }

  // ── Priority helper ───────────────────────────────────────────────────

  static async getNextPriority(userId: string): Promise<number> {
    try {
      const all = await FoodItemCategoryModel.findByOwnerId(userId);
      if (all.length === 0) {return 100;}
      const sorted = all.sort((a: any, b: any) => b.priority - a.priority);
      return sorted[0].priority + 1;
    } catch (error) {
      logger.error("Error getting next priority:", error);
      return 100;
    }
  }

  // ── CRUD ──────────────────────────────────────────────────────────────

  /**
   * Create a new category with auto-priority.
   */
  async createCategory(
    userId: string,
    { catId, category, isVisible, populateMessage }: CategoryCreateData,
  ): Promise<FormattedCategory> {
    // Check for duplicate cat_id
    const existing = await FoodItemCategoryModel.findByCatIdAndOwner(catId, userId);
    if (existing) {
      throw new ValidationError(
        "You already have a category with this ID. Each category ID must be unique within your account.",
      );
    }

    const priority = await CategoryService.getNextPriority(userId);

    const newCategory = await FoodItemCategoryModel.create({
      externalId: catId,
      category,
      ownerId: userId,
      priority,
      isVisible: isVisible !== undefined ? isVisible : true,
      populateMessage: populateMessage !== undefined
        ? (populateMessage === null ? null : (populateMessage as string).trim() || null)
        : null,
    });

    return CategoryService.formatCategory(newCategory);
  }

  /**
   * Get all categories for owner (with time slots).
   */
  async getAllCategories(userId: string): Promise<FormattedCategory[]> {
    const categories = await FoodItemCategoryModel.findByOwnerIdWithTimeSlots(userId);
    return CategoryService.formatCategories(categories);
  }

  /**
   * Get single category by ID, verify ownership.
   */
  async getCategory(id: string, userId: string): Promise<Record<string, unknown>> {
    const category = await FoodItemCategoryModel.findById(id);
    if (!category || category.ownerId !== userId) {
      throw new NotFoundError("Category not found");
    }
    return category;
  }

  /**
   * Update a category (partial).
   */
  async updateCategory(
    id: string,
    userId: string,
    updateFields: CategoryUpdateFields,
  ): Promise<FormattedCategory> {
    // Convert route-level field names to Prisma column names
    const prismaFields: Record<string, unknown> = {};
    if (updateFields.cat_id) {prismaFields.externalId = updateFields.cat_id;}
    if (updateFields.category) {prismaFields.category = updateFields.category;}
    if (updateFields.isVisible !== undefined) {prismaFields.isVisible = updateFields.isVisible;}
    if ("populate_message" in updateFields) {prismaFields.populateMessage = updateFields.populate_message;}

    const updated = await FoodItemCategoryModel.updateOne(id, userId, prismaFields);
    if (!updated) {throw new NotFoundError("Category not found");}

    return CategoryService.formatCategory(updated);
  }

  /**
   * Check for cat_id conflicts when updating.
   */
  async checkCatIdConflict(catId: string, userId: string, excludeId: string): Promise<void> {
    const existing = await FoodItemCategoryModel.findByCatIdAndOwnerExcluding(catId, userId, excludeId);
    if (existing) {
      throw new ValidationError(
        "You already have a category with this ID. Each category ID must be unique within your account.",
      );
    }
  }

  /**
   * Delete a category (blocks if food items reference it).
   */
  async deleteCategory(id: string, userId: string): Promise<void> {
    const count = await FoodItemModel.countByOwnerAndCategory(userId, id);
    if (count > 0) {
      throw new ValidationError(
        `Cannot delete category. ${count} food item(s) are using this category`,
      );
    }

    const deleted = await FoodItemCategoryModel.deleteOne(id, userId);
    if (!deleted) {throw new NotFoundError("Category not found");}
  }

  // ── Bulk operations ───────────────────────────────────────────────────

  /**
   * Bulk update priorities (with ownership verification).
   */
  async updatePriorities(categories: PriorityItem[], userId: string): Promise<unknown> {
    const updates: { id: string; priority: number }[] = [];
    for (const cat of categories) {
      const catId = cat.categoryId || cat.id;
      if (!catId) {continue;}
      const existing = await FoodItemCategoryModel.findById(catId);
      if (!existing || existing.ownerId !== userId) {
        throw new ValidationError(`Category ${catId} not found or you don't own it.`);
      }
      updates.push({ id: catId, priority: cat.priority });
    }

    const result = await FoodItemCategoryModel.updatePriorities(updates);
    return result;
  }

  /**
   * Bulk update visibility (with ownership verification).
   */
  async updateVisibilities(categories: VisibilityItem[], userId: string): Promise<unknown> {
    const updates: { id: string; isVisible: boolean }[] = [];
    for (const cat of categories) {
      const catId = cat.categoryId || cat.id;
      if (!catId) {continue;}
      const existing = await FoodItemCategoryModel.findById(catId);
      if (!existing || existing.ownerId !== userId) {
        throw new ValidationError(`Category ${catId} not found or you don't own it.`);
      }
      updates.push({ id: catId, isVisible: cat.isVisible });
    }

    const result = await FoodItemCategoryModel.updateVisibilities(updates);
    if (result.length === 0) {
      throw new NotFoundError("No categories were updated. Check if categories exist and belong to you.");
    }
    return result;
  }

  /**
   * Bulk delete categories.
   */
  async bulkDelete(ids: string[], userId: string): Promise<unknown> {
    const result = await FoodItemCategoryModel.bulkDelete(ids, userId);

    if (result.categoriesWithItems && result.categoriesWithItems.length > 0) {
      throw new ValidationError("Cannot delete categories that have food items associated with them");
    }

    return result;
  }

  // ── Public ────────────────────────────────────────────────────────────

  /**
   * Get visible categories for a subdomain (public, no auth).
   */
  async getPublicCategories(subdomain: string): Promise<Record<string, unknown>[]> {
    const user = await UserModel.findBySubdomain(subdomain);
    if (!user) {throw new NotFoundError("Subdomain not found");}

    const categories = await FoodItemCategoryModel.findVisibleByOwnerId(user.id);

    return categories.map((cat: Record<string, any>) => {
      const now = new Date();
      const currentTime = `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}`;
      const currentDay = TimeSlotService.getDayName(now);
      const inTime = cat.time_slots ? TimeSlotService.isInTime(cat.time_slots, currentTime, currentDay) : true;
      const populateMessage = inTime
        ? null
        : TimeSlotService.getCategoryPopulateMessage(cat);

      return {
        id: cat.id,
        catId: cat.externalId,
        category: cat.category,
        priority: cat.priority,
        inTime,
        populateMessage,
        timeSlot: cat.time_slots ? TimeSlotService.formatTimeSlot(cat.time_slots) : null,
      };
    });
  }

  // ── Priority & Time-slot ──────────────────────────────────────────────

  /**
   * Update a single category's priority.
   */
  async updateSinglePriority(
    id: string,
    userId: string,
    priority: number,
  ): Promise<FormattedCategory> {
    const category = await FoodItemCategoryModel.updateOne(id, userId, { priority });
    if (!category) {throw new NotFoundError("Category not found");}
    return CategoryService.formatCategory(category);
  }

  /**
   * Assign or remove a time slot from a category.
   */
  async assignTimeSlot(
    id: string,
    userId: string,
    timeSlotId: string | null,
  ): Promise<Record<string, unknown>> {
    const category = await FoodItemCategoryModel.findByIdAndOwner(id, userId);
    if (!category) {throw new NotFoundError("Category not found");}

    if (timeSlotId !== null && timeSlotId !== undefined) {
      const timeSlot = await TimeSlotModel.findByIdAndOwner(timeSlotId, userId);
      if (!timeSlot) {throw new NotFoundError("Time slot not found");}
    }

    const updated = await FoodItemCategoryModel.update(id, {
      timeSlotId: timeSlotId || null,
    });

    logger.info(`[Categories] Time slot ${timeSlotId ? "assigned" : "removed"} for category ${id}`);

    return {
      id: updated.id,
      category: updated.category,
      timeSlotId: updated.timeSlotId,
    };
  }
}

// Singleton
let instance: CategoryService | undefined;
function getCategoryService(): CategoryService {
  if (!instance) {
    instance = new CategoryService();
  }
  return instance;
}

export { CategoryService, getCategoryService };
