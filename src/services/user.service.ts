/**
 * UserService - Business logic for user account operations
 *
 * Handles subdomain management, contact info, visibility settings,
 * address management, hotel info, and data reset.
 *
 * Singleton via `getUserService()`.
 */

const { randomUUID } = require("crypto");
import { getPrismaClient, getLogger } from "../lib";
import { ValidationError, NotFoundError } from "../lib/errors";

const logger = getLogger("user-service");

interface ContactInfoUpdate {
  phoneNumber?: string;
  whatsappNumber?: string;
  instagramLink?: string;
  hotelName?: string;
  address?: string;
}

interface VisibilityUpdate {
  showPhoneNumber?: boolean;
  showWhatsappNumber?: boolean;
}

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const SUBDOMAIN_CACHE_TTL_MS = 15_000;
const HOTEL_INFO_CACHE_TTL_MS = 30_000;

function throwUsersOwnershipError(methodName: string): never {
  const error = new ValidationError(
    `Users ownership enforced: ${methodName} is disabled in menu service. Use core service users endpoints.`
  ) as ValidationError & { code?: string };
  error.code = "USERS_OWNERSHIP_ENFORCED";
  throw error;
}

class UserService {
  private prisma: any;
  private subdomainExistsCache: Map<string, CacheEntry<{ exists: boolean; subdomain: string }>>;
  private hotelInfoCache: Map<string, CacheEntry<Record<string, unknown>>>;

  constructor() {
    this.prisma = getPrismaClient();
    this.subdomainExistsCache = new Map();
    this.hotelInfoCache = new Map();
  }

  private getFromCache<T>(cache: Map<string, CacheEntry<T>>, key: string): T | null {
    const hit = cache.get(key);
    if (!hit) {
      return null;
    }

    if (Date.now() > hit.expiresAt) {
      cache.delete(key);
      return null;
    }

    return hit.value;
  }

  private setCache<T>(
    cache: Map<string, CacheEntry<T>>,
    key: string,
    value: T,
    ttlMs: number,
  ): void {
    cache.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  private clearPublicCaches(subdomain?: string | null): void {
    if (subdomain) {
      this.subdomainExistsCache.delete(subdomain);
      this.hotelInfoCache.delete(subdomain);
    }
  }

  private async withPoolRetry<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error: any) {
      if (error?.code === "P2024") {
        await new Promise((resolve) => setTimeout(resolve, 100));
        return await operation();
      }
      throw error;
    }
  }

  // ── Public ────────────────────────────────────────────────────────────

  /**
   * Check if a subdomain is already taken.
   */
  async checkSubdomain(subdomain: string): Promise<{ exists: boolean; subdomain: string }> {
    const cached = this.getFromCache(this.subdomainExistsCache, subdomain);
    if (cached) {
      return cached;
    }

    const user: any = await this.withPoolRetry<any>(() => this.prisma.users.findUnique({
      where: { subdomain },
      select: { id: true },
    }));

    const result = { exists: user !== null, subdomain };
    this.setCache(this.subdomainExistsCache, subdomain, result, SUBDOMAIN_CACHE_TTL_MS);
    return result;
  }

  /**
   * Get public hotel info by subdomain (respects visibility settings).
   */
  async getHotelInfoPublic(subdomain: string): Promise<Record<string, unknown>> {
    const cached = this.getFromCache(this.hotelInfoCache, subdomain);
    if (cached) {
      return cached;
    }

    const user: any = await this.withPoolRetry<any>(() => this.prisma.users.findUnique({
      where: { subdomain },
      select: {
        subdomain: true,
        user_profiles: {
          select: {
            hotelName: true,
            address: true,
            aboutUs: true,
            googlemaplink: true,
            showAddItems: true,
            isTakeaway: true,
          },
        },
        user_contacts: {
          select: {
            instagramLink: true,
            showPhoneNumber: true,
            phoneNumber: true,
            showWhatsappNumber: true,
            whatsappNumber: true,
          },
        },
      },
    }));


    if (!user) {throw new NotFoundError("Hotel not found");}

    const response: Record<string, unknown> = {
      hotelName: user.user_profiles?.hotelName || "",
      hotel_name: user.user_profiles?.hotelName || "", // api-service parity
      subdomain: user.subdomain,
      address: user.user_profiles?.address || "",
      aboutUs: user.user_profiles?.aboutUs || "",
      about_us: user.user_profiles?.aboutUs || "", // api-service parity
      googlemaplink: user.user_profiles?.googlemaplink || "",
      instagramLink: user.user_contacts?.instagramLink || "",
      instagram_link: user.user_contacts?.instagramLink || "", // api-service parity
      showAddItems: user.user_profiles?.showAddItems ?? true,
      show_add_items: user.user_profiles?.showAddItems ?? true, // api-service parity
      isTakeaway: user.user_profiles?.isTakeaway ?? false,
      is_takeaway: user.user_profiles?.isTakeaway ?? false, // api-service parity
    };

    if (user.user_contacts?.showPhoneNumber && user.user_contacts?.phoneNumber) {
      response.phoneNumber = user.user_contacts.phoneNumber;
      response.phone_number = user.user_contacts.phoneNumber; // api-service parity
    }
    if (user.user_contacts?.showWhatsappNumber && user.user_contacts?.whatsappNumber) {
      response.whatsappNumber = user.user_contacts.whatsappNumber;
      response.whatsapp_number = user.user_contacts.whatsappNumber; // api-service parity
    }

    this.setCache(this.hotelInfoCache, subdomain, response, HOTEL_INFO_CACHE_TTL_MS);
    return response;
  }

  // ── Subdomain ─────────────────────────────────────────────────────────

  /**
   * Update user subdomain + optional hotel name.
   */
  async updateSubdomain(
    userId: string,
    subdomain: string,
    hotelName?: string,
  ): Promise<Record<string, unknown>> {
    const current = await this.prisma.users.findUnique({
      where: { id: userId },
      select: { subdomain: true },
    });

    // Check if taken by someone else
    const existing = await this.prisma.users.findFirst({
      where: { subdomain, id: { not: userId } },
    });
    if (existing) {throw new ValidationError("Subdomain is already taken");}

    throwUsersOwnershipError("UserService.updateSubdomain");

    if (hotelName) {
      await this.prisma.user_profiles.upsert({
        where: { userId },
        update: { hotelName, updatedAt: new Date() },
        create: { id: userId, userId, hotelName, updatedAt: new Date() },
      });
    }

    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      include: { user_profiles: true, user_contacts: true },
    });

    logger.info(`Subdomain updated for user ${userId}: ${subdomain}`);

    this.clearPublicCaches(current?.subdomain);
    this.clearPublicCaches(subdomain);

    return {
      id: user.id,
      email: user.email,
      subdomain: user.subdomain,
      hotelName: user.user_profiles?.hotelName || "",
    };
  }

  // ── Contact Info ──────────────────────────────────────────────────────

  /**
   * Get contact info for the authenticated user.
   */
  async getContactInfo(userId: string): Promise<Record<string, unknown>> {
    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      include: { user_profiles: true, user_contacts: true },
    });

    if (!user) {throw new NotFoundError("User not found");}

    return {
      contactInfo: {
        phoneNumber: user.user_contacts?.phoneNumber || "",
        whatsappNumber: user.user_contacts?.whatsappNumber || "",
        instagramLink: user.user_contacts?.instagramLink || "",
        hotelName: user.user_profiles?.hotelName || "",
        address: user.user_profiles?.address || "",
      },
      visibilitySettings: {
        showPhoneNumber: user.user_contacts?.showPhoneNumber ?? true,
        showWhatsappNumber: user.user_contacts?.showWhatsappNumber ?? true,
      },
    };
  }

  /**
   * Update contact info (contacts + profile).
   */
  async updateContactInfo(
    userId: string,
    { phoneNumber, whatsappNumber, instagramLink, hotelName, address }: ContactInfoUpdate,
  ): Promise<Record<string, unknown>> {
    // Update contacts
    const contactData: Record<string, unknown> = {};
    if (phoneNumber !== undefined) {contactData.phoneNumber = phoneNumber.trim();}
    if (whatsappNumber !== undefined) {contactData.whatsappNumber = whatsappNumber.trim();}
    if (instagramLink !== undefined) {contactData.instagramLink = instagramLink.trim();}

    if (Object.keys(contactData).length > 0) {
      await this.prisma.user_contacts.upsert({
        where: { userId },
        update: { ...contactData, updatedAt: new Date() },
        create: { id: randomUUID(), userId, ...contactData, updatedAt: new Date() },
      });
    }

    // Update profile
    const profileData: Record<string, unknown> = {};
    if (hotelName !== undefined) {profileData.hotelName = hotelName.trim();}
    if (address !== undefined) {profileData.address = address.trim();}

    if (Object.keys(profileData).length > 0) {
      await this.prisma.user_profiles.upsert({
        where: { userId },
        update: { ...profileData, updatedAt: new Date() },
        create: { id: userId, userId, ...profileData, updatedAt: new Date() },
      });
    }

    // Fetch updated
    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      include: { user_profiles: true, user_contacts: true },
    });

    logger.info(`Contact info updated for user ${userId}`);

    this.clearPublicCaches(user?.subdomain);

    return {
      phoneNumber: user.user_contacts?.phoneNumber || "",
      whatsappNumber: user.user_contacts?.whatsappNumber || "",
      instagramLink: user.user_contacts?.instagramLink || "",
      hotelName: user.user_profiles?.hotelName || "",
      address: user.user_profiles?.address || "",
    };
  }

  // ── Visibility ────────────────────────────────────────────────────────

  /**
   * Get visibility settings.
   */
  async getVisibilitySettings(userId: string): Promise<Record<string, boolean>> {
    const contacts = await this.prisma.user_contacts.findUnique({
      where: { userId },
    });

    return {
      showPhoneNumber: contacts?.showPhoneNumber ?? true,
      showWhatsappNumber: contacts?.showWhatsappNumber ?? true,
    };
  }

  /**
   * Update visibility settings.
   */
  async updateVisibilitySettings(
    userId: string,
    { showPhoneNumber, showWhatsappNumber }: VisibilityUpdate,
  ): Promise<Record<string, boolean>> {
    const updateData: Record<string, unknown> = {};
    if (showPhoneNumber !== undefined) {updateData.showPhoneNumber = Boolean(showPhoneNumber);}
    if (showWhatsappNumber !== undefined) {updateData.showWhatsappNumber = Boolean(showWhatsappNumber);}

    await this.prisma.user_contacts.upsert({
      where: { userId },
      update: { ...updateData, updatedAt: new Date() },
      create: { id: randomUUID(), userId, ...updateData, updatedAt: new Date() },
    });

    const contacts = await this.prisma.user_contacts.findUnique({
      where: { userId },
    });

    logger.info(`Visibility settings updated for user ${userId}`);

    return {
      showPhoneNumber: contacts?.showPhoneNumber ?? true,
      showWhatsappNumber: contacts?.showWhatsappNumber ?? true,
    };
  }

  // ── Address ───────────────────────────────────────────────────────────

  async getAddress(userId: string): Promise<string> {
    const profile = await this.prisma.user_profiles.findUnique({
      where: { userId },
    });
    return profile?.address || "";
  }

  async updateAddress(userId: string, address: string): Promise<void> {
    await this.prisma.user_profiles.upsert({
      where: { userId },
      update: { address, updatedAt: new Date() },
      create: { id: userId, userId, address, updatedAt: new Date() },
    });
    logger.info(`Address updated for user ${userId}`);
  }

  async clearAddress(userId: string): Promise<void> {
    await this.prisma.user_profiles.upsert({
      where: { userId },
      update: { address: "", updatedAt: new Date() },
      create: { id: userId, userId, address: "", updatedAt: new Date() },
    });
    logger.info(`Address cleared for user ${userId}`);
  }

  // ── My Hotel Info ─────────────────────────────────────────────────────

  async getMyHotelInfo(userId: string): Promise<Record<string, unknown>> {
    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      include: { user_profiles: true, user_contacts: true },
    });

    if (!user) {throw new NotFoundError("User not found");}

    return {
      hotelName: user.user_profiles?.hotelName || "",
      hotel_name: user.user_profiles?.hotelName || "", // api-service parity
      subdomain: user.subdomain || "",
      address: user.user_profiles?.address || "",
      aboutUs: user.user_profiles?.aboutUs || "",
      about_us: user.user_profiles?.aboutUs || "", // api-service parity
      googlemaplink: user.user_profiles?.googlemaplink || "",
      instagramLink: user.user_contacts?.instagramLink || "",
      instagram_link: user.user_contacts?.instagramLink || "", // api-service parity
      phoneNumber: user.user_contacts?.phoneNumber || "",
      phone_number: user.user_contacts?.phoneNumber || "", // api-service parity
      whatsappNumber: user.user_contacts?.whatsappNumber || "",
      whatsapp_number: user.user_contacts?.whatsappNumber || "", // api-service parity
      visibilitySettings: {
        showPhoneNumber: user.user_contacts?.showPhoneNumber ?? true,
        showWhatsappNumber: user.user_contacts?.showWhatsappNumber ?? true,
      },
      visibility_settings: { // api-service parity
        show_phone_number: user.user_contacts?.showPhoneNumber ?? true,
        show_whatsapp_number: user.user_contacts?.showWhatsappNumber ?? true,
      }
    };
  }

  // ── Reset ─────────────────────────────────────────────────────────────

  async resetHotelData(userId: string): Promise<{ foodItems: number; categories: number }> {
    // Catalog master entities are owned by catalog service.
    // Menu service no longer performs direct food item/category deletions.
    const deletedFoodItemsCount = 0;
    const deletedCategoriesCount = 0;

    throwUsersOwnershipError("UserService.resetHotelData");

    await this.prisma.user_profiles
      .update({
        where: { userId },
        data: {
          hotelName: null,
          address: null,
          aboutUs: null,
          googlemaplink: null,
          updatedAt: new Date(),
        },
      })
      .catch(() => {});

    await this.prisma.user_contacts
      .update({
        where: { userId },
        data: { whatsappNumber: null, instagramLink: null },
      })
      .catch(() => {});

    logger.warn(`Hotel data reset for user ${userId}`, {
      deletedFoodItems: deletedFoodItemsCount,
      deletedCategories: deletedCategoriesCount,
      note: "Catalog master deletion skipped in menu service due ownership boundary",
    });

    return {
      foodItems: deletedFoodItemsCount,
      categories: deletedCategoriesCount,
    };
  }
}

// Singleton
let instance: UserService | undefined;
function getUserService(): UserService {
  if (!instance) {
    instance = new UserService();
  }
  return instance;
}

export { UserService, getUserService };
