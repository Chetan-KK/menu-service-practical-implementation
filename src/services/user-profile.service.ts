/**
 * UserProfileService - Business logic for user profile operations
 *
 * Handles full profile CRUD and individual field get/update/clear.
 * Uses upsert pattern so profiles are auto-created on first field update.
 *
 * Singleton via `getUserProfileService()`.
 */

import { getPrismaClient, getLogger } from "../lib";
import { NotFoundError, ValidationError } from "../lib/errors";

const logger = getLogger("user-profile-service");

interface ProfileCreateData {
  hotelName?: string | null;
  address?: string | null;
  aboutUs?: string | null;
  googlemaplink?: string | null;
  businessType?: string | null;
  cuisineTypes?: string[];
  priceRange?: string | null;
  businessSize?: string | null;
  [key: string]: unknown;
}

class UserProfileService {
  private prisma: any;

  constructor() {
    this.prisma = getPrismaClient();
  }

  /**
   * Get the full merged profile (user + user_profiles + user_contacts).
   */
  async getFullProfile(userId: string): Promise<{ profile: Record<string, unknown> }> {
    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      include: {
        user_profiles: true,
        user_contacts: true,
      },
    });

    if (!user) {
      throw new NotFoundError("User not found");
    }

    return {
      profile: {
        id: user.id,
        email: user.email,
        name: user.name,
        subdomain: user.subdomain,
        hotelName: user.user_profiles?.hotelName || "",
        address: user.user_profiles?.address || "",
        aboutUs: user.user_profiles?.aboutUs || "",
        googlemaplink: user.user_profiles?.googlemaplink || "",
        businessType: user.user_profiles?.businessType || null,
        cuisineTypes: user.user_profiles?.cuisineTypes || [],
        priceRange: user.user_profiles?.priceRange || null,
        businessSize: user.user_profiles?.businessSize || null,
        showAddItems: user.user_profiles?.showAddItems ?? true,
        isTakeaway: user.user_profiles?.isTakeaway ?? false,
        phoneNumber: user.user_contacts?.phoneNumber || "",
        whatsappNumber: user.user_contacts?.whatsappNumber || "",
        instagramLink: user.user_contacts?.instagramLink || "",
        showPhoneNumber: user.user_contacts?.showPhoneNumber ?? true,
        showWhatsappNumber: user.user_contacts?.showWhatsappNumber ?? true,
        createdAt: user.createdAt,
        updatedAt: user.user_profiles?.updatedAt || user.updatedAt,
      },
    };
  }

  /**
   * Create a new profile.
   */
  async createProfile(
    userId: string,
    data: ProfileCreateData,
  ): Promise<{ profile: Record<string, unknown> }> {

    const existing = await this.prisma.user_profiles.findUnique({
      where: { userId },
    });

    if (existing) {
      throw new ValidationError("Profile already exists. Use PUT to update.");
    }

    const profile = await this.prisma.user_profiles.create({
      data: {
        id: userId,
        userId,
        hotelName: data.hotelName || null,
        address: data.address || null,
        aboutUs: data.aboutUs || null,
        googlemaplink: data.googlemaplink || null,
        businessType: data.businessType || null,
        cuisineTypes: data.cuisineTypes || [],
        priceRange: data.priceRange || null,
        businessSize: data.businessSize || null,
        updatedAt: new Date(),
      },
    });

    logger.info(`Profile created for user ${userId}`);
    return { profile };
  }

  /**
   * Update (upsert) profile with partial data.
   */
  async updateProfile(
    userId: string,
    updateData: Record<string, unknown>,
  ): Promise<{ profile: Record<string, unknown> }> {
    const data = { ...updateData, updatedAt: new Date() };

    const profile = await this.prisma.user_profiles.upsert({
      where: { userId },
      update: data,
      create: { id: userId, userId, ...data },
    });

    logger.info(`Profile updated for user ${userId}`);
    return { profile };
  }

  /**
   * Delete a profile.
   */
  async deleteProfile(userId: string): Promise<void> {
    await this.prisma.user_profiles
      .delete({ where: { userId } })
      .catch(() => {});

    logger.info(`Profile deleted for user ${userId}`);
  }

  /**
   * Get a single field from the profile.
   */
  async getField(userId: string, dbField: string, defaultValue: unknown): Promise<unknown> {
    const profile = await this.prisma.user_profiles.findUnique({
      where: { userId },
      select: { [dbField]: true },
    });

    return profile?.[dbField] ?? defaultValue;
  }

  /**
   * Update a single field (upsert).
   */
  async updateField(userId: string, dbField: string, value: unknown): Promise<void> {
    await this.prisma.user_profiles.upsert({
      where: { userId },
      update: { [dbField]: value, updatedAt: new Date() },
      create: {
        id: userId,
        userId,
        [dbField]: value,
        updatedAt: new Date(),
      },
    });

    logger.info(`Field '${dbField}' updated for user ${userId}`);
  }

  /**
   * Clear a single field to its default value (upsert).
   */
  async clearField(userId: string, dbField: string, defaultValue: unknown): Promise<void> {
    await this.prisma.user_profiles.upsert({
      where: { userId },
      update: { [dbField]: defaultValue, updatedAt: new Date() },
      create: {
        id: userId,
        userId,
        [dbField]: defaultValue,
        updatedAt: new Date(),
      },
    });

    logger.info(`Field '${dbField}' cleared for user ${userId}`);
  }
}

// Singleton
let instance: UserProfileService | undefined;
function getUserProfileService(): UserProfileService {
  if (!instance) {
    instance = new UserProfileService();
  }
  return instance;
}

export { UserProfileService, getUserProfileService };
