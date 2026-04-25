/**
 * Time Slot Validators
 *
 * Validation utilities for time slot data
 */

import { TimeSlotService } from "../services";

interface ValidationResult {
  valid: boolean;
  message?: string;
  sanitized?: unknown;
}

/**
 * Validate time slot name
 */
function validateTimeSlotName(name: unknown): ValidationResult {
  if (!name || typeof name !== "string") {
    return {
      valid: false,
      message: "Time slot name is required and must be a string",
    };
  }

  const trimmedName = name.trim();

  if (trimmedName.length === 0) {
    return { valid: false, message: "Time slot name cannot be empty" };
  }

  if (trimmedName.length > 100) {
    return {
      valid: false,
      message: "Time slot name must be less than 100 characters",
    };
  }

  const sanitized = trimmedName.replace(/[^\w\s\-()]/g, "");

  return { valid: true, sanitized };
}

/**
 * Validate time format (HH:MM)
 */
function validateTime(time: unknown, fieldName = "Time"): ValidationResult {
  if (!time || typeof time !== "string") {
    return {
      valid: false,
      message: `${fieldName} is required and must be a string in HH:MM format`,
    };
  }

  if (!TimeSlotService.isValidTimeFormat(time)) {
    return {
      valid: false,
      message: `${fieldName} must be in HH:MM format (24-hour, e.g., "08:00" or "23:30")`,
    };
  }

  return { valid: true, sanitized: time.trim() };
}

/**
 * Validate days array
 */
function validateDays(days: unknown): ValidationResult {
  if (days === null || days === undefined) {
    return { valid: true, sanitized: [] };
  }

  if (!Array.isArray(days)) {
    return {
      valid: false,
      message: "Days must be an array of numbers (0-6, where 0=Sunday)",
    };
  }

  if (days.length === 0) {
    return { valid: true, sanitized: [] };
  }

  const invalidDays = days.filter(
    (day: unknown) =>
      !Number.isInteger(day as number) ||
      (day as number) < 0 ||
      (day as number) > 6
  );
  if (invalidDays.length > 0) {
    return {
      valid: false,
      message: "Days must be integers between 0 (Sunday) and 6 (Saturday)",
    };
  }

  const sanitized = [...new Set(days as number[])].sort(
    (a: number, b: number) => a - b
  );

  return { valid: true, sanitized };
}

interface TimeSlotData {
  name?: unknown;
  startTime?: unknown;
  endTime?: unknown;
  days?: unknown;
  isActive?: unknown;
  populateMessage?: unknown;
}

interface TimeSlotValidationResult {
  valid: boolean;
  errors: string[];
  sanitized: Record<string, unknown> | null;
}

/**
 * Validate complete time slot data
 */
function validateTimeSlotData(
  data: TimeSlotData,
  isUpdate = false
): TimeSlotValidationResult {
  const errors: string[] = [];
  const sanitized: Record<string, unknown> = {};

  if (data.name !== undefined || !isUpdate) {
    const nameValidation = validateTimeSlotName(data.name);
    if (!nameValidation.valid) {
      errors.push(nameValidation.message!);
    } else {
      sanitized.name = nameValidation.sanitized;
    }
  }

  if (data.startTime !== undefined || !isUpdate) {
    const startTimeValidation = validateTime(data.startTime, "Start time");
    if (!startTimeValidation.valid) {
      errors.push(startTimeValidation.message!);
    } else {
      sanitized.startTime = startTimeValidation.sanitized;
    }
  }

  if (data.endTime !== undefined || !isUpdate) {
    const endTimeValidation = validateTime(data.endTime, "End time");
    if (!endTimeValidation.valid) {
      errors.push(endTimeValidation.message!);
    } else {
      sanitized.endTime = endTimeValidation.sanitized;
    }
  }

  if (sanitized.startTime && sanitized.endTime) {
    if (sanitized.startTime === sanitized.endTime) {
      errors.push("Start time and end time cannot be the same");
    }
  }

  if (data.days !== undefined) {
    const daysValidation = validateDays(data.days);
    if (!daysValidation.valid) {
      errors.push(daysValidation.message!);
    } else {
      sanitized.days = daysValidation.sanitized;
    }
  }

  if (data.isActive !== undefined) {
    if (typeof data.isActive !== "boolean") {
      errors.push("isActive must be a boolean");
    } else {
      sanitized.isActive = data.isActive;
    }
  }

  if (data.populateMessage !== undefined) {
    if (data.populateMessage === null) {
      sanitized.populateMessage = null;
    } else if (typeof data.populateMessage !== "string") {
      errors.push("populateMessage must be a string or null");
    } else {
      const trimmed = (data.populateMessage as string).trim();
      if (trimmed.length > 500) {
        errors.push("populateMessage must be 500 characters or fewer");
      } else {
        sanitized.populateMessage = trimmed.length > 0 ? trimmed : null;
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized: errors.length === 0 ? sanitized : null,
  };
}

/**
 * Sanitize error messages for client
 */
function sanitizeErrorMessage(error: Error | null | undefined): string {
  const message = error?.message || "An unexpected error occurred";

  return message
    .replace(/\/.*\//g, "[PATH]")
    .replace(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g, "[IP]")
    .substring(0, 500);
}

export {
  validateTimeSlotName,
  validateTime,
  validateDays,
  validateTimeSlotData,
  sanitizeErrorMessage,
};
