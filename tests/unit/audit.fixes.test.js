'use strict';

/**
 * 1. What this file does:
 *    Targeted unit tests verifying every backend bug fix and security hardening
 *    applied during the CAMSO system audit.
 * 2. Overall design:
 *    Isolates each fixed module with Jest mocks/spies so tests run deterministically
 *    without requiring a live PostgreSQL instance.
 * 3. Elements in the file:
 *    - adminGuard fail-closed, deleted admin rejection, DB role preference
 *    - tokenService demo token restriction to development/test only
 *    - bookmarks composite-key guest sync deduplication
 *    - dealers Haversine acos clamping SQL
 *    - products is_new + q AND composition
 *    - notifications missing/demo admin rejection
 *    - campaigns unsupported target_type rejection
 *    - feedback CSV formula injection neutralization
 *    - audit-logs action enum & date range validation
 *    - admin-users self-deactivation & session revocation on PATCH
 *    - auth refresh inactive user rejection & atomic rotation count check
 *    - business-auth inactive org refresh rejection
 * 4. Final output of the file:
 *    Jest PASS/FAIL results proving audit fixes prevent regressions.
 */

const adminGuard = require('../../src/core/middleware/adminGuard');
const adminUsersRepo = require('../../src/modules/admin-users/admin-users.repository');
const adminUsersService = require('../../src/modules/admin-users/admin-users.service');
const { generateAdminAccessToken, verifyAccessToken } = require('../../src/core/utils/tokenService');
const auditService = require('../../src/core/services/auditService');
const prismaModule = require('../../src/config/database');
const prisma = prismaModule.prisma || prismaModule;
const bookmarksRepo = require('../../src/modules/bookmarks/bookmarks.repository');
const dealersRepo = require('../../src/modules/dealers/dealers.repository');
const notificationsService = require('../../src/modules/notifications/notifications.service');
const campaignsRepo = require('../../src/modules/campaigns/campaigns.repository');
const feedbackRepo = require('../../src/modules/feedback/feedback.repository');
const feedbackService = require('../../src/modules/feedback/feedback.service');
const auditLogsRepo = require('../../src/modules/audit-logs/audit-logs.repository');
const authRepo = require('../../src/modules/auth/auth.repository');
const authService = require('../../src/modules/auth/auth.service');
const businessAuthRepo = require('../../src/modules/business-auth/business-auth.repository');
const businessAuthService = require('../../src/modules/business-auth/business-auth.service');
const { findProducts } = require('../../src/modules/products/products.repository');

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Audit fixes — security and correctness regressions', () => {
  describe('adminGuard live DB verification', () => {
    it('rejects deleted admin (dbAdmin === null) with 401', async () => {
      jest.spyOn(adminUsersRepo, 'findAdminById').mockResolvedValue(null);
      const token = generateAdminAccessToken({ sub: 'deleted-admin', email: 'a@b.c', role: 'SUPER_ADMIN' });
      const req = { headers: { authorization: `Bearer ${token}` }, originalUrl: '/api/v1/admin/products' };
      const next = jest.fn();

      await adminGuard(req, {}, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0].statusCode).toBe(401);
    });

    it('fails closed when DB lookup rejects', async () => {
      jest.spyOn(adminUsersRepo, 'findAdminById').mockRejectedValue(new Error('DB offline'));
      const token = generateAdminAccessToken({ sub: 'admin-1', email: 'a@b.c', role: 'SUPER_ADMIN' });
      const req = { headers: { authorization: `Bearer ${token}` }, originalUrl: '/api/v1/admin/products' };
      const next = jest.fn();

      await adminGuard(req, {}, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0].message).toBe('DB offline');
    });

    it('uses live DB role instead of stale JWT role', async () => {
      jest.spyOn(adminUsersRepo, 'findAdminById').mockResolvedValue({
        id: 'admin-1',
        email: 'a@b.c',
        role: 'VIEWER',
        is_active: true,
      });
      const token = generateAdminAccessToken({ sub: 'admin-1', email: 'a@b.c', role: 'SUPER_ADMIN' });
      const req = { headers: { authorization: `Bearer ${token}` }, originalUrl: '/api/v1/admin/products' };
      const next = jest.fn();

      await adminGuard(req, {}, next);

      expect(next).toHaveBeenCalledWith();
      expect(req.user.role).toBe('VIEWER');
      expect(req.admin.role).toBe('VIEWER');
    });
  });

  describe('tokenService demo_mode gate', () => {
    it('rejects demo_mode_* tokens in staging or unset NODE_ENV', () => {
      const prev = process.env.NODE_ENV;
      try {
        process.env.NODE_ENV = 'staging';
        expect(() => verifyAccessToken('demo_mode_admin_token')).toThrow();
        delete process.env.NODE_ENV;
        expect(() => verifyAccessToken('demo_mode_admin_token')).toThrow();
      } finally {
        process.env.NODE_ENV = prev;
      }
    });
  });

  describe('bookmarks.syncGuestBookmarks composite dedup', () => {
    it('migrates distinct DOCUMENT and TESTIMONIAL bookmarks without null collision', async () => {
      const deleted = [];
      const updated = [];
      const tx = {
        bookmark: {
          findMany: jest.fn()
            .mockResolvedValueOnce([
              { id: 'g-doc-1', target_type: 'DOCUMENT', product_id: null, document_id: 'doc-1', testimonial_id: null },
              { id: 'g-doc-2', target_type: 'DOCUMENT', product_id: null, document_id: 'doc-2', testimonial_id: null },
              { id: 'g-test-1', target_type: 'TESTIMONIAL', product_id: null, document_id: null, testimonial_id: 't-1' },
            ])
            .mockResolvedValueOnce([
              { target_type: 'DOCUMENT', product_id: null, document_id: 'doc-1', testimonial_id: null },
            ]),
          delete: jest.fn(async ({ where }) => { deleted.push(where.id); }),
          update: jest.fn(async ({ where }) => { updated.push(where.id); }),
        },
        userDevice: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      };
      jest.spyOn(prisma, '$transaction').mockImplementation((fn) => fn(tx));

      const result = await bookmarksRepo.syncGuestBookmarks({
        userId: 'user-1',
        deviceId: 'dev-1',
        sourceGuestId: 'guest-1',
      });

      expect(deleted).toEqual(['g-doc-1']);
      expect(updated).toEqual(['g-doc-2', 'g-test-1']);
      expect(result).toEqual({ syncedCount: 2, removedDuplicates: 1 });
    });
  });

  describe('dealers.findNearest Haversine clamping', () => {
    it('clamps acos argument to [-1, 1] inside parameterized SQL', async () => {
      const spy = jest.spyOn(prisma, '$queryRaw').mockResolvedValue([]);
      await dealersRepo.findNearest({ lat: 45.5, lng: -73.5, radiusKm: 50 });
      const sqlArg = spy.mock.calls[0][0];
      const joined = sqlArg.strings.join('?');
      expect(joined).toContain('LEAST(1.0, GREATEST(-1.0,');
    });
  });

  describe('products.findProducts AND composition', () => {
    it('preserves is_new filter when q search term is also supplied', async () => {
      jest.spyOn(prisma, '$transaction').mockResolvedValue([0, []]);
      const spy = jest.spyOn(prisma.product, 'findMany').mockResolvedValue([]);
      jest.spyOn(prisma.product, 'count').mockResolvedValue(0);

      await findProducts({ is_new: true, q: 'CTL400' }, { skip: 0, take: 20 });

      const whereArg = spy.mock.calls[0][0].where;
      expect(whereArg.is_featured).toBe(false);
      expect(Array.isArray(whereArg.AND)).toBe(true);
      expect(whereArg.AND).toHaveLength(2);
    });
  });

  describe('notifications.adminCreateNotification admin ID check', () => {
    it('rejects missing or demo_admin_user ID instead of using hardcoded CUID', async () => {
      await expect(
        notificationsService.adminCreateNotification({ notification_type: 'PROMOTION' }, 'demo_admin_user'),
      ).rejects.toMatchObject({ statusCode: 401 });
      await expect(
        notificationsService.adminCreateNotification({ notification_type: 'PROMOTION' }, null),
      ).rejects.toMatchObject({ statusCode: 401 });
    });
  });

  describe('campaigns.resolveTargetDevices unsupported targets', () => {
    it('rejects BUSINESS_TYPE and COUNTRY with 400 instead of crashing Prisma', async () => {
      await expect(campaignsRepo.resolveTargetDevices('BUSINESS_TYPE', 'DEALER')).rejects.toMatchObject({ statusCode: 400 });
      await expect(campaignsRepo.resolveTargetDevices('COUNTRY', 'FR')).rejects.toMatchObject({ statusCode: 400 });
    });
  });

  describe('feedback CSV formula neutralization', () => {
    it('prefixes formula-triggering cells with a single quote', async () => {
      jest.spyOn(feedbackRepo, 'findAllFeedbackForExport').mockResolvedValue([
        {
          id: 'fb-1',
          user_id: 'u-1',
          device_id: null,
          product_id: null,
          bucket: 'PRODUCT',
          rating: 5,
          comment: '=cmd|"/C calc"!A0',
          created_at: '2026-12-24T00:00:00Z',
        },
      ]);

      const csv = await feedbackService.adminExportFeedbackCsv();
      expect(csv).toContain("\"'=cmd|\"\"/C calc\"\"!A0\"");
    });
  });

  describe('audit-logs filter validation', () => {
    it('rejects invalid action values and invalid dates with 422', async () => {
      await expect(auditLogsRepo.listAuditLogs({ action: 'REVOKE_SESSIONS' })).rejects.toMatchObject({ statusCode: 422 });
      await expect(auditLogsRepo.listAuditLogs({ from_date: 'not-a-date' })).rejects.toMatchObject({ statusCode: 422 });
    });

    it('extends date-only to_date to end of day UTC', async () => {
      jest.spyOn(prisma, '$transaction').mockResolvedValue([0, []]);
      const spy = jest.spyOn(prisma.auditLog, 'count').mockResolvedValue(0);
      jest.spyOn(prisma.auditLog, 'findMany').mockResolvedValue([]);

      await auditLogsRepo.listAuditLogs({ to_date: '2026-12-24' });
      expect(spy.mock.calls[0][0].where.created_at.lte.toISOString()).toBe('2026-12-24T23:59:59.999Z');
    });
  });

  describe('admin-users PATCH guards', () => {
    it('blocks self-deactivation and revokes sessions when role changes', async () => {
      jest.spyOn(adminUsersRepo, 'findAdminUserDetail').mockResolvedValue({
        id: 'adm-1', email: 'a@b.c', role: 'SUPER_ADMIN', is_active: true,
      });
      await expect(
        adminUsersService.updateAdminUser('adm-1', { is_active: false }, { actorId: 'adm-1' }),
      ).rejects.toMatchObject({ statusCode: 400 });

      jest.spyOn(adminUsersRepo, 'updateAdminUser').mockResolvedValue({
        id: 'adm-2', email: 'b@b.c', role: 'VIEWER', is_active: true,
      });
      const revokeSpy = jest.spyOn(adminUsersRepo, 'revokeAdminSessions').mockResolvedValue({ revokedCount: 2 });
      jest.spyOn(auditService, 'record').mockResolvedValue({});

      await adminUsersService.updateAdminUser('adm-2', { role: 'VIEWER' }, { actorId: 'adm-1' });
      expect(revokeSpy).toHaveBeenCalledWith('adm-2');
    });
  });

  describe('refresh token lifecycle guards', () => {
    it('rejects refresh for deactivated end user', async () => {
      jest.spyOn(authRepo, 'findRefreshTokenByHash').mockResolvedValue({
        id: 'rt-1', user_id: 'u-1', revoked_at: null, expires_at: new Date(Date.now() + 60000),
      });
      jest.spyOn(authRepo, 'findUserById').mockResolvedValue({ id: 'u-1', is_guest: false, is_active: false });

      await expect(authService.refresh({ refresh_token: 'raw' })).rejects.toMatchObject({ statusCode: 401 });
    });

    it('rejects refresh for deactivated business organization', async () => {
      jest.spyOn(businessAuthRepo, 'findBusinessRefreshTokenByHash').mockResolvedValue({
        id: 'bt-1', business_user_id: 'bu-1', revoked_at: null, expires_at: new Date(Date.now() + 60000),
      });
      jest.spyOn(businessAuthRepo, 'findBusinessUserById').mockResolvedValue({
        id: 'bu-1', role: 'DEALER', status: 'ACTIVE', organization: { approval_status: 'APPROVED', is_active: false },
      });

      await expect(businessAuthService.refresh({ refresh_token: 'raw' })).rejects.toMatchObject({ statusCode: 401 });
    });

    it('fails concurrent refresh rotation when updateMany updates 0 rows', async () => {
      const tx = {
        refreshToken: {
          updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          create: jest.fn(),
        },
      };
      jest.spyOn(prisma, '$transaction').mockImplementation((fn) => fn(tx));

      await expect(
        authRepo.rotateRefreshToken({ oldTokenId: 'rt-1', newTokenData: { user_id: 'u-1', token_hash: 'h', expires_at: new Date() } }),
      ).rejects.toMatchObject({ statusCode: 401 });
      expect(tx.refreshToken.create).not.toHaveBeenCalled();
    });
  });
});
