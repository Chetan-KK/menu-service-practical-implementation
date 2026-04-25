/**
 * Time Slots API Routes
 *
 * Handles CRUD operations for time slots
 * Base URL: /api/time-slots
 *
 * All routes require authentication
 */

import type { Request, Response } from "express";

const express = require("express");
const router = express.Router();
const { authenticate } = require("../middleware/auth");
const { asyncHandler } = require("../utils/async-handler");
const { ValidationError, NotFoundError } = require("../lib/errors");
const { TimeSlotModel } = require("../models");
const { TimeSlotService } = require("../services");
const { validateTimeSlotData } = require("../utils/time-slot-validators");
const { getLogger } = require("../lib");
const logger = getLogger("time-slots");

const formatTimeSlotMutationPayload = (slot: any) => ({
  id: slot.id,
  name: slot.name,
  start_time: slot.startTime,
  end_time: slot.endTime,
  days: slot.days || [],
  is_active: slot.isActive,
  populate_message: slot.populateMessage || null,
  created_at: slot.createdAt,
  updated_at: slot.updatedAt,
});

// All routes require authentication
router.use(authenticate);

/**
 * GET /api/time-slots
 * Get all time slots for authenticated user
 */
router.get("/", asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as any).user.user_id;

  const timeSlots = await TimeSlotModel.findByOwnerId(userId);

  // Format response with assignment counts
  const formattedSlots = timeSlots.map((slot: any) => ({
    id: slot.id,
    name: slot.name,
    startTime: slot.startTime,
    endTime: slot.endTime,
    days: slot.days || [],
    daysFormatted: TimeSlotService.formatDays(slot.days),
    isActive: slot.isActive,
    populateMessage: slot.populateMessage || null,
    createdAt: slot.createdAt,
    updatedAt: slot.updatedAt,
    _assigned_to: {
      itemsCount: slot._count?.food_items || 0,
      categoriesCount: slot._count?.food_item_categories || 0,
    },
  }));

  res.json({
    success: true,
    time_slots: formattedSlots,
  });
}));

/**
 * GET /api/time-slots/:id
 * Get single time slot by ID
 */
router.get("/:id", asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as any).user.user_id;
  const { id } = req.params;

  const timeSlot = await TimeSlotModel.findByIdAndOwner(id, userId);

  if (!timeSlot) {
    res.status(404).json({
      success: false,
      error: "Time slot not found",
    });
    return;
  }

  res.json({
    success: true,
    time_slot: {
      id: timeSlot.id,
      name: timeSlot.name,
      startTime: timeSlot.startTime,
      endTime: timeSlot.endTime,
      days: timeSlot.days || [],
      daysFormatted: TimeSlotService.formatDays(timeSlot.days),
      isActive: timeSlot.isActive,
      populateMessage: timeSlot.populateMessage || null,
      createdAt: timeSlot.createdAt,
      updatedAt: timeSlot.updatedAt,
      _assigned_to: {
        itemsCount: timeSlot._count?.food_items || 0,
        categoriesCount: timeSlot._count?.food_item_categories || 0,
      },
    },
  });
}));

/**
 * POST /api/time-slots
 * Create a new time slot
 *
 * Body: {
 *   name: string,
 *   start_time: string (HH:MM),
 *   end_time: string (HH:MM),
 *   days: number[] (optional, 0-6),
 *   is_active: boolean (optional, defaults to true)
 * }
 */
router.post("/", asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as any).user.user_id;
  const { name, start_time, end_time, days, is_active, populate_message } =
    req.body;

  // Validate input
  const validation = validateTimeSlotData({
    name,
    startTime: start_time,
    endTime: end_time,
    days,
    isActive: is_active,
    populateMessage: populate_message,
  });

  if (!validation.valid) {
    throw new ValidationError(validation.errors.join(", "));
  }

  // Check if name already exists
  const nameExists = await TimeSlotModel.nameExists(
    validation.sanitized.name,
    userId,
  );
  if (nameExists) {
    throw new ValidationError("A time slot with this name already exists");
  }

  // Create time slot
  const crypto = require("crypto");
  const timeSlot = await TimeSlotModel.create({
    id: crypto.randomUUID(),
    ...validation.sanitized,
    ownerId: userId,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  logger.info(`[TimeSlots] Created: ${timeSlot.id} by user ${userId}`);

  res.status(201).json({
    success: true,
    message: "Time slot created successfully",
    time_slot: formatTimeSlotMutationPayload(timeSlot),
  });
}));

/**
 * PUT /api/time-slots/:id
 * Update a time slot
 *
 * Body: {
 *   name?: string,
 *   start_time?: string (HH:MM),
 *   end_time?: string (HH:MM),
 *   days?: number[],
 *   is_active?: boolean
 * }
 */
router.put("/:id", asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as any).user.user_id;
  const { id } = req.params;
  const { name, start_time, end_time, days, is_active, populate_message } =
    req.body;

  // Check if time slot exists and belongs to user
  const existingSlot = await TimeSlotModel.findByIdAndOwner(id, userId);
  if (!existingSlot) {
    throw new NotFoundError("Time slot not found");
  }

  // Validate input
  const validation = validateTimeSlotData(
    {
      name,
      startTime: start_time,
      endTime: end_time,
      days,
      isActive: is_active,
      populateMessage: populate_message,
    },
    true, // isUpdate
  );

  if (!validation.valid) {
    throw new ValidationError(validation.errors.join(", "));
  }

  // Check if new name conflicts with existing
  if (validation.sanitized.name) {
    const nameExists = await TimeSlotModel.nameExists(
      validation.sanitized.name,
      userId,
      id, // Exclude current slot from check
    );
    if (nameExists) {
      throw new ValidationError("A time slot with this name already exists");
    }
  }

  // Update time slot
  const updatedSlot = await TimeSlotModel.update(id, validation.sanitized);

  logger.info(`[TimeSlots] Updated: ${id} by user ${userId}`);

  res.json({
    success: true,
    message: "Time slot updated successfully",
    time_slot: formatTimeSlotMutationPayload(updatedSlot),
  });
}));

/**
 * DELETE /api/time-slots/:id
 * Delete a time slot
 * Note: This will set time_slot_id to NULL for all items/categories using this slot
 */
router.delete("/:id", asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as any).user.user_id;
  const { id } = req.params;

  // Check if time slot exists and belongs to user
  const deletedSlot = await TimeSlotModel.deleteOne(id, userId);

  if (!deletedSlot) {
    throw new NotFoundError("Time slot not found");
  }

  logger.info(`[TimeSlots] Deleted: ${id} by user ${userId}`);

  res.json({
    success: true,
    message: "Time slot deleted successfully",
  });
}));

/**
 * GET /api/time-slots/:id/assignments
 * Get items and categories assigned to this time slot
 */
router.get("/:id/assignments", asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as any).user.user_id;
  const { id } = req.params;

  // Check if time slot exists and belongs to user
  const timeSlot = await TimeSlotModel.findByIdAndOwner(id, userId);
  if (!timeSlot) {
    res.status(404).json({
      success: false,
      error: "Time slot not found",
    });
    return;
  }

  // Get detailed assignments
  const assignments = await TimeSlotModel.findByIdWithAssignments(id);

  res.json({
    success: true,
    time_slot: {
      id: assignments.id,
      name: assignments.name,
    },
    assignments: {
      items: assignments.food_items || [],
      categories: assignments.food_item_categories || [],
    },
  });
}));

module.exports = router;
