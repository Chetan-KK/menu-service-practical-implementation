/**
 * Utils Index
 *
 * Re-exports all utility modules for the menus-backend microservice
 */

const foodItemValidators = require("./food-item-validators");
const categoryUtils = require("./category-utils");
const prismaUtils = require("./prisma-utils");
const authUtils = require("./auth-utils");
const authValidators = require("./auth-validators");
const userValidators = require("./user-validators");
const profileValidators = require("./profile-validators");
const sanitizers = require("./sanitizers");
const pagination = require("./pagination");
const userRateLimiters = require("./user-rate-limiters");
const subdomainRateLimiters = require("./subdomain.rate-limiters");
const caseTransform = require("./case-transform");
const asyncHandlerModule = require("./async-handler");
const responseHelpers = require("./response");

module.exports = {
  ...foodItemValidators,
  ...categoryUtils,
  ...prismaUtils,
  ...authUtils,
  ...authValidators,
  ...userValidators,
  ...profileValidators,
  ...sanitizers,
  ...pagination,
  ...userRateLimiters,
  ...subdomainRateLimiters,
  ...caseTransform,
  ...asyncHandlerModule,
  ...responseHelpers,
};

export {};
