'use strict';

/**
 * src/core/repositories/mediaAsset.repository.js
 *
 * Repository module for database operations on the media_assets table.
 * Encapsulates all Prisma queries targeting media_assets.
 */

const { prisma } = require('../../config/database');

// The library owns these objects even after replacement or archival.
function isLibraryUrl(url) {
  return typeof url === 'string' && /^supabase:\/\/[^/]+\/marketing-assets\/[\w-]+\/[\w.-]+$/.test(url);
}

function isTrainingUrl(url) {
  return typeof url === 'string' && /^supabase:\/\/[^/]+\/training-videos\/[\w-]+\/[\w.-]+$/.test(url);
}

const mediaAssetRepository = {
  isTrainingUrl,
  isLibraryUrl,
  /**
   * createMediaAsset
   * Inserts one media asset metadata record into media_assets.
   *
   * @param {object} data — { url, filename, mime_type, size_bytes, uploaded_by_admin_id }
   * @param {object} [prismaClient=prisma] — Prisma client instance
   * @returns {Promise<object>}
   */
  async createMediaAsset(data, prismaClient = prisma) {
    return prismaClient.mediaAsset.create({ data });
  },

  async findById(id, prismaClient = prisma) {
    const file = await prismaClient.mediaAsset.findUnique({ where: { id: String(id) } });
    return isLibraryUrl(file?.url) || isTrainingUrl(file?.url) ? null : file;
  },
};

module.exports = mediaAssetRepository;
