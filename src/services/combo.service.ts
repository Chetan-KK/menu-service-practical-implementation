/**
 * Combo Service - Business logic for combos
 *
 * All static methods. Handles pricing, time-slot checks,
 * formatting, combo maps, and validation.
 */

import { TimeSlotService } from "./time-slot.service";

interface ComboItemRaw {
  id?: string;
  foodItemId?: string;
  quantity: number;
  food_items: {
    id: string;
    name: string;
    type?: string;
    thumbnailUrl?: string;
    food_item_prices?: { amount: number | string; label?: string }[];
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

interface ComboRaw {
  id: string;
  name: string;
  description?: string;
  price: number | string;
  imageUrl?: string;
  isActive: boolean;
  priority?: number;
  timeSlotId?: string | null;
  time_slots?: Record<string, unknown> | null;
  combo_items: ComboItemRaw[];
  createdAt?: unknown;
  updatedAt?: unknown;
  [key: string]: unknown;
}

interface ComboSummary {
  comboId: string;
  comboName: string;
  comboPrice: string;
  comboInTime: boolean;
  quantityInCombo: number;
}

interface ValidationResult {
  valid: boolean;
  message?: string;
}

interface ComboItemInput {
  foodItemId: string;
  quantity: number;
}

class ComboService {
  /**
   * Calculate original price (sum of all item prices)
   */
  static calculateOriginalPrice(comboItems: ComboItemRaw[]): number {
    if (!comboItems || comboItems.length === 0) {
      return 0;
    }

    let total = 0;
    for (const item of comboItems) {
      const foodItem = item.food_items;
      const quantity = item.quantity || 1;

      if (foodItem && foodItem.food_item_prices && foodItem.food_item_prices.length > 0) {
        // Get the first price (usually 'full_price')
        const price = parseFloat(String(foodItem.food_item_prices[0].amount));
        total += price * quantity;
      }
    }

    return total;
  }

  /**
   * Calculate savings
   */
  static calculateSavings(
    comboPrice: number | string,
    originalPrice: number | string,
  ): { amount: number; percent: number } {
    const price = parseFloat(String(comboPrice));
    const original = parseFloat(String(originalPrice));

    if (!original || original === 0) {
      return { amount: 0, percent: 0 };
    }

    const savingsAmount = original - price;
    const savingsPercent = (savingsAmount / original) * 100;

    return {
      amount: Math.max(0, savingsAmount),
      percent: Math.max(0, savingsPercent),
    };
  }

  /**
   * Check if combo is in time
   */
  static isComboInTime(combo: ComboRaw, currentTime: Date | null = null): boolean {
    // If combo is inactive, return false
    if (!combo.isActive) {
      return false;
    }

    // If combo has no time slot, it's always available
    if (!combo.timeSlotId || !combo.time_slots) {
      return true;
    }

    // Check time slot
    const now = currentTime || new Date();
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");
    const timeStr = `${hours}:${minutes}`;
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const dayStr = dayNames[now.getDay()];
    return TimeSlotService.isInTime(combo.time_slots, timeStr, dayStr);
  }

  /**
   * Format combo for public API
   */
  static formatComboForPublic(
    combo: ComboRaw,
    currentTime: Date | null = null,
  ): Record<string, unknown> {
    const originalPrice = this.calculateOriginalPrice(combo.combo_items);
    const savings = this.calculateSavings(combo.price, originalPrice);
    const inTime = this.isComboInTime(combo, currentTime);

    return {
      id: combo.id,
      name: combo.name,
      description: combo.description || "",
      price: combo.price.toString(),
      originalPrice: originalPrice.toFixed(2),
      savings: savings.amount.toFixed(2),
      savingsPercent: parseFloat(savings.percent.toFixed(2)),
      imageUrl: combo.imageUrl || "",
      priority: combo.priority,
      inTime,
      time_slot: combo.time_slots
        ? TimeSlotService.formatTimeSlot(combo.time_slots)
        : null,
      items: combo.combo_items.map((item) => ({
        id: item.food_items.id,
        name: item.food_items.name,
        quantity: item.quantity,
        type: item.food_items.type,
        imageUrl: item.food_items.thumbnailUrl || "",
      })),
      itemsCount: combo.combo_items.length,
    };
  }

  /**
   * Format combo for owner
   */
  static formatComboForOwner(combo: ComboRaw): Record<string, unknown> {
    const originalPrice = this.calculateOriginalPrice(combo.combo_items);
    const savings = this.calculateSavings(combo.price, originalPrice);

    return {
      id: combo.id,
      name: combo.name,
      description: combo.description || "",
      price: combo.price.toString(),
      original_price: originalPrice.toFixed(2),
      savings: savings.amount.toFixed(2),
      savings_percent: parseFloat(savings.percent.toFixed(2)),
      image_url: combo.imageUrl || "",
      is_active: combo.isActive,
      priority: combo.priority,
      time_slot_id: combo.timeSlotId,
      time_slot: combo.time_slots
        ? TimeSlotService.formatTimeSlot(combo.time_slots)
        : null,
      items: combo.combo_items.map((item) => ({
        id: item.id,
        food_item_id: item.food_items.id,
        food_item_name: item.food_items.name,
        quantity: item.quantity,
        type: item.food_items.type,
        image_url: item.food_items.thumbnailUrl || "",
        price: item.food_items.food_item_prices?.[0]
          ? item.food_items.food_item_prices[0].amount.toString()
          : "0.00",
      })),
      items_count: combo.combo_items.length,
      created_at: combo.createdAt,
      updated_at: combo.updatedAt,
    };
  }

  /**
   * Get combo summary (for food item in_combos field)
   */
  static getComboSummary(
    combo: ComboRaw,
    quantity: number,
    currentTime: Date | null = null,
  ): ComboSummary {
    const inTime = this.isComboInTime(combo, currentTime);

    return {
      comboId: combo.id,
      comboName: combo.name,
      comboPrice: combo.price.toString(),
      comboInTime: inTime,
      quantityInCombo: quantity,
    };
  }

  /**
   * Build combo map for food items
   * Returns: Map<foodItemId, Array<comboSummary>>
   */
  static buildComboMapForFoodItems(
    combos: ComboRaw[],
    currentTime: Date | null = null,
  ): Map<string, ComboSummary[]> {
    const comboMap = new Map<string, ComboSummary[]>();

    for (const combo of combos) {
      for (const comboItem of combo.combo_items) {
        const foodItemId = comboItem.foodItemId;
        if (!foodItemId) {continue;}
        const summary = this.getComboSummary(combo, comboItem.quantity, currentTime);

        if (!comboMap.has(foodItemId)) {
          comboMap.set(foodItemId, []);
        }
        comboMap.get(foodItemId)!.push(summary);
      }
    }

    return comboMap;
  }

  /**
   * Check if item is available via any combo
   * (item itself out of time, but at least one combo is in time)
   */
  static isAvailableViaCombo(itemInTime: boolean, combos: ComboSummary[]): boolean {
    // If item is already in time, return false
    if (itemInTime) {
      return false;
    }

    // Check if any combo is in time
    return combos.some((combo) => combo.comboInTime === true);
  }

  /**
   * Validate combo items (check if all items exist and belong to owner)
   */
  static async validateComboItems(
    items: ComboItemInput[],
    ownerId: string,
    prisma: any,
  ): Promise<ValidationResult> {
    if (!items || items.length === 0) {
      return { valid: false, message: "At least one item is required" };
    }

    const foodItemIds = items.map((item) => item.foodItemId);

    // Check for duplicates
    const uniqueIds = new Set(foodItemIds);
    if (uniqueIds.size !== foodItemIds.length) {
      return { valid: false, message: "Duplicate items are not allowed" };
    }

    // Validate quantities
    for (const item of items) {
      if (!item.quantity || item.quantity < 1) {
        return { valid: false, message: "Item quantity must be at least 1" };
      }
    }

    // Check if all items exist and belong to owner
    const foodItems = await prisma.food_items.findMany({
      where: {
        id: { in: foodItemIds },
        ownerId: ownerId,
      },
    });

    if (foodItems.length !== foodItemIds.length) {
      return {
        valid: false,
        message: "One or more items not found or do not belong to you",
      };
    }

    return { valid: true };
  }
}

export { ComboService };
