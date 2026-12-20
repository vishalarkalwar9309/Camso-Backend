'use strict';

/**
 * Central route aggregator.
 *
 * app.js mounts this router at /api/v1.
 * All module routes are registered here and only here.
 *
 * Phase 1: health endpoint only.
 * Future phases uncomment and mount their module routes here.
 */

const { Router } = require('express');
const { sendSuccess } = require('../core/utils/ApiResponse');

const router = Router();

// --- Health & Readiness checks ---
// GET /api/v1/health — Liveness probe (process alive)
router.get('/health', (req, res) => {
  sendSuccess(res, { status: 'ok', timestamp: new Date().toISOString() });
});

// GET /api/v1/ready — Readiness probe (database connection & dependencies verified)
const { checkReadiness } = require('../core/services/readinessService');
router.get('/ready', async (req, res) => {
  const { isReady, statusCode, result } = await checkReadiness();
  if (isReady) {
    return sendSuccess(res, result, 200);
  }
  return res.status(statusCode).json({
    success: false,
    error: {
      type: 'SERVICE_UNAVAILABLE',
      message: 'Service is not ready to serve traffic.',
      details: [result],
    },
  });
});

// --- Module routes ---
// Phase 3: Auth & Users
const authRoutes = require('../modules/auth/auth.routes');
router.use('/auth', authRoutes);

const usersRoutes = require('../modules/users/users.routes');
router.use('/users', usersRoutes);

// Phase 5: Devices
const devicesRoutes = require('../modules/devices/devices.routes');
router.use('/devices', devicesRoutes);

// Phase 6: Categories
const categoriesRoutes = require('../modules/categories/categories.routes');
const adminCategoriesRoutes = require('../modules/categories/categories.admin.routes');
router.use('/categories', categoriesRoutes);
router.use('/admin/categories', adminCategoriesRoutes);

// Phase 7: Products
const productsRoutes = require('../modules/products/products.routes');
const adminProductsRoutes = require('../modules/products/products.admin.routes');
router.use('/products', productsRoutes);
router.use('/admin/products', adminProductsRoutes);

// Configuration Groundwork: Languages
const languagesRoutes = require('../modules/languages/languages.routes');
const adminLanguagesRoutes = require('../modules/languages/languages.admin.routes');
router.use('/languages', languagesRoutes);
router.use('/admin/languages', adminLanguagesRoutes);

// Configuration Groundwork: Content & App Settings
const contentRoutes = require('../modules/content/content.routes');
const adminContentRoutes = require('../modules/content/content.admin.routes');
router.use('/content', contentRoutes);
router.use('/admin/content', adminContentRoutes);

// Task 1.4: Search & Discovery
const searchRoutes = require('../modules/search/search.routes');
router.use('/search', searchRoutes);

// Task 1.5: Bookmarks & Guest-to-Account Synchronization
const bookmarksRoutes = require('../modules/bookmarks/bookmarks.routes');
router.use('/bookmarks', bookmarksRoutes);

// Activity & Telemetry
const activityRoutes = require('../modules/activity/activity.routes');
router.use('/activity', activityRoutes);

// User Engineering & ROI Calculations
const calculationsRoutes = require('../modules/calculations/calculations.routes');
router.use('/calculations', calculationsRoutes);

// Task 1.6: Catalogue Analytics
const adminAnalyticsRoutes = require('../modules/analytics/analytics.admin.routes');
router.use('/admin/analytics', adminAnalyticsRoutes);

// Admin Authentication & Administration
const adminAuthRoutes = require('../modules/admin-auth/admin-auth.routes');
const { adminUsersRouter, adminOrgsRouter } = require('../modules/admin-users/admin-users.routes');
const auditLogsRoutes = require('../modules/audit-logs/audit-logs.routes');
const systemHealthRoutes = require('../modules/system-health/system-health.routes');
router.use('/admin-auth', adminAuthRoutes);
router.use('/admin/admin-users', adminUsersRouter);
router.use('/admin/organizations', adminOrgsRouter);
router.use('/admin/audit-logs', auditLogsRoutes);
router.use('/admin/system-health', systemHealthRoutes);

// Business Authentication & Portal (Dealer & Distributor)
const businessAuthRoutes = require('../modules/business-auth/business-auth.routes');
const businessPortalRoutes = require('../modules/business/business.routes');
router.use('/business-auth', businessAuthRoutes);
router.use(require('../modules/employee/employee.routes'));
router.use('/business', businessPortalRoutes);

// Media Assets & File Uploads
const adminMediaRoutes = require('../modules/media/media.admin.routes');
router.use('/admin/media', adminMediaRoutes);
const assets = require('../modules/assets/assets.routes');
router.use('/assets', assets.library);
const training = require('../modules/training/training.routes');
router.use('/training', training.learner);

// Person 3: Claims, Availability, Pricing & Technical Tools
const claimsRoutes = require('../modules/claims/claims.routes');
router.use('/claims', claimsRoutes);

const { availabilityRouter, dealerStockReportsRouter } = require('../modules/availability/availability.routes');
router.use('/availability', availabilityRouter);
router.use('/dealer/stock-reports', dealerStockReportsRouter);

const { distributorRouter, pricingRouter } = require('../modules/pricing/pricing.routes');
router.use('/distributor', distributorRouter);
router.use('/pricing', pricingRouter);

const { selectorsRouter, calculatorsRouter, toolsRouter } = require('../modules/tools/tools.routes');
router.use('/selectors', selectorsRouter);
router.use('/calculators', calculatorsRouter);
router.use('/tools', toolsRouter);

// Push Notifications & Campaign Delivery
const notificationsRoutes = require('../modules/notifications/notifications.routes');
const adminNotificationsRoutes = require('../modules/notifications/notifications.admin.routes');
router.use('/notifications', notificationsRoutes);
router.use('/admin/notifications', adminNotificationsRoutes);

// Integrated: Public Routes
const documentsRoutes = require('../modules/documents/documents.routes');
const testimonialsRoutes = require('../modules/testimonials/testimonials.routes');
const faqsRoutes = require('../modules/faqs/faqs.routes');
const dealersRoutes = require('../modules/dealers/dealers.routes');
const feedbackRoutes = require('../modules/feedback/feedback.routes');

router.use('/documents', documentsRoutes);
router.use('/testimonials', testimonialsRoutes);
router.use('/faqs', faqsRoutes);
router.use('/dealers', dealersRoutes);
router.use('/feedback', feedbackRoutes);

// Integrated: Admin Routes (protected by adminGuard + auditContext)
const adminGuard = require('../core/middleware/adminGuard');
const auditContext = require('../core/middleware/auditContext');

const adminDocumentsRoutes = require('../modules/documents/documents.admin.routes');
const adminTestimonialsRoutes = require('../modules/testimonials/testimonials.admin.routes');
const adminFaqsRoutes = require('../modules/faqs/faqs.admin.routes');
const adminDealersRoutes = require('../modules/dealers/dealers.admin.routes');
const adminFeedbackRoutes = require('../modules/feedback/feedback.admin.routes');
const adminCampaignsRoutes = require('../modules/campaigns/campaigns.admin.routes');

const integratedAdminRouter = Router();
integratedAdminRouter.use(adminGuard);
integratedAdminRouter.use(auditContext);

integratedAdminRouter.use('/assets', assets.admin);
integratedAdminRouter.use('/training', training.admin);
integratedAdminRouter.use('/translations', require('../modules/translations/translations.routes'));
integratedAdminRouter.use('/claims', require('../modules/claims/claims.admin.routes'));
integratedAdminRouter.use('/availability', require('../modules/availability/availability.admin.routes'));
integratedAdminRouter.use('/pricing', require('../modules/pricing/pricing.admin.routes'));
integratedAdminRouter.use('/tools', require('../modules/tools/tools.admin.routes'));
integratedAdminRouter.use('/documents', adminDocumentsRoutes);
// Testimonials expose linked media publicly. Only permit general-purpose uploads.
integratedAdminRouter.use('/testimonials', async (req, res, next) => {
  const id = req.body?.media_asset_id;
  if (typeof id === 'string' && id.trim() &&
      !await require('../core/repositories/mediaAsset.repository').findById(id.trim())) {
    return next(require('../core/utils/ApiError').notFound('Media unavailable.'));
  }
  next();
}, adminTestimonialsRoutes);
integratedAdminRouter.use('/faqs', adminFaqsRoutes);
integratedAdminRouter.use('/dealers', adminDealersRoutes);
integratedAdminRouter.use('/feedback', adminFeedbackRoutes);
integratedAdminRouter.use('/campaigns', adminCampaignsRoutes);

router.use('/admin', integratedAdminRouter);

module.exports = router;






