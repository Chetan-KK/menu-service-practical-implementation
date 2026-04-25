/**
 * User Model
 *
 * Handles all user-related database operations including:
 * - User CRUD operations
 * - Profile and contact management
 * - OTP management
 * - Password handling
 */

const bcrypt = require("bcryptjs");
const { randomUUID } = require("crypto");
import { getPrismaClient } from "../lib";

// Getter function to ensure Prisma is connected when called
const getPrisma = () => getPrismaClient();

interface UserUpdateData {
  password?: string;
  subdomain?: string | null;
  phoneNumber?: string;
  whatsappNumber?: string;
  instagramLink?: string;
  showPhoneNumber?: boolean;
  showWhatsappNumber?: boolean;
  hotelName?: string;
  address?: string;
  aboutUs?: string;
  googlemaplink?: string;
  businessType?: string | null;
  cuisineTypes?: string[] | null;
  priceRange?: string | null;
  businessSize?: string | null;
  [key: string]: unknown;
}

function throwUsersOwnershipError(methodName: string): never {
  const error = new Error(
    `Users ownership enforced: ${methodName} is disabled in menu service. Use core service users endpoints.`
  ) as Error & { code?: string };
  error.code = "USERS_OWNERSHIP_ENFORCED";
  throw error;
}

class UserModel {
  // Create a new user
  static async create(userData: { password: string; [key: string]: unknown }) {
    return throwUsersOwnershipError("UserModel.create");
  }

  // Find user by email
  static async findByEmail(email: string) {
    return await getPrisma().users.findUnique({
      where: { email: email.toLowerCase() },
      include: {
        user_profiles: true,
        user_contacts: true,
      },
    });
  }

  // Find user by id
  static async findById(id: string) {
    return await getPrisma().users.findUnique({
      where: { id },
      include: {
        user_profiles: true,
        user_contacts: true,
      },
    });
  }

  // Find user by subdomain (lightweight - only checks existence)
  static async findBySubdomain(subdomain: string) {
    return await getPrisma().users.findUnique({
      where: { subdomain: subdomain.toLowerCase() },
      select: {
        id: true,
        subdomain: true,
      },
    });
  }

  // Find user by subdomain with full details (for public hotel info)
  static async findBySubdomainWithDetails(subdomain: string) {
    return await getPrisma().users.findUnique({
      where: { subdomain: subdomain.toLowerCase() },
      include: {
        user_profiles: true,
        user_contacts: true,
      },
    });
  }

  // Find user by subdomain - even more lightweight, just check existence
  static async checkSubdomainExists(subdomain: string): Promise<boolean> {
    const result = await getPrisma().users.findUnique({
      where: { subdomain: subdomain.toLowerCase() },
      select: {
        subdomain: true,
      },
    });
    return result !== null;
  }

  // Update user
  static async update(id: string, updateData: UserUpdateData) {
    const prisma = getPrisma();

    const existing = await prisma.users.findUnique({
      where: { id },
      include: {
        user_profiles: true,
        user_contacts: true,
      },
    });

    if (!existing) {
      return null;
    }

    const userData: Record<string, unknown> = {};
    if (updateData.password !== undefined) {
      userData.password = String(updateData.password);
    }
    if (updateData.subdomain !== undefined) {
      userData.subdomain =
        typeof updateData.subdomain === "string"
          ? updateData.subdomain.trim().toLowerCase()
          : null;
    }

    if (Object.keys(userData).length > 0) {
      userData.updatedAt = new Date();
      await prisma.users.update({
        where: { id },
        data: userData,
      });
    }

    const profileData: Record<string, unknown> = {};
    if (updateData.hotelName !== undefined) {
      profileData.hotelName =
        typeof updateData.hotelName === "string" ? updateData.hotelName.trim() : null;
    }
    if (updateData.address !== undefined) {
      profileData.address = typeof updateData.address === "string" ? updateData.address.trim() : null;
    }
    if (updateData.aboutUs !== undefined) {
      profileData.aboutUs = typeof updateData.aboutUs === "string" ? updateData.aboutUs.trim() : null;
    }
    if (updateData.googlemaplink !== undefined) {
      profileData.googlemaplink =
        typeof updateData.googlemaplink === "string"
          ? updateData.googlemaplink.trim()
          : null;
    }
    if (updateData.businessType !== undefined) {
      profileData.businessType = updateData.businessType;
    }
    if (updateData.cuisineTypes !== undefined) {
      profileData.cuisineTypes = Array.isArray(updateData.cuisineTypes)
        ? updateData.cuisineTypes
        : [];
    }
    if (updateData.priceRange !== undefined) {
      profileData.priceRange = updateData.priceRange;
    }
    if (updateData.businessSize !== undefined) {
      profileData.businessSize = updateData.businessSize;
    }

    if (Object.keys(profileData).length > 0) {
      profileData.updatedAt = new Date();

      await prisma.user_profiles.upsert({
        where: { userId: id },
        update: profileData,
        create: {
          id: randomUUID(),
          userId: id,
          ...profileData,
        },
      });
    }

    const contactData: Record<string, unknown> = {};
    if (updateData.phoneNumber !== undefined) {
      contactData.phoneNumber =
        typeof updateData.phoneNumber === "string"
          ? updateData.phoneNumber.trim()
          : null;
    }
    if (updateData.whatsappNumber !== undefined) {
      contactData.whatsappNumber =
        typeof updateData.whatsappNumber === "string"
          ? updateData.whatsappNumber.trim()
          : null;
    }
    if (updateData.instagramLink !== undefined) {
      contactData.instagramLink =
        typeof updateData.instagramLink === "string"
          ? updateData.instagramLink.trim()
          : null;
    }
    if (updateData.showPhoneNumber !== undefined) {
      contactData.showPhoneNumber = Boolean(updateData.showPhoneNumber);
    }
    if (updateData.showWhatsappNumber !== undefined) {
      contactData.showWhatsappNumber = Boolean(updateData.showWhatsappNumber);
    }

    if (Object.keys(contactData).length > 0) {
      contactData.updatedAt = new Date();

      await prisma.user_contacts.upsert({
        where: { userId: id },
        update: contactData,
        create: {
          id: randomUUID(),
          userId: id,
          ...contactData,
        },
      });
    }

    return await prisma.users.findUnique({
      where: { id },
      include: {
        user_profiles: true,
        user_contacts: true,
      },
    });
  }

  // Delete user
  static async delete(id: string) {
    return throwUsersOwnershipError("UserModel.delete");
  }

  // Hash password
  static async hashPassword(plainPassword: string): Promise<string> {
    return await bcrypt.hash(plainPassword, 10);
  }

  // Compare password
  static async comparePassword(
    plainPassword: string,
    hashedPassword: string
  ): Promise<boolean> {
    return await bcrypt.compare(plainPassword, hashedPassword);
  }

  // Record login attempt
  static async recordLoginAttempt(
    prisma: any,
    userId: string,
    success: boolean
  ) {
    return throwUsersOwnershipError("UserModel.recordLoginAttempt");
  }

  // Update last login
  static async updateLastLogin(id: string) {
    return throwUsersOwnershipError("UserModel.updateLastLogin");
  }

  // Create OTP record
  static async createOTP(
    userId: string,
    type: string,
    otp: string,
    expiryMinutes: number
  ) {
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + expiryMinutes);

    return await getPrisma().otp_records.create({
      data: {
        id: randomUUID(),
        userId: userId,
        type,
        otp,
        expiresAt: expiresAt,
        verified: false,
      },
    });
  }

  // Find active OTP
  static async findActiveOTP(userId: string, type: string) {
    return await getPrisma().otp_records.findFirst({
      where: {
        userId: userId,
        type,
        expiresAt: {
          gt: new Date(),
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });
  }

  // Verify OTP
  static async verifyOTP(otpId: string) {
    return await getPrisma().otp_records.update({
      where: { id: otpId },
      data: {
        verified: true,
        updatedAt: new Date(),
      },
    });
  }

  // Delete OTP records for user by type
  static async deleteOTPsByType(userId: string, type: string) {
    return await getPrisma().otp_records.deleteMany({
      where: {
        userId: userId,
        type,
      },
    });
  }

  // Clean up expired OTPs (maintenance function)
  static async deleteExpiredOTPs() {
    return await getPrisma().otp_records.deleteMany({
      where: {
        expiresAt: {
          lt: new Date(),
        },
      },
    });
  }

  // Verify email
  static async verifyEmail(id: string) {
    return throwUsersOwnershipError("UserModel.verifyEmail");
  }

  // Get recent login attempts for rate limiting
  static async getRecentLoginAttempts(
    prisma: any,
    userId: string
  ): Promise<number> {
    const user = await prisma.users.findUnique({
      where: { id: userId },
      select: { loginAttempts: true },
    });

    return user?.loginAttempts || 0;
  }

  // Get user with food items
  static async findWithFoodItems(id: string) {
    return await getPrisma().users.findUnique({
      where: { id },
      include: {
        user_profiles: true,
        user_contacts: true,
        food_items: {
          include: {
            food_item_categories: true,
            food_item_prices: true,
          },
          orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
        },
        food_item_categories: {
          orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
        },
      },
    });
  }

  static async findByEmailOrId(identifier: string) {
    if (identifier.includes("@")) {
      return await getPrisma().users.findUnique({
        where: { email: identifier },
        include: {
          user_profiles: true,
          user_contacts: true,
        },
      });
    } else {
      return await getPrisma().users.findUnique({
        where: { id: identifier },
        include: {
          user_profiles: true,
          user_contacts: true,
        },
      });
    }
  }
}

export = UserModel;
