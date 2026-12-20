'use strict';

jest.mock('../../src/modules/claims/claims.repository');
jest.mock('../../src/modules/availability/availability.repository');
jest.mock('../../src/modules/pricing/pricing.repository');
jest.mock('../../src/core/services/businessPartnerAccess');
jest.mock('../../src/core/services/auditService');
jest.mock('../../src/core/services/fcmService');
jest.mock('../../src/core/utils/supabaseStorage');

const claimsService = require('../../src/modules/claims/claims.service');
const claimsRepository = require('../../src/modules/claims/claims.repository');
const { validateAttachmentFile } = require('../../src/modules/claims/claims.validation');
const availabilityService = require('../../src/modules/availability/availability.service');
const availabilityRepository = require('../../src/modules/availability/availability.repository');
const pricingService = require('../../src/modules/pricing/pricing.service');
const pricingRepository = require('../../src/modules/pricing/pricing.repository');
const { requireActiveBusinessPartner } = require('../../src/core/services/businessPartnerAccess');
const auditService = require('../../src/core/services/auditService');
const fcmService = require('../../src/core/services/fcmService');
const storage = require('../../src/core/utils/supabaseStorage');

const PARTNER_A = {
  id: 'buser-a',
  email: 'dealer-a@camso.local',
  display_name: 'Dealer A',
  role: 'DEALER',
  organization_id: 'org-a',
  organization: { id: 'org-a', name: 'Alpha Dealers', city: 'Lyon', country: 'FR' },
};

beforeEach(() => {
  jest.clearAllMocks();
  requireActiveBusinessPartner.mockResolvedValue(PARTNER_A);
  auditService.record.mockResolvedValue({});
  fcmService.sendMulticastNotification.mockResolvedValue({ successCount: 1 });
});

describe('Claims Portal service', () => {
  it('enforces strict organization isolation (403 on cross-org claim read)', async () => {
    claimsRepository.findById.mockResolvedValue({
      id: 'claim-other',
      organization_id: 'org-b',
      claim_number: 'CLM-2026-999999',
    });

    await expect(
      claimsService.getOrgClaimById({ id: 'buser-a', role: 'DEALER', organization_id: 'org-a' }, 'claim-other')
    ).rejects.toThrow(/do not have access/i);
  });

  it('validates photo vs invoice magic bytes', () => {
    const fakeBuffer = Buffer.from('not-an-image');
    expect(() =>
      validateAttachmentFile({ buffer: fakeBuffer, size: fakeBuffer.length }, 'PHOTO')
    ).toThrow(/PNG, JPEG, or WebP/i);

    const validPdf = Buffer.from('%PDF-1.4\n...');
    expect(() =>
      validateAttachmentFile({ buffer: validPdf, size: validPdf.length }, 'INVOICE')
    ).not.toThrow();
  });

  it('updates claim status, writes audit log, and dispatches FCM', async () => {
    claimsRepository.findById.mockResolvedValue({
      id: 'clm-1',
      claim_number: 'CLM-2026-123456',
      organization_id: 'org-a',
      status: 'SUBMITTED',
      resolution_notes: null,
    });
    claimsRepository.updateStatus.mockResolvedValue({
      id: 'clm-1',
      claim_number: 'CLM-2026-123456',
      organization_id: 'org-a',
      submitted_by_id: 'buser-a',
      product_name: 'XTR 770',
      description: 'Tread issue',
      status: 'APPROVED',
      resolution_notes: 'Replacement approved.',
      attachments: [],
      status_history: [{ id: 'h1', status: 'APPROVED', note: 'Approved', created_at: new Date() }],
      messages: [],
      created_at: new Date(),
      updated_at: new Date(),
    });
    claimsRepository.findOrgDeviceTokens.mockResolvedValue(['fcm-token-1']);

    const res = await claimsService.adminUpdateClaimStatus(
      'clm-1',
      { status: 'APPROVED', resolution_notes: 'Replacement approved.' },
      { id: 'admin-1', email: 'admin@camso.local' },
      {}
    );

    expect(res.status).toBe('APPROVED');
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'STATUS_CHANGE', entity_type: 'CLAIM', entity_id: 'clm-1' })
    );
    expect(fcmService.sendMulticastNotification).toHaveBeenCalledTimes(1);
  });
});

describe('Availability & Dealer Reverse Flow service', () => {
  it('aggregates warehouse and distributor stock for a product', async () => {
    availabilityRepository.findProductByIdOrPidOrSlug.mockResolvedValue({
      id: 'prod-1',
      pid: 'XTR-770',
      name: 'XTR 770',
    });
    availabilityRepository.findByProduct.mockResolvedValue([
      {
        id: 'av-1',
        organization_id: null,
        organization: null,
        stock_status: 'IN_STOCK',
        available_qty: 18,
        lead_time_days: 2,
        lead_time_label: '2 business days',
        updated_at: new Date(),
      },
      {
        id: 'av-2',
        organization_id: 'org-dist',
        organization: { id: 'org-dist', name: 'EuroDist', city: 'Lyon', country: 'FR' },
        stock_status: 'LOW_STOCK',
        available_qty: 4,
        lead_time_days: 4,
        lead_time_label: null,
        updated_at: new Date(),
      },
    ]);

    const summary = await availabilityService.getProductAvailability('XTR-770');
    expect(summary.stock_status).toBe('IN_STOCK');
    expect(summary.stock_quantity).toBe(18);
    expect(summary.distributors).toHaveLength(1);
    expect(summary.distributors[0].distributor_name).toBe('EuroDist');
  });

  it('submits dealer stock report reverse flow', async () => {
    availabilityRepository.findProductByIdOrPidOrSlug.mockResolvedValue({ id: 'prod-1', pid: 'XTR-770' });
    availabilityRepository.createReport.mockResolvedValue({
      id: 'rep-1',
      reference: 'STK-2026-AABBCC',
      organization_id: 'org-a',
      product_id: 'prod-1',
      product_name: 'XTR 770',
      product_code: 'XTR-770',
      stock_status: 'LOW_STOCK',
      stock_quantity: 3,
      lead_time: '5 days',
      location: 'Lyon Yard',
      notes: 'Restock requested',
      review_status: 'RECEIVED',
      created_at: new Date(),
      updated_at: new Date(),
    });

    const out = await availabilityService.submitDealerStockReport(PARTNER_A, {
      product_id: 'prod-1',
      product_name: 'XTR 770',
      stock_status: 'LOW_STOCK',
      stock_quantity: 3,
      lead_time: '5 days',
    });

    expect(out.reference).toBe('STK-2026-AABBCC');
    expect(out.stock_status).toBe('LOW_STOCK');
  });
});

describe('Pricing Updates & Price Sheets service', () => {
  it('signs private distributor price sheet URLs with 60s expiry', async () => {
    requireActiveBusinessPartner.mockResolvedValue({ ...PARTNER_A, role: 'DISTRIBUTOR' });
    pricingRepository.findSheetById.mockResolvedValue({
      id: 'sheet-1',
      title: 'EU Q4 Price List',
      media_asset: {
        url: 'supabase://camso-private/pricing-sheets/abc/eu_q4.pdf',
        filename: 'eu_q4.pdf',
        mime_type: 'application/pdf',
        size_bytes: 102400,
      },
    });
    storage.createSignedDownloadUrl.mockResolvedValue('https://signed.example/eu_q4.pdf?token=xyz');

    const res = await pricingService.downloadPartnerSheet({ id: 'dist-1', role: 'DISTRIBUTOR', organization_id: 'org-d' }, 'sheet-1');
    expect(res.expires_in).toBe(60);
    expect(res.download_url).toContain('https://signed.example');
    expect(storage.createSignedDownloadUrl).toHaveBeenCalledWith(
      'supabase://camso-private/pricing-sheets/abc/eu_q4.pdf',
      60
    );
  });
});
