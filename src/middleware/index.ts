/**
 * Middleware Index - Re-exports all middleware modules
 */

const { authenticate, optionalAuth } = require("./auth");
const { ensureDbConnected } = require("./database");
const {
  BodySizeLimits,
  authBodyParser,
  menuBodyParser,
  defaultBodyParser,
  tinyBodyParser,
  withBodyLimit,
  bodySizeLimitErrorHandler,
  createBodyLimit,
} = require("./body-size-limits");
const {
  uploadSingle,
  uploadMultiple,
  handleMulterError,
} = require("./multer");
const { enforceCatalogOwnership } = require("./catalog-ownership");

module.exports = {
  authenticate,
  optionalAuth,
  ensureDbConnected,
  BodySizeLimits,
  authBodyParser,
  menuBodyParser,
  defaultBodyParser,
  tinyBodyParser,
  withBodyLimit,
  bodySizeLimitErrorHandler,
  createBodyLimit,
  uploadSingle,
  uploadMultiple,
  handleMulterError,
  enforceCatalogOwnership,
};
