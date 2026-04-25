/**
 * Food Item Category Model
 *
 * Handles all category database operations including:
 * - CRUD operations
 * - Visibility management
 * - Priority ordering
 * - Food item associations
 */

import { getPrismaClient } from "../lib";

const getPrisma = () => getPrismaClient();

interface PriorityUpdate {
  id: string;
  priority: number;
}

interface VisibilityUpdate {
  id: string;
  isVisible: boolean;
}

function throwCatalogOwnershipError(methodName: string): any {
  const error = new Error(
    `Catalog ownership enforced: ${methodName} is disabled in menu service. Use catalog service endpoints for category writes.`
  ) as Error & { code?: string };

  error.code = "CATALOG_OWNERSHIP_ENFORCED";
  throw error;
}

class FoodItemCategoryModel {
  // Create a new category
  static async create(categoryData: Record<string, unknown>) {
    return throwCatalogOwnershipError("FoodItemCategoryModel.create");
  }

  // Find category by id
  static async findById(id: string) {
    return await getPrisma().food_item_categories.findUnique({
      where: { id },
      include: {
        users: {
          select: {
            id: true,
            email: true,
            subdomain: true,
            user_profiles: {
              select: {
                hotelName: true,
              },
            },
          },
        },
        food_items: {
          include: {
            food_item_prices: true,
          },
          orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
        },
      },
    });
  }

  // Find all categories for a user
  static async findByOwnerId(ownerId: string) {
    if (!ownerId) {
      throw new Error("Owner ID is required");
    }

    return await getPrisma().food_item_categories.findMany({
      where: { ownerId: ownerId },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });
  }

  // Find all categories for a user with time slots
  static async findByOwnerIdWithTimeSlots(ownerId: string) {
    if (!ownerId) {
      throw new Error("Owner ID is required");
    }

    return await getPrisma().food_item_categories.findMany({
      where: { ownerId: ownerId },
      include: {
        time_slots: true,
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });
  }

  // Find visible categories for a user
  static async findVisibleByOwnerId(ownerId: string) {
    if (!ownerId) {
      throw new Error("Owner ID is required");
    }

    return await getPrisma().food_item_categories.findMany({
      where: {
        ownerId: ownerId,
        isVisible: true,
      },
      include: {
        time_slots: true,
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });
  }

  // Find category by externalId and ownerId
  static async findByExternalIdAndOwner(externalId: string, ownerId: string) {
    return await getPrisma().food_item_categories.findUnique({
      where: {
        externalId_ownerId: {
          externalId: externalId,
          ownerId: ownerId,
        },
      },
    });
  }

  // Legacy support: alias for catId
  static async findByCatIdAndOwner(catId: string, ownerId: string) {
    return this.findByExternalIdAndOwner(catId, ownerId);
  }

  // Find category by id and ownerId (ownership validation)
  static async findByIdAndOwner(id: string, ownerId: string) {
    return await getPrisma().food_item_categories.findFirst({
      where: {
        id,
        ownerId: ownerId,
      },
    });
  }

  // Update category
  static async update(id: string, updateData: Record<string, unknown>) {
    return throwCatalogOwnershipError("FoodItemCategoryModel.update");
  }

  // Delete category
  static async delete(id: string) {
    return throwCatalogOwnershipError("FoodItemCategoryModel.delete");
  }

  // Update visibility
  static async updateVisibility(id: string, isVisible: boolean) {
    return throwCatalogOwnershipError("FoodItemCategoryModel.updateVisibility");
  }

  // Bulk update priorities
  static async updatePriorities(updates: PriorityUpdate[]) {
    return throwCatalogOwnershipError("FoodItemCategoryModel.updatePriorities");
  }

  // Get categories with food items count
  static async findWithFoodItemsCount(ownerId: string) {
    if (!ownerId) {
      throw new Error("Owner ID is required");
    }

    return await getPrisma().food_item_categories.findMany({
      where: { ownerId: ownerId },
      include: {
        _count: {
          select: { food_items: true },
        },
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });
  }

  // Get categories with visible food items count
  static async findWithVisibleFoodItemsCount(ownerId: string) {
    if (!ownerId) {
      throw new Error("Owner ID is required");
    }

    return await getPrisma().food_item_categories.findMany({
      where: {
        ownerId: ownerId,
        isVisible: true,
      },
      include: {
        _count: {
          select: {
            food_items: {
              where: { isVisible: true },
            },
          },
        },
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });
  }

  // Get category with visible food items
  static async findWithVisibleFoodItems(id: string) {
    return await getPrisma().food_item_categories.findUnique({
      where: { id },
      include: {
        food_items: {
          where: { isVisible: true },
          orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
        },
      },
    });
  }

  // Bulk update visibility
  static async updateVisibilities(updates: VisibilityUpdate[]) {
    return throwCatalogOwnershipError("FoodItemCategoryModel.updateVisibilities");
  }

  // Update with ownership validation
  static async updateOne(
    id: string,
    ownerId: string,
    updateData: Record<string, unknown>
  ) {
    return throwCatalogOwnershipError("FoodItemCategoryModel.updateOne");
  }

  // Delete with ownership validation
  static async deleteOne(id: string, ownerId: string) {
    return throwCatalogOwnershipError("FoodItemCategoryModel.deleteOne");
  }

  // Find by externalId and owner, excluding a specific id (for updates)
  static async findByExternalIdAndOwnerExcluding(
    externalId: string,
    ownerId: string,
    excludeId: string
  ) {
    return await getPrisma().food_item_categories.findFirst({
      where: {
        externalId: externalId,
        ownerId: ownerId,
        NOT: { id: excludeId },
      },
    });
  }

  // Legacy support: alias for catId
  static async findByCatIdAndOwnerExcluding(
    catId: string,
    ownerId: string,
    excludeId: string
  ) {
    return this.findByExternalIdAndOwnerExcluding(catId, ownerId, excludeId);
  }

  static async findByOwnerWithItems(ownerId: string) {
    return await getPrisma().food_item_categories.findMany({
      where: {
        ownerId: ownerId,
        isVisible: true,
      },
      include: {
        time_slots: true,
        food_items: {
          where: { isVisible: true },
          include: {
            food_item_prices: true,
            time_slots: true,
          },
          orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
        },
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });
  }

  static async deleteManyByOwner(ownerId: string) {
    return throwCatalogOwnershipError("FoodItemCategoryModel.deleteManyByOwner");
  }

  /**
   * Bulk delete categories by IDs
   */
  static async bulkDelete(ids: string[], ownerId: string) {
    return throwCatalogOwnershipError("FoodItemCategoryModel.bulkDelete");
  }
}

export = FoodItemCategoryModel;
