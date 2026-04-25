/**
 * Settings API Routes
 *
 * Consolidated endpoint for all menu-related user settings:
 * - Show Add Items toggle
 * - Takeaway toggle
 * - Dangerous operations (data reset, account deletion)
 *
 * Base URL: /api/settings
 *
 * All routes require authentication
 */

const express = require("express");
const router = express.Router();
const { authenticate } = require("../../middleware/auth");

// Import sub-routers
const profileRouter = require("./profile");
const contactRouter = require("./contact");
const visibilityRouter = require("./visibility");
const subdomainRouter = require("./subdomain");
const showAddItemsRouter = require("./show-add-items");
const takeawayRouter = require("./takeaway");
const dangerRouter = require("./danger");

// All settings routes require authentication
router.use(authenticate);

// Mount sub-routers
router.use("/profile", profileRouter);
router.use("/contact", contactRouter);
router.use("/visibility", visibilityRouter);
router.use("/subdomain", subdomainRouter);
router.use("/show-add-items", showAddItemsRouter);
router.use("/takeaway", takeawayRouter);
router.use("/danger", dangerRouter);

module.exports = router;

export {};
