'use strict';

require('dotenv').config();
const { prisma } = require('../src/config/database');
const { DEFAULT_COEFFICIENTS } = require('../src/modules/tools/tools.formulas');

/**
 * Idempotent P3 seed script:
 * - Regional CSR dealer contacts (FR, DE, IT, US, GB)
 * - Default CalculatorConfig baselines for all 4 calculators
 */
async function seedP3() {
  const csrDealers = [
    {
      name: 'CAMSO France Regional CSR Desk',
      type: 'DISTRIBUTOR',
      address: '14 Rue de la Logistique',
      city: 'Lyon',
      state: 'Auvergne-Rhône-Alpes',
      country: 'FR',
      geo_lat: 45.764043,
      geo_lng: 4.835659,
      phone: '+33-4-7200-1100',
      email: 'csr.france@camso.local',
      has_csr: true,
      is_active: true,
    },
    {
      name: 'CAMSO Germany Regional CSR Desk',
      type: 'DISTRIBUTOR',
      address: 'Industriestrasse 28',
      city: 'Munich',
      state: 'Bavaria',
      country: 'DE',
      geo_lat: 48.135125,
      geo_lng: 11.581981,
      phone: '+49-89-4100-2200',
      email: 'csr.germany@camso.local',
      has_csr: true,
      is_active: true,
    },
    {
      name: 'CAMSO Italy Regional CSR Desk',
      type: 'DISTRIBUTOR',
      address: 'Via Milano 42',
      city: 'Bologna',
      state: 'Emilia-Romagna',
      country: 'IT',
      geo_lat: 44.494887,
      geo_lng: 11.342616,
      phone: '+39-051-600-3300',
      email: 'csr.italy@camso.local',
      has_csr: true,
      is_active: true,
    },
    {
      name: 'CAMSO North America CSR Desk',
      type: 'DISTRIBUTOR',
      address: '2633 Rue MacPherson',
      city: 'Magog',
      state: 'Quebec',
      country: 'CA',
      geo_lat: 45.266700,
      geo_lng: -72.150000,
      phone: '+1-800-555-0199',
      email: 'csr.na@camso.local',
      has_csr: true,
      is_active: true,
    },
  ];

  for (const csr of csrDealers) {
    const existing = await prisma.dealer.findFirst({
      where: { name: csr.name, country: csr.country },
    });
    if (!existing) {
      await prisma.dealer.create({ data: csr });
    }
  }

  for (const [toolType, cfg] of Object.entries(DEFAULT_COEFFICIENTS)) {
    await prisma.calculatorConfig.upsert({
      where: { tool_type: toolType },
      update: {},
      create: {
        tool_type: toolType,
        formula_configured: true,
        dropdown_options: cfg.dropdown_options || {},
        bounds: cfg.bounds || {},
        coefficients: cfg,
        safety_information: cfg.safety_information || [],
        specification_notes: 'CEAT CAMSO reference engineering baseline.',
        is_active: true,
      },
    });
  }

  console.log('P3 seed completed (CSR dealers + CalculatorConfig baselines).');
}

if (require.main === module) {
  seedP3()
    .catch((err) => {
      console.error('P3 seed failed:', err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}

module.exports = { seedP3 };
