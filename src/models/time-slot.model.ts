/**
 * Time Slot Model
 *
 * Handles all time slot database operations including:
 * - CRUD operations
 * - Assignment tracking
 * - Time-based availability logic
 */

import { getPrismaClient } from "../lib";

const getPrisma = () => getPrismaClient();

class TimeSlotModel {
  /**
   * Create a new time slot
   */
  static async create(timeSlotData: Record<string, unknown>) {
    return await getPrisma().time_slots.create({
      data: timeSlotData,
    });
  }

  /**
   * Find time slot by ID
   */
  static async findById(id: string) {
    return await getPrisma().time_slots.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            food_items: true,
            food_item_categories: true,
          },
        },
      },
    });
  }

  /**
   * Find all time slots for a user
   */
  static async findByOwnerId(ownerId: string) {
    if (!ownerId) {
      throw new Error("Owner ID is required");
    }

    return await getPrisma().time_slots.findMany({
      where: { ownerId: ownerId },
      include: {
        _count: {
          select: {
            food_items: true,
            food_item_categories: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * Find active time slots for a user
   */
  static async findActiveByOwnerId(ownerId: string) {
    if (!ownerId) {
      throw new Error("Owner ID is required");
    }

    return await getPrisma().time_slots.findMany({
      where: {
        ownerId: ownerId,
        isActive: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }

  /**
   * Find time slot by ID and owner (ownership validation)
   */
  static async findByIdAndOwner(id: string, ownerId: string) {
    return await getPrisma().time_slots.findFirst({
      where: {
        id,
        ownerId: ownerId,
      },
      include: {
        _count: {
          select: {
            food_items: true,
            food_item_categories: true,
          },
        },
      },
    });
  }

  /**
   * Update time slot
   */
  static async update(id: string, updateData: Record<string, unknown>) {
    return await getPrisma().time_slots.update({
      where: { id },
      data: {
        ...updateData,
        updatedAt: new Date(),
      },
    });
  }

  /**
   * Delete time slot
   */
  static async deleteOne(id: string, ownerId: string) {
    // First verify ownership
    const timeSlot = await this.findByIdAndOwner(id, ownerId);
    if (!timeSlot) {
      return null;
    }

    return await getPrisma().time_slots.delete({
      where: { id },
    });
  }

  /**
   * Get time slot with assigned items and categories
   */
  static async findByIdWithAssignments(id: string) {
    return await getPrisma().time_slots.findUnique({
      where: { id },
      include: {
        food_items: {
          select: {
            id: true,
            name: true,
            isVisible: true,
          },
          orderBy: { name: "asc" },
        },
        food_item_categories: {
          select: {
            id: true,
            category: true,
            isVisible: true,
          },
          orderBy: { category: "asc" },
        },
      },
    });
  }

  /**
   * Check if time slot name already exists for owner
   */
  static async nameExists(
    name: string,
    ownerId: string,
    excludeId: string | null = null
  ) {
    const where: Record<string, unknown> = {
      name,
      ownerId: ownerId,
    };

    if (excludeId) {
      where.id = { not: excludeId };
    }

    const existing = await getPrisma().time_slots.findFirst({ where });
    return !!existing;
  }

  /**
   * Get count of items and categories using this time slot
   */
  static async getAssignmentCounts(id: string) {
    const result = await getPrisma().time_slots.findUnique({
      where: { id },
      select: {
        _count: {
          select: {
            food_items: true,
            food_item_categories: true,
          },
        },
      },
    });

    return result?._count || { food_items: 0, food_item_categories: 0 };
  }
}

export = TimeSlotModel;
