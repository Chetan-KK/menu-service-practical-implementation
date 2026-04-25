/**
 * Food Item Model
 *
 * Handles all food item database operations including:
 * - CRUD operations
 * - Price management
 * - Category associations
 * - Search and pagination
 */

const { randomUUID } = require("crypto");
import { getPrismaClient } from "../lib";
import { normalizePriceLabel } from "../utils/price-label";

const getPrisma = () => getPrismaClient();

interface PriceInput {
  [key: string]: number | null | undefined;
}

interface PriceData {
  id: string;
  label: string;
  amount: number;
  currency: string;
  updatedAt: Date;
}

interface PriorityUpdate {
  id: string;
  priority: number;
}

interface PaginationOptions {
  page?: number;
  limit?: number;
  categoryId?: string | null;
  isVisible?: boolean | null;
}

function throwCatalogOwnershipError(methodName: string): any {
  const error = new Error(
    `Catalog ownership enforced: ${methodName} is disabled in menu service. Use catalog service endpoints for food item writes.`
  ) as Error & { code?: string };

  error.code = "CATALOG_OWNERSHIP_ENFORCED";
  throw error;
}

function toPriceRows(price: PriceInput | undefined, now: Date): PriceData[] {
  if (!price) {
    return [];
  }

  return Object.entries(price)
    .map(([rawLabel, rawAmount]) => {
      const label = normalizePriceLabel(rawLabel);
      if (!label || rawAmount === undefined || rawAmount === null) {
        return null;
      }

      return {
        id: randomUUID(),
        label,
        amount: Number(rawAmount),
        currency: "INR",
        updatedAt: now,
      } as PriceData;
    })
    .filter((row): row is PriceData => row !== null);
}

function formatPriceObject(
  prices: Array<{ label: string; amount: unknown }> | undefined,
): Record<string, number | null> {
  const priceObj: Record<string, number | null> = {};

  if (!prices || prices.length === 0) {
    return priceObj;
  }

  prices.forEach((p) => {
    const label = normalizePriceLabel(p.label);
    if (!label) {
      return;
    }

    const amount = Number(p.amount);
    priceObj[label] = amount;

    // Backward compatibility for existing clients
    if (label === "full") {
      priceObj.fullPrice = amount;
    }
    if (label === "half") {
      priceObj.halfPrice = amount;
    }
  });

  return priceObj;
}

class FoodItemModel {
  // Create a new food item
  static async create(foodItemData: { price?: PriceInput; [key: string]: unknown }) {
    return throwCatalogOwnershipError("FoodItemModel.create");
  }

  // Find food item by id
  static async findById(id: string) {
    return await getPrisma().food_items.findUnique({
      where: { id },
      include: {
        food_item_categories: true,
        food_item_prices: true,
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
      },
    });
  }

  // Find food item by id and verify ownership
  static async findByIdAndOwner(id: string, ownerId: string) {
    if (!id || !ownerId) {
      return null;
    }

    return await getPrisma().food_items.findFirst({
      where: {
        id,
        ownerId: ownerId,
      },
      include: {
        food_item_categories: true,
        food_item_prices: true,
      },
    });
  }

  // Find all food items by owner ID
  static async findByOwnerId(ownerId: string) {
    if (!ownerId) {
      throw new Error("Owner ID is required");
    }

    const items = await getPrisma().food_items.findMany({
      where: { ownerId: ownerId },
      select: {
        id: true,
        name: true,
        description: true,
        type: true,
        thumbnailUrl: true,
        priority: true,
        isVisible: true,
        createdAt: true,
        food_item_categories: {
          select: {
            id: true,
            externalId: true,
            category: true,
            priority: true,
          },
        },
        food_item_prices: {
          select: {
            label: true,
            amount: true,
          },
        },
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });

    // Transform to required format
    return items.map((item: any) => {
      const price = formatPriceObject(item.food_item_prices);

      const category = item.food_item_categories
        ? {
            id: item.food_item_categories.id,
            catId: item.food_item_categories.externalId,
            category: item.food_item_categories.category,
            priority: item.food_item_categories.priority,
          }
        : null;

      return {
        id: item.id,
        name: item.name,
        description: item.description || "",
        price,
        type: item.type,
        category,
        thumbnailUrl: item.thumbnailUrl,
        priority: item.priority,
        isVisible: item.isVisible,
        createdAt: item.createdAt,
      };
    });
  }

  // Find all food items by owner ID with time slots
  static async findByOwnerIdWithTimeSlots(ownerId: string) {
    if (!ownerId) {
      throw new Error("Owner ID is required");
    }

    const items = await getPrisma().food_items.findMany({
      where: { ownerId: ownerId },
      select: {
        id: true,
        name: true,
        description: true,
        type: true,
        thumbnailUrl: true,
        priority: true,
        isVisible: true,
        createdAt: true,
        populateMessage: true, // Item-level populateMessage override
        time_slots: true, // Include item's time slot
        food_item_categories: {
          select: {
            id: true,
            externalId: true,
            category: true,
            priority: true,
            populateMessage: true, // Category-level populateMessage override
            time_slots: true, // Include category's time slot
          },
        },
        food_item_prices: {
          select: {
            label: true,
            amount: true,
          },
        },
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });

    // Transform to required format
    return items.map((item: any) => {
      const price = formatPriceObject(item.food_item_prices);

      const category = item.food_item_categories
        ? {
            id: item.food_item_categories.id,
            catId: item.food_item_categories.externalId,
            category: item.food_item_categories.category,
            priority: item.food_item_categories.priority,
            populateMessage:
              item.food_item_categories.populateMessage || null,
            time_slots: item.food_item_categories.time_slots, // Include in category
          }
        : null;

      return {
        id: item.id,
        name: item.name,
        description: item.description || "",
        price,
        type: item.type,
        category,
        thumbnailUrl: item.thumbnailUrl,
        priority: item.priority,
        isVisible: item.isVisible,
        createdAt: item.createdAt,
        populateMessage: item.populateMessage || null, // Item-level override
        time_slots: item.time_slots, // Include item's time slot
        food_item_categories: item.food_item_categories, // Also keep original for time slot checking
      };
    });
  }

  // Find visible food items for a user
  static async findVisibleByOwnerId(ownerId: string) {
    if (!ownerId) {
      throw new Error("Owner ID is required");
    }

    return await getPrisma().food_items.findMany({
      where: {
        ownerId: ownerId,
        isVisible: true,
      },
      include: {
        food_item_categories: true,
        food_item_prices: true,
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });
  }

  // Find food items by category
  static async findByCategoryId(categoryId: string) {
    if (!categoryId) {
      throw new Error("Category ID is required");
    }

    return await getPrisma().food_items.findMany({
      where: { categoryId: categoryId },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });
  }

  // Update food item
  static async update(id: string, updateData: Record<string, unknown>) {
    return throwCatalogOwnershipError("FoodItemModel.update");
  }

  // Delete food item
  static async delete(id: string) {
    return throwCatalogOwnershipError("FoodItemModel.delete");
  }

  // Update visibility
  static async updateVisibility(id: string, isVisible: boolean) {
    return throwCatalogOwnershipError("FoodItemModel.updateVisibility");
  }

  // Bulk update priorities
  static async updatePriorities(updates: PriorityUpdate[]) {
    return throwCatalogOwnershipError("FoodItemModel.updatePriorities");
  }

  // Search food items
  static async search(ownerId: string, searchTerm: string) {
    return await getPrisma().food_items.findMany({
      where: {
        ownerId: ownerId,
        OR: [
          { name: { contains: searchTerm, mode: "insensitive" } },
          { description: { contains: searchTerm, mode: "insensitive" } },
        ],
      },
      include: {
        food_item_categories: true,
        food_item_prices: true,
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });
  }

  // Get food items with pagination
  static async findWithPagination(
    ownerId: string,
    {
      page = 1,
      limit = 10,
      categoryId = null,
      isVisible = null,
    }: PaginationOptions
  ) {
    if (!ownerId) {
      throw new Error("Owner ID is required");
    }

    const skip = (page - 1) * limit;
    const where: Record<string, unknown> = { ownerId: ownerId };
    if (categoryId) {where.categoryId = categoryId;}
    if (isVisible !== null) {where.isVisible = isVisible;}

    const [items, total] = await Promise.all([
      getPrisma().food_items.findMany({
        where,
        include: {
          food_item_categories: true,
          food_item_prices: true,
        },
        orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
        skip,
        take: limit,
      }),
      getPrisma().food_items.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // Update food item with ownership validation
  static async updateOne(
    id: string,
    ownerId: string,
    updateData: { price?: PriceInput; [key: string]: unknown }
  ) {
    return throwCatalogOwnershipError("FoodItemModel.updateOne");
  }

  // Delete food item with ownership validation
  static async deleteOne(id: string, ownerId: string) {
    return throwCatalogOwnershipError("FoodItemModel.deleteOne");
  }

  static async countByOwnerAndCategory(ownerId: string, categoryId: string) {
    if (!ownerId || !categoryId) {
      throw new Error("Owner ID and Category ID are required");
    }

    return await getPrisma().food_items.count({
      where: {
        ownerId: ownerId,
        categoryId: categoryId,
      },
    });
  }

  static async findUncategorizedByOwner(ownerId: string) {
    if (!ownerId) {
      throw new Error("Owner ID is required");
    }

    return await getPrisma().food_items.findMany({
      where: {
        ownerId: ownerId,
        isVisible: true,
        OR: [{ categoryId: null }, { categoryId: undefined }],
      },
      include: {
        food_item_prices: true,
        time_slots: true,
        food_item_categories: {
          include: {
            time_slots: true,
          },
        },
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });
  }

  static async findManyByOwnerPaginated(
    whereConditions: Record<string, unknown>,
    skip: number,
    limit: number
  ) {
    return await getPrisma().food_items.findMany({
      where: whereConditions,
      skip: skip,
      take: limit,
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        description: true,
        type: true,
        thumbnailUrl: true,
        priority: true,
        categoryId: true,
        food_item_prices: true,
      },
    });
  }

  static async countByOwner(whereConditions: Record<string, unknown>) {
    return await getPrisma().food_items.count({
      where: whereConditions,
    });
  }

  static async countByOwnerVisible(ownerId: string) {
    return await getPrisma().food_items.count({
      where: {
        ownerId: ownerId,
        isVisible: true,
      },
    });
  }

  static async countByOwnerCategorized(ownerId: string) {
    return await getPrisma().food_items.count({
      where: {
        ownerId: ownerId,
        isVisible: true,
        categoryId: { not: null },
      },
    });
  }

  static async findByOwnerVisible(ownerId: string) {
    return await getPrisma().food_items.findMany({
      where: {
        ownerId: ownerId,
        isVisible: true,
      },
      select: {
        id: true,
        name: true,
        description: true,
        type: true,
        thumbnailUrl: true,
        priority: true,
        categoryId: true,
        food_item_prices: true,
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });
  }

  static async findByOwnerVisibleWithCategory(ownerId: string) {
    return await getPrisma().food_items.findMany({
      where: {
        ownerId: ownerId,
        isVisible: true,
      },
      include: {
        food_item_categories: {
          where: { isVisible: true },
          select: {
            id: true,
            category: true,
            externalId: true,
          },
        },
        food_item_prices: true,
      },
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
    });
  }

  static async deleteManyByOwner(ownerId: string) {
    return throwCatalogOwnershipError("FoodItemModel.deleteManyByOwner");
  }

  /**
   * Bulk delete food items by IDs
   */
  static async bulkDelete(ids: string[], ownerId: string) {
    return throwCatalogOwnershipError("FoodItemModel.bulkDelete");
  }
}

export = FoodItemModel;
