import { getPrismaClient } from "../lib";

/**
 * Combo Model - Database operations for combos
 */

interface ComboItem {
  foodItemId: string;
  quantity?: number;
}

class ComboModel {
  /**
   * Create a new combo
   */
  static async create(comboData: Record<string, unknown>) {
    const prisma = getPrismaClient();
    return await prisma.combos.create({
      data: comboData,
      include: {
        combo_items: {
          include: {
            food_items: {
              include: {
                food_item_prices: true,
              },
            },
          },
        },
        time_slots: true,
      },
    });
  }

  /**
   * Find combo by ID
   */
  static async findById(id: string) {
    const prisma = getPrismaClient();
    return await prisma.combos.findUnique({
      where: { id },
      include: {
        combo_items: {
          include: {
            food_items: {
              include: {
                food_item_prices: true,
              },
            },
          },
        },
        time_slots: true,
      },
    });
  }

  /**
   * Find combo by ID and owner
   */
  static async findByIdAndOwner(id: string, ownerId: string) {
    const prisma = getPrismaClient();
    return await prisma.combos.findFirst({
      where: {
        id,
        ownerId: ownerId,
      },
      include: {
        combo_items: {
          include: {
            food_items: {
              include: {
                food_item_prices: true,
              },
            },
          },
        },
        time_slots: true,
      },
    });
  }

  /**
   * Find all combos by owner
   */
  static async findByOwnerId(ownerId: string) {
    const prisma = getPrismaClient();
    return await prisma.combos.findMany({
      where: { ownerId: ownerId },
      include: {
        combo_items: {
          include: {
            food_items: {
              select: {
                id: true,
                name: true,
                type: true,
                thumbnailUrl: true,
                food_item_prices: true,
              },
            },
          },
        },
        time_slots: true,
      },
      orderBy: [{ isActive: "desc" }, { priority: "asc" }, { name: "asc" }],
    });
  }

  /**
   * Find active combos by owner
   */
  static async findActiveByOwnerId(ownerId: string) {
    const prisma = getPrismaClient();
    return await prisma.combos.findMany({
      where: {
        ownerId: ownerId,
        isActive: true,
      },
      include: {
        combo_items: {
          include: {
            food_items: {
              select: {
                id: true,
                name: true,
                type: true,
                thumbnailUrl: true,
                food_item_prices: true,
              },
            },
          },
        },
        time_slots: true,
      },
      orderBy: [{ priority: "asc" }, { name: "asc" }],
    });
  }

  /**
   * Find public combos by subdomain (active only)
   */
  static async findPublicBySubdomain(subdomain: string) {
    const prisma = getPrismaClient();
    return await prisma.combos.findMany({
      where: {
        users: {
          subdomain,
        },
        isActive: true,
      },
      include: {
        combo_items: {
          include: {
            food_items: {
              select: {
                id: true,
                name: true,
                type: true,
                thumbnailUrl: true,
                food_item_prices: true,
              },
            },
          },
        },
        time_slots: true,
      },
      orderBy: [{ priority: "asc" }, { name: "asc" }],
    });
  }

  /**
   * Update combo
   */
  static async update(
    id: string,
    ownerId: string,
    updateData: Record<string, unknown>
  ) {
    const prisma = getPrismaClient();
    return await prisma.combos.update({
      where: {
        id,
        ownerId: ownerId,
      },
      data: updateData,
      include: {
        combo_items: {
          include: {
            food_items: {
              include: {
                food_item_prices: true,
              },
            },
          },
        },
        time_slots: true,
      },
    });
  }

  /**
   * Delete combo
   */
  static async delete(id: string, ownerId: string) {
    const prisma = getPrismaClient();
    return await prisma.combos.delete({
      where: {
        id,
        ownerId: ownerId,
      },
    });
  }

  /**
   * Check if combo name exists for owner
   */
  static async nameExists(
    name: string,
    ownerId: string,
    excludeId: string | null = null
  ) {
    const prisma = getPrismaClient();
    const where: Record<string, unknown> = {
      name,
      ownerId: ownerId,
    };

    if (excludeId) {
      where.id = { not: excludeId };
    }

    const count = await prisma.combos.count({ where });
    return count > 0;
  }

  /**
   * Add items to combo
   */
  static async addItems(comboId: string, items: ComboItem[]) {
    const prisma = getPrismaClient();
    const itemsData = items.map((item) => ({
      comboId: comboId,
      foodItemId: item.foodItemId,
      quantity: item.quantity || 1,
    }));

    return await prisma.combo_items.createMany({
      data: itemsData,
      skipDuplicates: true,
    });
  }

  /**
   * Update combo items (replace all)
   */
  static async updateItems(comboId: string, items: ComboItem[]) {
    const prisma = getPrismaClient();

    // Delete existing items and add new ones in a transaction
    return await prisma.$transaction(async (tx: any) => {
      // Delete existing items
      await tx.combo_items.deleteMany({
        where: { comboId: comboId },
      });

      // Add new items
      if (items && items.length > 0) {
        const itemsData = items.map((item) => ({
          comboId: comboId,
          foodItemId: item.foodItemId,
          quantity: item.quantity || 1,
        }));

        await tx.combo_items.createMany({
          data: itemsData,
        });
      }

      // Return updated combo
      return await tx.combos.findUnique({
        where: { id: comboId },
        include: {
          combo_items: {
            include: {
              food_items: {
                include: {
                  food_item_prices: true,
                },
              },
            },
          },
          time_slots: true,
        },
      });
    });
  }

  /**
   * Remove item from combo
   */
  static async removeItem(comboId: string, itemId: string) {
    const prisma = getPrismaClient();
    return await prisma.combo_items.delete({
      where: {
        id: itemId,
        comboId: comboId,
      },
    });
  }

  /**
   * Get combos containing a specific food item
   */
  static async findByFoodItemId(foodItemId: string, ownerId: string) {
    const prisma = getPrismaClient();
    return await prisma.combos.findMany({
      where: {
        ownerId: ownerId,
        isActive: true,
        combo_items: {
          some: {
            foodItemId: foodItemId,
          },
        },
      },
      include: {
        combo_items: {
          where: {
            foodItemId: foodItemId,
          },
        },
        time_slots: true,
      },
    });
  }

  /**
   * Get combos containing specific food items (for menu API)
   */
  static async findByFoodItemIds(foodItemIds: string[], ownerId: string) {
    const prisma = getPrismaClient();
    return await prisma.combos.findMany({
      where: {
        ownerId: ownerId,
        isActive: true,
        combo_items: {
          some: {
            foodItemId: {
              in: foodItemIds,
            },
          },
        },
      },
      include: {
        combo_items: {
          where: {
            foodItemId: {
              in: foodItemIds,
            },
          },
        },
        time_slots: true,
      },
    });
  }

  /**
   * Get item count for combo
   */
  static async getItemCount(comboId: string) {
    const prisma = getPrismaClient();
    return await prisma.combo_items.count({
      where: { comboId: comboId },
    });
  }
}

export = ComboModel;
