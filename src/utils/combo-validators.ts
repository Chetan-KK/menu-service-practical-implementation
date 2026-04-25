/**
 * Combo Validators
 */

interface ValidResult {
  valid: true;
  sanitized: unknown;
}

interface InvalidResult {
  valid: false;
  message: string;
}

type ValidationResult = ValidResult | InvalidResult;

/**
 * Validate combo name
 */
function validateComboName(name: unknown): ValidationResult {
  if (!name || typeof name !== "string") {
    return { valid: false, message: "Combo name is required" };
  }

  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return { valid: false, message: "Combo name cannot be empty" };
  }

  if (trimmed.length > 100) {
    return { valid: false, message: "Combo name must be 100 characters or less" };
  }

  return { valid: true, sanitized: trimmed };
}

/**
 * Validate combo description
 */
function validateDescription(description: unknown): ValidationResult {
  if (!description) {
    return { valid: true, sanitized: null };
  }

  if (typeof description !== "string") {
    return { valid: false, message: "Description must be a string" };
  }

  const trimmed = description.trim();
  if (trimmed.length > 500) {
    return { valid: false, message: "Description must be 500 characters or less" };
  }

  return { valid: true, sanitized: trimmed || null };
}

/**
 * Validate combo price
 */
function validatePrice(price: unknown): ValidationResult {
  if (price === undefined || price === null) {
    return { valid: false, message: "Price is required" };
  }

  const numPrice = parseFloat(String(price));
  if (isNaN(numPrice)) {
    return { valid: false, message: "Price must be a valid number" };
  }

  if (numPrice < 0) {
    return { valid: false, message: "Price cannot be negative" };
  }

  if (numPrice > 999999.99) {
    return { valid: false, message: "Price cannot exceed 999999.99" };
  }

  return { valid: true, sanitized: parseFloat(numPrice.toFixed(2)) };
}

/**
 * Validate image URL
 */
function validateImageUrl(url: unknown): ValidationResult {
  if (!url) {
    return { valid: true, sanitized: null };
  }

  if (typeof url !== "string") {
    return { valid: false, message: "Image URL must be a string" };
  }

  const trimmed = url.trim();
  if (trimmed.length > 2048) {
    return { valid: false, message: "Image URL is too long" };
  }

  try {
    new URL(trimmed);
    return { valid: true, sanitized: trimmed };
  } catch {
    return { valid: false, message: "Invalid image URL format" };
  }
}

/**
 * Validate priority
 */
function validatePriority(priority: unknown): ValidationResult {
  if (priority === undefined || priority === null) {
    return { valid: true, sanitized: 100 };
  }

  const numPriority = parseInt(String(priority));
  if (isNaN(numPriority)) {
    return { valid: false, message: "Priority must be a number" };
  }

  if (numPriority < 0 || numPriority > 9999) {
    return { valid: false, message: "Priority must be between 0 and 9999" };
  }

  return { valid: true, sanitized: numPriority };
}

/**
 * Validate is_active flag
 */
function validateIsActive(isActive: unknown): ValidationResult {
  if (isActive === undefined || isActive === null) {
    return { valid: true, sanitized: true };
  }

  if (typeof isActive !== "boolean") {
    return { valid: false, message: "isActive must be a boolean" };
  }

  return { valid: true, sanitized: isActive };
}

/**
 * Validate time_slot_id
 */
function validateTimeSlotId(timeSlotId: unknown): ValidationResult {
  if (!timeSlotId) {
    return { valid: true, sanitized: null };
  }

  if (typeof timeSlotId !== "string") {
    return { valid: false, message: "timeSlotId must be a string" };
  }

  const trimmed = timeSlotId.trim();
  if (trimmed.length === 0) {
    return { valid: true, sanitized: null };
  }

  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(trimmed)) {
    return { valid: false, message: "Invalid timeSlotId format" };
  }

  return { valid: true, sanitized: trimmed };
}

interface ComboItem {
  foodItemId: string;
  quantity?: number;
}

/**
 * Validate combo items array
 */
function validateComboItems(items: unknown): ValidationResult {
  if (!items || !Array.isArray(items)) {
    return { valid: false, message: "Items must be an array" };
  }

  if (items.length === 0) {
    return { valid: false, message: "At least one item is required" };
  }

  if (items.length > 50) {
    return { valid: false, message: "Cannot add more than 50 items to a combo" };
  }

  const sanitizedItems: { foodItemId: string; quantity: number }[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < items.length; i++) {
    const item = items[i] as ComboItem;

    if (!item.foodItemId || typeof item.foodItemId !== "string") {
      return { valid: false, message: `Item ${i + 1}: foodItemId is required` };
    }

    if (seenIds.has(item.foodItemId)) {
      return { valid: false, message: "Duplicate items are not allowed" };
    }
    seenIds.add(item.foodItemId);

    const quantity = item.quantity || 1;
    const numQuantity = parseInt(String(quantity));
    if (isNaN(numQuantity) || numQuantity < 1 || numQuantity > 99) {
      return {
        valid: false,
        message: `Item ${i + 1}: quantity must be between 1 and 99`,
      };
    }

    sanitizedItems.push({
      foodItemId: item.foodItemId.trim(),
      quantity: numQuantity,
    });
  }

  return { valid: true, sanitized: sanitizedItems };
}

interface ComboData {
  name?: string;
  description?: unknown;
  price?: unknown;
  imageUrl?: unknown;
  priority?: unknown;
  isActive?: unknown;
  timeSlotId?: unknown;
}

/**
 * Validate complete combo data for create/update
 */
function validateComboData(
  data: ComboData,
  isUpdate = false
): { valid: boolean; errors?: string[]; data?: Record<string, unknown> } {
  const errors: string[] = [];
  const sanitized: Record<string, unknown> = {};

  if (!isUpdate || data.name !== undefined) {
    const nameValidation = validateComboName(data.name);
    if (!nameValidation.valid) {
      errors.push((nameValidation as InvalidResult).message);
    } else {
      sanitized.name = (nameValidation as ValidResult).sanitized;
    }
  }

  if (data.description !== undefined) {
    const descValidation = validateDescription(data.description);
    if (!descValidation.valid) {
      errors.push((descValidation as InvalidResult).message);
    } else {
      sanitized.description = (descValidation as ValidResult).sanitized;
    }
  }

  if (!isUpdate || data.price !== undefined) {
    const priceValidation = validatePrice(data.price);
    if (!priceValidation.valid) {
      errors.push((priceValidation as InvalidResult).message);
    } else {
      sanitized.price = (priceValidation as ValidResult).sanitized;
    }
  }

  if (data.imageUrl !== undefined) {
    const urlValidation = validateImageUrl(data.imageUrl);
    if (!urlValidation.valid) {
      errors.push((urlValidation as InvalidResult).message);
    } else {
      sanitized.imageUrl = (urlValidation as ValidResult).sanitized;
    }
  }

  if (data.priority !== undefined) {
    const priorityValidation = validatePriority(data.priority);
    if (!priorityValidation.valid) {
      errors.push((priorityValidation as InvalidResult).message);
    } else {
      sanitized.priority = (priorityValidation as ValidResult).sanitized;
    }
  }

  if (data.isActive !== undefined) {
    const activeValidation = validateIsActive(data.isActive);
    if (!activeValidation.valid) {
      errors.push((activeValidation as InvalidResult).message);
    } else {
      sanitized.isActive = (activeValidation as ValidResult).sanitized;
    }
  }

  if (data.timeSlotId !== undefined) {
    const timeSlotValidation = validateTimeSlotId(data.timeSlotId);
    if (!timeSlotValidation.valid) {
      errors.push((timeSlotValidation as InvalidResult).message);
    } else {
      sanitized.timeSlotId = (timeSlotValidation as ValidResult).sanitized;
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, data: sanitized };
}

export {
  validateComboName,
  validateDescription,
  validatePrice,
  validateImageUrl,
  validatePriority,
  validateIsActive,
  validateTimeSlotId,
  validateComboItems,
  validateComboData,
};
