/**
 * ImageService - Business logic for Cloudinary image operations
 *
 * Handles uploads, folder listing, image listing (with fallback chains),
 * search, deletion, and detail retrieval.
 *
 * Singleton via `getImageService()`.
 */

import { cloudinary } from "../config/cloudinary";
import { getLogger } from "../lib";
import { NotFoundError, ValidationError } from "../lib/errors";

const logger = getLogger("image-service");

interface CloudinaryResource {
  public_id: string;
  secure_url: string;
  width?: number;
  height?: number;
  format?: string;
  bytes?: number;
  created_at?: string;
  folder?: string;
  tags?: string[];
  context?: Record<string, unknown>;
  [key: string]: unknown;
}

interface FormattedResource {
  public_id: string;
  url: string;
  width?: number;
  height?: number;
  format?: string;
  size?: number;
  created_at?: string;
  folder?: string | null;
  tags?: string[];
}

interface FormattedResourceBasic {
  public_id: string;
  url: string;
  format?: string;
}

interface UploadResult {
  public_id: string;
  url: string;
  width?: number;
  height?: number;
  format?: string;
  size?: number;
  folder: string;
  created_at?: string;
}

interface PaginatedImages {
  folder?: string;
  query?: string;
  pagination?: Record<string, unknown>;
  count: number;
  total?: number;
  images: FormattedResource[] | FormattedResourceBasic[];
  next_cursor?: string | null;
  has_more?: boolean;
}

interface FileBuffer {
  buffer: Buffer;
  [key: string]: unknown;
}

class ImageService {
  // ── Format helpers (DRY) ──────────────────────────────────────────────────

  /**
   * Full resource shape (used in folder listing, all, search, details).
   */
  static formatResource(r: CloudinaryResource): FormattedResource {
    return {
      public_id: r.public_id,
      url: r.secure_url,
      width: r.width,
      height: r.height,
      format: r.format,
      size: r.bytes,
      created_at: r.created_at,
      folder: r.folder || null,
      tags: r.tags || [],
    };
  }

  /**
   * Minimal resource shape (food-gallery).
   */
  static formatResourceBasic(r: CloudinaryResource): FormattedResourceBasic {
    return {
      public_id: r.public_id,
      url: r.secure_url,
      format: r.format,
    };
  }

  /**
   * Upload result shape.
   */
  static formatUploadResult(r: CloudinaryResource, folder: string): UploadResult {
    return {
      public_id: r.public_id,
      url: r.secure_url,
      width: r.width,
      height: r.height,
      format: r.format,
      size: r.bytes,
      folder,
      created_at: r.created_at,
    };
  }

  // ── Uploads ───────────────────────────────────────────────────────────────

  /**
   * Upload a single image buffer to Cloudinary.
   */
  async uploadSingle(
    buffer: Buffer,
    { folder = "uploads", tags = [] as string[], userId }: { folder?: string; tags?: string[]; userId?: string },
  ): Promise<UploadResult> {
    const result = await new Promise<CloudinaryResource>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          tags,
          resource_type: "image",
          context: {
            user_id: userId,
            uploaded_at: new Date().toISOString(),
          },
        },
        (error: Error | null, result: CloudinaryResource) =>
          error ? reject(error) : resolve(result),
      );
      stream.end(buffer);
    });

    return ImageService.formatUploadResult(result, folder);
  }

  /**
   * Upload multiple image buffers to Cloudinary.
   */
  async uploadMultiple(
    files: FileBuffer[],
    { folder = "uploads", tags = [] as string[], userId }: { folder?: string; tags?: string[]; userId?: string },
  ): Promise<UploadResult[]> {
    const results = await Promise.all(
      files.map((file) => this.uploadSingle(file.buffer, { folder, tags, userId })),
    );
    return results;
  }

  // ── Folders ───────────────────────────────────────────────────────────────

  /**
   * List root folders.
   */
  async listRootFolders(): Promise<{ name: string; path: string }[]> {
    const result = await cloudinary.api.root_folders();
    return result.folders.map((f: { name: string; path: string }) => ({
      name: f.name,
      path: f.path,
    }));
  }

  /**
   * List subfolders of a given path.
   */
  async listSubFolders(folderPath: string): Promise<{ name: string; path: string }[]> {
    let result: any;
    try {
      result = await cloudinary.api.sub_folders(folderPath);
    } catch (error: any) {
      if (error.error?.http_code === 404) {
        throw new NotFoundError("Folder not found");
      }
      throw error;
    }
    return result.folders.map((f: { name: string; path: string }) => ({
      name: f.name,
      path: f.path,
    }));
  }

  // ── Image Listing ─────────────────────────────────────────────────────────

  /**
   * Get food-gallery images with pagination.
   * Uses Search API → prefix fallback.
   */
  async getFoodGalleryImages({
    page,
    limit,
    nextCursor,
    sortBy = "created_at",
    sortOrder = "desc",
  }: {
    page: number;
    limit: number;
    nextCursor?: string | null;
    sortBy?: string;
    sortOrder?: string;
  }): Promise<PaginatedImages> {
    const folderName = "food-gallery";

    // Try Search API
    try {
      let query = cloudinary.search
        .expression(`folder:${folderName}`)
        .sort_by(sortBy, sortOrder)
        .max_results(limit);

      if (nextCursor) {query = query.next_cursor(nextCursor);}

      const result = await query.execute();
      const images = result.resources.map(ImageService.formatResourceBasic);
      const totalCount = result.total_count || images.length;

      return {
        folder: folderName,
        pagination: {
          current_page: page,
          per_page: limit,
          total_items: totalCount,
          total_pages: Math.ceil(totalCount / limit),
          has_more: !!result.next_cursor,
          next_cursor: result.next_cursor || null,
        },
        count: images.length,
        images,
      };
    } catch (err: any) {
      logger.info("Search API failed, trying prefix method:", err.message);
    }

    // Fallback: prefix method
    try {
      const options: Record<string, unknown> = {
        type: "upload",
        prefix: `${folderName}/`,
        max_results: limit,
        resource_type: "image",
      };
      if (nextCursor) {options.next_cursor = nextCursor;}

      const result = await cloudinary.api.resources(options);
      const images = result.resources.map(ImageService.formatResourceBasic);

      return {
        folder: folderName,
        pagination: {
          current_page: page,
          per_page: limit,
          total_items: result.total_count || images.length,
          total_pages: Math.ceil((result.total_count || images.length) / limit),
          has_more: !!result.next_cursor,
          next_cursor: result.next_cursor || null,
        },
        count: images.length,
        images,
      };
    } catch (err: any) {
      logger.info("Prefix method failed:", err.message);
    }

    throw new NotFoundError("No images found in food-gallery folder");
  }

  /**
   * Get images from a specific folder.
   * Uses Search API → prefix → asset_folder fallback chain.
   */
  async getFolderImages(
    folderPath: string,
    { maxResults = 100, nextCursor = null as string | null },
  ): Promise<PaginatedImages> {
    const cleanPath = folderPath.replace(/^\/+|\/+$/g, "");

    // Try Search API
    try {
      const query = cloudinary.search
        .expression(`folder:${cleanPath}`)
        .max_results(maxResults);
      if (nextCursor) {query.next_cursor(nextCursor);}

      const result = await query.execute();
      if (result.resources.length > 0) {
        const images = result.resources.map(ImageService.formatResource);
        return {
          folder: cleanPath,
          count: images.length,
          total: result.total_count || images.length,
          images,
          next_cursor: result.next_cursor || null,
          has_more: !!result.next_cursor,
        };
      }
    } catch (err: any) {
      logger.info("Search API failed:", err.message);
    }

    // Try prefix method
    try {
      const options: Record<string, unknown> = {
        type: "upload",
        prefix: `${cleanPath}/`,
        max_results: maxResults,
        resource_type: "image",
      };
      if (nextCursor) {options.next_cursor = nextCursor;}

      const result = await cloudinary.api.resources(options);
      if (result.resources.length > 0) {
        const images = result.resources.map(ImageService.formatResource);
        return {
          folder: cleanPath,
          count: images.length,
          total: result.total_count || images.length,
          images,
          next_cursor: result.next_cursor || null,
          has_more: !!result.next_cursor,
        };
      }
    } catch (err: any) {
      logger.info("Prefix method failed:", err.message);
    }

    // Try asset_folder method
    try {
      const options: Record<string, unknown> = { max_results: maxResults };
      if (nextCursor) {options.next_cursor = nextCursor;}

      const result = await cloudinary.api.resources_by_asset_folder(cleanPath, options);
      const images = result.resources.map(ImageService.formatResource);
      return {
        folder: cleanPath,
        count: images.length,
        total: result.total_count || images.length,
        images,
        next_cursor: result.next_cursor || null,
        has_more: !!result.next_cursor,
      };
    } catch (err: any) {
      logger.info("Asset folder method failed:", err.message);
    }

    throw new NotFoundError("Folder not found or no images in folder");
  }

  /**
   * Get all images, optionally filtered by tags.
   */
  async getAllImages({
    maxResults = 100,
    nextCursor = null as string | null,
    tags = null as string[] | null,
  }): Promise<PaginatedImages> {
    if (tags && tags.length > 0) {
      const expression = `resource_type:image AND (${tags.map((t) => `tags:${t}`).join(" OR ")})`;
      const result = await cloudinary.search
        .expression(expression)
        .max_results(maxResults)
        .execute();

      return {
        count: result.resources.length,
        total: result.total_count,
        images: result.resources.map(ImageService.formatResource),
        next_cursor: result.next_cursor || null,
        has_more: !!result.next_cursor,
      };
    }

    const options: Record<string, unknown> = {
      type: "upload",
      max_results: maxResults,
      resource_type: "image",
    };
    if (nextCursor) {options.next_cursor = nextCursor;}

    const result = await cloudinary.api.resources(options);

    return {
      count: result.resources.length,
      total: result.total_count || result.resources.length,
      images: result.resources.map(ImageService.formatResource),
      next_cursor: result.next_cursor || null,
      has_more: !!result.next_cursor,
    };
  }

  // ── Search ────────────────────────────────────────────────────────────────

  /**
   * Advanced image search with filters.
   */
  async searchImages({
    folder,
    tags,
    format,
    maxResults = 100,
    sortBy = "created_at",
    sortOrder = "desc",
    nextCursor,
  }: {
    folder?: string;
    tags?: string[];
    format?: string;
    maxResults?: number;
    sortBy?: string;
    sortOrder?: string;
    nextCursor?: string | null;
  }): Promise<PaginatedImages> {
    const expressions = ["resource_type:image"];
    if (folder) {expressions.push(`folder:${folder}`);}
    if (tags && tags.length > 0) {
      const tagExpr = tags.map((t) => `tags:${t}`).join(" OR ");
      expressions.push(`(${tagExpr})`);
    }
    if (format) {expressions.push(`format:${format}`);}

    const expression = expressions.join(" AND ");

    let query = cloudinary.search
      .expression(expression)
      .sort_by(sortBy, sortOrder)
      .max_results(maxResults);

    if (nextCursor) {query = query.next_cursor(nextCursor);}

    const result = await query.execute();

    return {
      query: expression,
      count: result.resources.length,
      total: result.total_count,
      images: result.resources.map(ImageService.formatResource),
      next_cursor: result.next_cursor || null,
      has_more: !!result.next_cursor,
    };
  }

  // ── Delete & Details ──────────────────────────────────────────────────────

  /**
   * Delete an image by public_id.
   */
  async deleteImage(publicId: string): Promise<void> {
    const result = await cloudinary.uploader.destroy(publicId);

    if (result.result === "not found") {
      throw new NotFoundError("Image not found");
    }
    if (result.result !== "ok") {
      throw new ValidationError("Failed to delete image");
    }
  }

  /**
   * Get image details by public_id.
   */
  async getImageDetails(publicId: string): Promise<Record<string, unknown>> {
    let result: any;
    try {
      result = await cloudinary.api.resource(publicId);
    } catch (error: any) {
      if (error.error?.http_code === 404) {
        throw new NotFoundError("Image not found");
      }
      throw error;
    }

    return {
      public_id: result.public_id,
      url: result.secure_url,
      width: result.width,
      height: result.height,
      format: result.format,
      size: result.bytes,
      created_at: result.created_at,
      folder: result.folder || null,
      tags: result.tags || [],
      context: result.context || {},
    };
  }
}

// Singleton
let instance: ImageService | undefined;
function getImageService(): ImageService {
  if (!instance) {
    instance = new ImageService();
  }
  return instance;
}

export { ImageService, getImageService };
