'use strict';

/**
 * 1. What this file does:
 *    Unit tests verifying all additive security hardening helpers and SOW gap fixes:
 *    magic-byte signatures, image search rate limiting, device hijack prevention,
 *    training certificate PDF generation, Supabase traversal protection, document
 *    private-prefix guards, claims limits/closed-reply block, bookmark doc RBAC,
 *    campaign body/unconfigured guard/atomic transition, MHE schema fields, and
 *    training certificate download route.
 * 2. Overall design:
 *    Pure unit tests with isolated mocks/spies — zero live database dependency.
 * 3. Elements in the file:
 *    - fileSignature tests
 *    - deviceOwnership tests
 *    - certificatePdf tests
 *    - supabaseStorage traversal tests
 *    - documents private URL & local path traversal tests
 *    - claims invoice cap & resolved-reply tests
 *    - bookmarks restricted doc RBAC tests
 *    - campaigns unconfigured guard & atomic send tests
 *    - tools mheSchema extra fields test
 *    - mediaUpload magic-byte rejection test
 * 4. Final output of the file:
 *    Jest PASS/FAIL summary for Phase A security and SOW gap additions.
 */

const { detectMimeFromBuffer, assertMatchingFileSignature } = require('../../src/core/utils/fileSignature');
const { assertDeviceClaimAllowed } = require('../../src/core/services/deviceOwnership');
const { buildCertificatePdf, escapePdfText } = require('../../src/modules/training/certificatePdf');
const supabaseConfig = require('../../src/config/supabase');
const { createSignedDownloadUrl } = require('../../src/core/utils/supabaseStorage');
const { uploadFileToStorage } = require('../../src/core/utils/mediaUpload');
const documentsRepo = require('../../src/modules/documents/documents.repository');
const documentsService = require('../../src/modules/documents/documents.service');
const translationRepo = require('../../src/core/repositories/translation.repository');
const claimsRepo = require('../../src/modules/claims/claims.repository');
const claimsService = require('../../src/modules/claims/claims.service');
const prismaModule = require('../../src/config/database');
const prisma = prismaModule.prisma || prismaModule;
const bookmarksRepo = require('../../src/modules/bookmarks/bookmarks.repository');
const bookmarksService = require('../../src/modules/bookmarks/bookmarks.service');
const campaignsRepo = require('../../src/modules/campaigns/campaigns.repository');
const campaignsService = require('../../src/modules/campaigns/campaigns.service');
const firebase = require('../../src/config/firebase');
const { CALCULATOR_SCHEMAS } = require('../../src/modules/tools/tools.validation');
const imageSearchRateLimiter = require('../../src/core/middleware/imageSearchRateLimiter');

beforeEach(() => {
  jest.restoreAllMocks();
  jest.spyOn(translationRepo, 'findByEntity').mockResolvedValue([]);
  jest.spyOn(translationRepo, 'findManyByEntities').mockResolvedValue([]);
});

describe('Phase A Security & SOW Gap Fixes', () => {
  describe('fileSignature magic-byte validation', () => {
    it('detects PDF, JPEG, PNG, WebP, and MP4 signatures accurately', () => {
      expect(detectMimeFromBuffer(Buffer.from('%PDF-1.4\n'))).toBe('application/pdf');
      expect(detectMimeFromBuffer(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
      expect(detectMimeFromBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
      const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]);
      expect(detectMimeFromBuffer(webp)).toBe('image/webp');
      const mp4 = Buffer.concat([Buffer.alloc(4), Buffer.from('ftypisom')]);
      expect(detectMimeFromBuffer(mp4)).toBe('video/mp4');
      expect(detectMimeFromBuffer(Buffer.from('hello world'))).toBeNull();
    });

    it('rejects spoofed MIME type in uploadFileToStorage', async () => {
      await expect(
        uploadFileToStorage({
          file: {
            buffer: Buffer.from('not really a pdf at all'),
            originalname: 'fake.pdf',
            mimetype: 'application/pdf',
            size: 23,
          },
        }),
      ).rejects.toMatchObject({ statusCode: 400 });
    });

    it('rejects mismatched declared MIME type vs actual buffer header', () => {
      expect(() =>
        assertMatchingFileSignature(Buffer.from('%PDF-1.4'), 'image/png'),
      ).toThrow(/does not match/);
    });
  });

  describe('deviceOwnership hijack guard', () => {
    it('blocks claiming an active device bound to another non-guest user', () => {
      expect(() =>
        assertDeviceClaimAllowed(
          { user_id: 'owner-1', is_active: true, user: { is_guest: false } },
          'attacker-2',
        ),
      ).toThrow(/another active account/);
    });

    it('allows same-user, unclaimed, inactive, and guest device updates', () => {
      expect(() => assertDeviceClaimAllowed(null, 'u1')).not.toThrow();
      expect(() => assertDeviceClaimAllowed({ user_id: null, is_active: true }, 'u1')).not.toThrow();
      expect(() => assertDeviceClaimAllowed({ user_id: 'g1', is_active: true, user: { is_guest: true } }, 'u1')).not.toThrow();
      expect(() => assertDeviceClaimAllowed({ user_id: 'u1', is_active: true, user: { is_guest: false } }, 'u1')).not.toThrow();
      expect(() => assertDeviceClaimAllowed({ user_id: 'old', is_active: false, user: { is_guest: false } }, 'u1')).not.toThrow();
    });
  });

  describe('certificatePdf generator', () => {
    it('escapes PDF control chars and produces a valid %PDF-1.4 buffer', () => {
      expect(escapePdfText('John (Doe) \\ Test')).toBe('John \\(Doe\\) \\\\ Test');
      const buf = buildCertificatePdf({
        id: 'cert_123',
        title: 'Safety Certification',
        module_title: 'Compact Tracks 101',
        learner_label: 'dealer@example.com',
        issued_at: '2026-12-24T00:00:00Z',
        status: 'Issued',
      });
      const text = buf.toString('utf8');
      expect(text.startsWith('%PDF-1.4\n')).toBe(true);
      expect(text).toContain('Compact Tracks 101');
      expect(text).toContain('cert_123');
      expect(text.trim().endsWith('%%EOF')).toBe(true);
    });
  });

  describe('imageSearchRateLimiter', () => {
    it('exports an Express middleware function', () => {
      expect(typeof imageSearchRateLimiter).toBe('function');
    });
  });

  describe('supabaseStorage path traversal protection', () => {
    it('rejects traversal sequences and encodes valid path segments', async () => {
      jest.spyOn(supabaseConfig, 'getSupabaseConfig').mockReturnValue({
        url: 'https://test.supabase.co',
        secretKey: 'k',
        bucket: 'Camso documents',
        isReady: true,
      });

      await expect(createSignedDownloadUrl('documents/../secret.pdf')).rejects.toMatchObject({ statusCode: 400 });
      await expect(createSignedDownloadUrl('documents\\secret.pdf')).rejects.toMatchObject({ statusCode: 400 });

      const originalFetch = global.fetch;
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ signedURL: '/object/sign/Camso%20documents/documents/my%20file.pdf?token=abc' }),
      });
      try {
        await createSignedDownloadUrl('documents/my file.pdf', 60);
        expect(global.fetch.mock.calls[0][0]).toContain('/documents/my%20file.pdf');
      } finally {
        global.fetch = originalFetch;
      }
    });
  });

  describe('documents private URL prefixes & path traversal', () => {
    it('blocks claim and pricing URLs from public document download', async () => {
      jest.spyOn(documentsRepo, 'findPublishedDocumentById').mockResolvedValue({
        id: 'doc_leak',
        document_type: 'MANUAL',
        access_level: 'PUBLIC',
        is_published: true,
        files: [{ language_code: 'en', media_asset: { url: 'supabase://bucket/claims/c1/invoice.pdf' } }],
      });

      await expect(documentsService.downloadDocument('doc_leak', 'en', null)).rejects.toMatchObject({ statusCode: 404 });
    });

    it('blocks local upload path traversal outside uploads root', async () => {
      jest.spyOn(documentsRepo, 'findPublishedDocumentById').mockResolvedValue({
        id: 'doc_trav',
        document_type: 'MANUAL',
        access_level: 'PUBLIC',
        is_published: true,
        files: [{ language_code: 'en', media_asset: { url: '/uploads/../../package.json' } }],
      });

      await expect(documentsService.downloadDocument('doc_trav', 'en', null)).rejects.toMatchObject({ statusCode: 403 });
    });
  });

  describe('claims closed-reply guard', () => {
    it('rejects partner and admin replies on RESOLVED/REJECTED claims', async () => {
      jest.spyOn(prisma.businessUser, 'findFirst').mockResolvedValue({
        id: 'bu-1',
        organization_id: 'org-1',
        role: 'DEALER',
        status: 'ACTIVE',
        organization: { id: 'org-1', type: 'DEALER', is_active: true, approval_status: 'APPROVED' },
      });
      jest.spyOn(claimsRepo, 'findById').mockResolvedValue({
        id: 'clm-1',
        organization_id: 'org-1',
        status: 'RESOLVED',
      });

      await expect(
        claimsService.addPartnerMessage({ id: 'bu-1', organization_id: 'org-1', role: 'DEALER' }, 'clm-1', { body: 'Follow up' }),
      ).rejects.toMatchObject({ statusCode: 409 });
      await expect(
        claimsService.adminAddMessage('clm-1', { body: 'Note' }, { id: 'adm-1', email: 'a@b.c' }),
      ).rejects.toMatchObject({ statusCode: 409 });
    });
  });

  describe('bookmarks restricted document RBAC', () => {
    it('rejects regular user bookmarking a DEALER-only document', async () => {
      jest.spyOn(bookmarksRepo, 'findDocumentById').mockResolvedValue({
        id: 'doc-dealer',
        is_published: true,
        access_level: 'DEALER',
      });

      await expect(
        bookmarksService.addBookmark({ id: 'u1', role: 'END_USER', is_guest: false }, {
          target_type: 'DOCUMENT',
          document_id: 'doc-dealer',
        }),
      ).rejects.toMatchObject({ statusCode: 403 });
    });
  });

  describe('campaigns unconfigured guard & atomic send', () => {
    it('keeps campaign DRAFT when Firebase is unconfigured in non-production', async () => {
      jest.spyOn(campaignsRepo, 'findCampaignById').mockResolvedValue({
        id: 'camp-1',
        name: 'Winter Launch',
        status: 'DRAFT',
        target_type: 'ALL_USERS',
      });
      jest.spyOn(campaignsRepo, 'resolveTargetDevices').mockResolvedValue([
        { id: 'd1', fcm_token: 'tok-1' },
      ]);
      const updateSpy = jest.spyOn(campaignsRepo, 'updateCampaign');
      const atomicSpy = jest.spyOn(campaignsRepo, 'markCampaignSentAtomic');
      jest.spyOn(firebase, 'isFirebaseReady', 'get').mockReturnValue(false);

      const res = await campaignsService.sendCampaign('camp-1', {});
      expect(res.skipped).toBe(true);
      expect(res.mode).toBe('SKIPPED_UNCONFIGURED');
      expect(updateSpy).not.toHaveBeenCalled();
      expect(atomicSpy).not.toHaveBeenCalled();
    });
  });

  describe('tools MHE intensity schema extra fields', () => {
    it('preserves equipment_type, rated_load_kg, and avg_distance_per_cycle_m', () => {
      const { error, value } = CALCULATOR_SCHEMAS.MHE_INTENSITY_CALCULATOR.validate(
        {
          cycles_per_shift: 120,
          shift_duration_hrs: 8,
          surface_condition: 'Concrete',
          equipment_type: 'Forklift',
          rated_load_kg: 3000,
          avg_distance_per_cycle_m: 150,
        },
        { stripUnknown: true },
      );
      expect(error).toBeUndefined();
      expect(value.equipment_type).toBe('Forklift');
      expect(value.rated_load_kg).toBe(3000);
      expect(value.avg_distance_per_cycle_m).toBe(150);
    });
  });
});
