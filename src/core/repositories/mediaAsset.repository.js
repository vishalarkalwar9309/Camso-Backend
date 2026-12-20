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

function isClaimUrl(url) {
  return typeof url === 'string' && /^supabase:\/\/[^/]+\/claims\/[\w-]+\/[\w.-]+$/.test(url);
}

function isPricingSheetUrl(url) {
  return typeof url === 'string' && /^supabase:\/\/[^/]+\/pricing-sheets\/[\w-]+\/[\w.-]+$/.test(url);
}

const mediaAssetRepository = {
  isTrainingUrl,
  isLibraryUrl,
  isClaimUrl,
  isPricingSheetUrl,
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
    // A document upload can be private even when its object name looks ordinary.
    const file = await prismaClient.mediaAsset.findUnique({
      where: {
        id: String(id),
        marketing_asset: null,
        training_video: null,
        document_files: { none: {} },
        claim_attachments: { none: {} },
        price_sheets: { none: {} },
      },
    });
    // Also reserve replaced objects after their relation has been removed.
    if (/^supabase:\/\/[^/]+\/(documents|marketing-assets|training-videos|claims|pricing-sheets)\//.test(file?.url)) return null;
    return file;
  },
};

module.exports = mediaAssetRepository;
