import type { Request, Response } from "express";

const express = require("express");
const router = express.Router();
const { authenticate } = require("../middleware/auth");
const { asyncHandler } = require("../utils/async-handler");
const { ValidationError, NotFoundError } = require("../lib/errors");
const { ComboModel } = require("../models");
const { ComboService, TimeSlotService } = require("../services");
const { getPrismaClient } = require("../lib");
const {
  validateComboData,
  validateComboItems,
  validateTimeSlotId,
} = require("../utils/combo-validators");
const { validateSubdomain } = require("../utils/category-utils");

// ============================================================================
// PUBLIC ROUTES
// ============================================================================

/**
 * Get public combos by subdomain
 * GET /api/combos/public/:subdomain
 */
router.get("/public/:subdomain", asyncHandler(async (req: Request, res: Response) => {
  const { subdomain } = req.params;

  const validation = validateSubdomain(subdomain);
  if (!validation.valid) {
    throw new ValidationError(validation.message);
  }

  const combos = await ComboModel.findPublicBySubdomain(validation.sanitized);
  const currentTime = new Date();

  const formattedCombos = combos.map((combo: any) =>
    ComboService.formatComboForPublic(combo, currentTime),
  );

  res.json({
    success: true,
    combos: formattedCombos,
  });
}));

// ============================================================================
// AUTHENTICATED ROUTES
// ============================================================================

/**
 * Create combo
 * POST /api/combos
 */
router.post("/", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const { items, ...comboData } = req.body;

  // Validate combo data
  const dataValidation = validateComboData(comboData, false);
  if (!dataValidation.valid) {
    throw new ValidationError(dataValidation.errors.join(", "));
  }

  // Validate items
  const itemsValidation = validateComboItems(items);
  if (!itemsValidation.valid) {
    throw new ValidationError(itemsValidation.message);
  }

  const prisma = getPrismaClient();

  // Check if name already exists
  const nameExists = await ComboModel.nameExists(
    dataValidation.data.name,
    (req as any).user.id,
  );
  if (nameExists) {
    throw new ValidationError("A combo with this name already exists");
  }

  // Validate items belong to user
  const itemsCheck = await ComboService.validateComboItems(
    itemsValidation.sanitized,
    (req as any).user.id,
    prisma,
  );
  if (!itemsCheck.valid) {
    throw new ValidationError(itemsCheck.message);
  }

  // Validate time slot if provided
  if (dataValidation.data.timeSlotId) {
    const timeSlot = await prisma.time_slots.findFirst({
      where: {
        id: dataValidation.data.timeSlotId,
        ownerId: (req as any).user.id,
      },
    });

    if (!timeSlot) {
      throw new NotFoundError("Time slot not found");
    }
  }

  // Create combo with items in a transaction
  const combo = await prisma.$transaction(async (tx: any) => {
    // Create combo
    const newCombo = await tx.combos.create({
      data: {
        ...dataValidation.data,
        ownerId: (req as any).user.id,
      },
    });

    // Add items
    await tx.combo_items.createMany({
      data: itemsValidation.sanitized.map((item: any) => ({
        comboId: newCombo.id,
        foodItemId: item.foodItemId,
        quantity: item.quantity,
      })),
    });

    // Fetch complete combo with relations
    return await tx.combos.findUnique({
      where: { id: newCombo.id },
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

  // Calculate original price
  const originalPrice = ComboService.calculateOriginalPrice(
    combo.combo_items,
  );

  // Update original price
  await prisma.combos.update({
    where: { id: combo.id },
    data: { originalPrice: originalPrice },
  });

  // Fetch updated combo
  const updatedCombo = await ComboModel.findById(combo.id);

  res.status(201).json({
    success: true,
    message: "Combo created successfully",
    combo: ComboService.formatComboForOwner(updatedCombo),
  });
}));

/**
 * List combos
 * GET /api/combos
 */
router.get("/", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const combos = await ComboModel.findByOwnerId((req as any).user.id);

  const formattedCombos = combos.map((combo: any) =>
    ComboService.formatComboForOwner(combo),
  );

  res.json({
    success: true,
    combos: formattedCombos,
  });
}));

/**
 * Get combo by ID
 * GET /api/combos/:id
 */
router.get("/:id", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const combo = await ComboModel.findByIdAndOwner(req.params.id, (req as any).user.id);

  if (!combo) {
    res.status(404).json({
      success: false,
      error: "Combo not found",
    });
    return;
  }

  res.json({
    success: true,
    combo: ComboService.formatComboForOwner(combo),
  });
}));

/**
 * Update combo
 * PUT /api/combos/:id
 */
router.put("/:id", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const updateData = req.body;

  // Check if combo exists
  const existingCombo = await ComboModel.findByIdAndOwner(id, (req as any).user.id);
  if (!existingCombo) {
    throw new NotFoundError("Combo not found");
  }

  // Validate update data
  const dataValidation = validateComboData(updateData, true);
  if (!dataValidation.valid) {
    throw new ValidationError(dataValidation.errors.join(", "));
  }

  // Check name uniqueness if name is being updated
  if (dataValidation.data.name) {
    const nameExists = await ComboModel.nameExists(
      dataValidation.data.name,
      (req as any).user.id,
      id,
    );
    if (nameExists) {
      throw new ValidationError("A combo with this name already exists");
    }
  }

  // Validate time slot if provided
  if (dataValidation.data.timeSlotId !== undefined) {
    if (dataValidation.data.timeSlotId) {
      const prisma = getPrismaClient();
      const timeSlot = await prisma.time_slots.findFirst({
        where: {
          id: dataValidation.data.timeSlotId,
          ownerId: (req as any).user.id,
        },
      });

      if (!timeSlot) {
        throw new NotFoundError("Time slot not found");
      }
    }
  }

  // Update combo
  const updatedCombo = await ComboModel.update(
    id,
    (req as any).user.id,
    dataValidation.data,
  );

  res.json({
    success: true,
    message: "Combo updated successfully",
    combo: ComboService.formatComboForOwner(updatedCombo),
  });
}));

/**
 * Delete combo
 * DELETE /api/combos/:id
 */
router.delete("/:id", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;

  // Check if combo exists
  const combo = await ComboModel.findByIdAndOwner(id, (req as any).user.id);
  if (!combo) {
    throw new NotFoundError("Combo not found");
  }

  await ComboModel.delete(id, (req as any).user.id);

  res.json({
    success: true,
    message: "Combo deleted successfully",
  });
}));

/**
 * Get combo assignments (items in combo)
 * GET /api/combos/:id/items
 */
router.get("/:id/items", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const combo = await ComboModel.findByIdAndOwner(req.params.id, (req as any).user.id);

  if (!combo) {
    res.status(404).json({
      success: false,
      error: "Combo not found",
    });
    return;
  }

  const items = combo.combo_items.map((item: any) => ({
    id: item.id,
    foodItemId: item.food_items.id,
    foodItemName: item.food_items.name,
    quantity: item.quantity,
    type: item.food_items.type,
    price: item.food_items.food_item_prices[0]
      ? item.food_items.food_item_prices[0].amount.toString()
      : "0.00",
  }));

  res.json({
    success: true,
    combo: {
      id: combo.id,
      name: combo.name,
    },
    items,
  });
}));

/**
 * Update combo items (replace all items)
 * PUT /api/combos/:id/items
 */
router.put("/:id/items", authenticate, asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { items } = req.body;

  // Check if combo exists
  const combo = await ComboModel.findByIdAndOwner(id, (req as any).user.id);
  if (!combo) {
    throw new NotFoundError("Combo not found");
  }

  // Validate items
  const itemsValidation = validateComboItems(items);
  if (!itemsValidation.valid) {
    throw new ValidationError(itemsValidation.message);
  }

  const prisma = getPrismaClient();

  // Validate items belong to user
  const itemsCheck = await ComboService.validateComboItems(
    itemsValidation.sanitized,
    (req as any).user.id,
    prisma,
  );
  if (!itemsCheck.valid) {
    throw new ValidationError(itemsCheck.message);
  }

  // Update items
  const updatedCombo = await ComboModel.updateItems(
    id,
    itemsValidation.sanitized,
  );

  // Recalculate original price
  const originalPrice = ComboService.calculateOriginalPrice(
    updatedCombo.combo_items,
  );
  await prisma.combos.update({
    where: { id },
    data: { originalPrice: originalPrice },
  });

  // Fetch updated combo
  const finalCombo = await ComboModel.findById(id);

  res.json({
    success: true,
    message: "Combo items updated successfully",
    combo: ComboService.formatComboForOwner(finalCombo),
  });
}));

module.exports = router;
