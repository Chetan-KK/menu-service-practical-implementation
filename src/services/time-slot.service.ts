/**
 * TimeSlotService - Pure time-slot logic helpers.
 *
 * All methods are static — no external dependencies.
 */

interface TimeSlot {
  id?: string;
  name?: string;
  startTime?: string;
  endTime?: string;
  days?: string[];
  isActive?: boolean;
  [key: string]: unknown;
}

interface TimeSlotItem {
  time_slots?: TimeSlot | null;
  [key: string]: unknown;
}

class TimeSlotService {
  // ── Core check: is a specific time within a slot? ─────────────────────

  /**
   * @param slot - Time-slot object (must have startTime, endTime, days)
   * @param time - "HH:MM" string
   * @param day  - Day name (e.g. "Monday")
   */
  static isInTime(slot: TimeSlot | null | undefined, time: string, day: string): boolean {
    if (!slot || !slot.isActive) {return true;} // No slot → always available

    // Check day
    if (slot.days && Array.isArray(slot.days) && slot.days.length > 0) {
      if (!slot.days.includes(day)) {return false;}
    }

    // Check time range
    if (slot.startTime && slot.endTime) {
      const current = TimeSlotService.timeToMinutes(time);
      const start = TimeSlotService.timeToMinutes(slot.startTime);
      const end = TimeSlotService.timeToMinutes(slot.endTime);

      // Handle overnight ranges (e.g., 22:00 - 02:00)
      if (start > end) {
        return current >= start || current <= end;
      }
      return current >= start && current <= end;
    }

    return true;
  }

  // ── Effective time-slot resolver ──────────────────────────────────────

  /**
   * Determine which time slot applies to an item.
   * Priority: item's own slot > category slot > always available.
   */
  static getEffectiveTimeSlot(item: TimeSlotItem, categorySlot: TimeSlot | null | undefined): TimeSlot | null {
    if (item.time_slots) {return item.time_slots;}
    if (categorySlot) {return categorySlot;}
    return null;
  }

  // ── Convenience wrappers ──────────────────────────────────────────────

  /**
   * Check if a food item is available now.
   * @param item - Must include nested `time_slots` relation
   * @param categorySlot - The parent category's time slot (if any)
   * @param time - "HH:MM"
   * @param day  - Day name
   */
  static isItemInTime(
    item: TimeSlotItem,
    categorySlot: TimeSlot | null | undefined,
    time: string,
    day: string,
  ): boolean {
    const effective = TimeSlotService.getEffectiveTimeSlot(item, categorySlot);
    return TimeSlotService.isInTime(effective, time, day);
  }

  /**
   * Check if a category is available now.
   */
  static isCategoryInTime(category: TimeSlotItem, time: string, day: string): boolean {
    return TimeSlotService.isInTime(category.time_slots ?? null, time, day);
  }

  // ── Validation helpers ────────────────────────────────────────────────

  /**
   * Validate HH:MM format.
   */
  static isValidTimeFormat(time: string): boolean {
    if (typeof time !== "string") {return false;}
    const regex = /^([01]\d|2[0-3]):([0-5]\d)$/;
    return regex.test(time);
  }

  /**
   * Validate days array.
   */
  static isValidDaysArray(days: unknown): boolean {
    if (!Array.isArray(days)) {return false;}
    const validDays = [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ];
    return days.every((d) => validDays.includes(d));
  }

  // ── Formatting ────────────────────────────────────────────────────────

  /**
   * Build a human-readable description for a time slot.
   */
  static formatTimeSlot(slot: TimeSlot): string {
    if (!slot) {return "Always available";}

    const parts: string[] = [];
    if (slot.name) {parts.push(slot.name);}
    if (slot.startTime && slot.endTime) {parts.push(`${slot.startTime} - ${slot.endTime}`);}
    if (slot.days && slot.days.length > 0 && slot.days.length < 7) {
      parts.push(TimeSlotService.formatDays(slot.days));
    }

    return parts.length > 0 ? parts.join(" | ") : "Always available";
  }

  // ── Populate messages (for public API responses) ──────────────────────

  static getPopulateMessage(slot: TimeSlot | null | undefined): string | null {
    if (!slot || !slot.isActive) {return null;}
    return `Available ${TimeSlotService.formatTimeSlot(slot)}`;
  }

  static getItemPopulateMessage(
    item: TimeSlotItem,
    categorySlot: TimeSlot | null | undefined,
  ): string | null {
    const effective = TimeSlotService.getEffectiveTimeSlot(item, categorySlot);
    return TimeSlotService.getPopulateMessage(effective);
  }

  static getCategoryPopulateMessage(category: TimeSlotItem): string | null {
    return TimeSlotService.getPopulateMessage(category.time_slots ?? null);
  }

  // ── Utility ───────────────────────────────────────────────────────────

  /**
   * Get day name from JS Date.
   */
  static getDayName(date: Date = new Date()): string {
    const days = [
      "Sunday",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ];
    return days[date.getDay()];
  }

  /**
   * Format days array into a compact string.
   */
  static formatDays(days: string[]): string {
    if (!days || days.length === 0) {return "Every day";}
    if (days.length === 7) {return "Every day";}

    const shortDays: Record<string, string> = {
      Monday: "Mon",
      Tuesday: "Tue",
      Wednesday: "Wed",
      Thursday: "Thu",
      Friday: "Fri",
      Saturday: "Sat",
      Sunday: "Sun",
    };

    return days.map((d) => shortDays[d] || d).join(", ");
  }

  /**
   * Convert "HH:MM" to total minutes.
   */
  static timeToMinutes(time: string): number {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  }

  /**
   * Calculate duration in minutes between two HH:MM times.
   */
  static calculateDuration(startTime: string, endTime: string): number {
    const start = TimeSlotService.timeToMinutes(startTime);
    const end = TimeSlotService.timeToMinutes(endTime);

    if (end >= start) {return end - start;}
    return 24 * 60 - start + end; // Overnight
  }

  /**
   * Check if two time slots overlap.
   */
  static doTimeSlotsOverlap(
    slot1: { startTime: string; endTime: string },
    slot2: { startTime: string; endTime: string },
  ): boolean {
    const s1Start = TimeSlotService.timeToMinutes(slot1.startTime);
    const s1End = TimeSlotService.timeToMinutes(slot1.endTime);
    const s2Start = TimeSlotService.timeToMinutes(slot2.startTime);
    const s2End = TimeSlotService.timeToMinutes(slot2.endTime);

    // Simple case: neither crosses midnight
    if (s1Start < s1End && s2Start < s2End) {
      return s1Start < s2End && s2Start < s1End;
    }

    // One or both cross midnight — always overlapping in simplified check
    return true;
  }
}

export { TimeSlotService };
