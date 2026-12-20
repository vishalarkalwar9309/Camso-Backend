'use strict';

jest.mock('../../src/modules/tools/tools.repository');
jest.mock('../../src/modules/calculations/calculations.service');
jest.mock('../../src/core/services/auditService');

const {
  calculatePressureAdvisor,
  calculateTkph,
  calculateLocs,
  calculateMheIntensity,
} = require('../../src/modules/tools/tools.formulas');
const toolsService = require('../../src/modules/tools/tools.service');
const toolsRepository = require('../../src/modules/tools/tools.repository');
const calculationsService = require('../../src/modules/calculations/calculations.service');

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Technical calculator pure formulas', () => {
  it('computes Pressure Advisor in bar and psi accurately', () => {
    const barRes = calculatePressureAdvisor({
      axle_load_kg: 4800,
      tyre_count: 2,
      operating_speed_kmh: 25,
      application_surface: 'Paved / Concrete',
      unit: 'bar',
    });
    expect(barRes.primary_unit).toBe('bar');
    expect(Number(barRes.primary_value)).toBeGreaterThan(2.5);
    expect(barRes.metrics).toHaveLength(3);

    const psiRes = calculatePressureAdvisor({
      axle_load_kg: 4800,
      tyre_count: 2,
      operating_speed_kmh: 25,
      application_surface: 'Paved / Concrete',
      unit: 'psi',
    });
    expect(psiRes.primary_unit).toBe('psi');
    expect(Number(psiRes.primary_value)).toBeCloseTo(Number(barRes.primary_value) * 14.5038, 0);
  });

  it('computes TKPH with ambient temperature adjustment above 38C', () => {
    const cool = calculateTkph({
      empty_tyre_load_t: 4,
      loaded_tyre_load_t: 8,
      cycle_distance_km: 1.5,
      cycles_per_hour: 6,
      ambient_temp_c: 25,
    });
    const hot = calculateTkph({
      empty_tyre_load_t: 4,
      loaded_tyre_load_t: 8,
      cycle_distance_km: 1.5,
      cycles_per_hour: 6,
      ambient_temp_c: 48,
    });
    // Qm = 6, Vm = 9 => basic TKPH = 54.0
    expect(Number(cool.primary_value)).toBe(54);
    expect(Number(hot.primary_value)).toBeGreaterThan(54);
  });

  it('computes LOCS severity index and tier', () => {
    const res = calculateLocs({
      operating_load_kg: 6500,
      travel_speed_kmh: 20,
      haul_distance_m: 400,
      equipment_class: 'Compact Wheel Loader',
    });
    expect(res.primary_label).toBe('LOCS Severity Index');
    expect(['LOW', 'MODERATE', 'HIGH']).toContain(res.primary_unit);
    expect(Number(res.primary_value)).toBeGreaterThan(0);
  });

  it('computes MHE Intensity score and duty classification', () => {
    const res = calculateMheIntensity({
      cycles_per_shift: 160,
      shift_duration_hrs: 8,
      surface_condition: 'Rough / Debris',
    });
    expect(res.primary_label).toBe('MHE Intensity Score');
    expect(['LIGHT', 'MEDIUM', 'HEAVY', 'SEVERE']).toContain(res.primary_unit);
    expect(Number(res.primary_value)).toBeGreaterThan(0);
  });
});

describe('toolsService selectors, execution & history', () => {
  it('merges fitment rule products and attribute-matched catalogue items in product selector', async () => {
    toolsRepository.findFitmentRules.mockResolvedValue([
      {
        product_type: 'tires',
        application: 'Construction',
        recommended_product_ids: ['prod-rule-1'],
      },
    ]);
    toolsRepository.findActiveProductsByIds.mockResolvedValue([
      {
        id: 'prod-rule-1',
        pid: 'SKS-10-16.5',
        name: 'SKS 753',
        slug: 'sks-753',
        applications: ['Construction'],
        compatible_equipment: ['Skid Steer'],
        category: { id: 'cat-1', name: 'Skid Steer Tires', slug: 'skid-steer-tires' },
        images: [],
        specifications: [],
      },
    ]);
    toolsRepository.findActiveProducts.mockResolvedValue([]);

    const items = await toolsService.runProductSelector({ product_type: 'tires', application: 'Construction' });
    expect(items).toHaveLength(1);
    expect(items[0].pid).toBe('SKS-10-16.5');
  });

  it('executes calculator via DB config and validates input ranges', async () => {
    toolsRepository.findCalculatorConfig.mockResolvedValue(null);
    toolsRepository.findActiveProducts.mockResolvedValue([]);

    const out = await toolsService.executeCalculator('PRESSURE_ADVISOR', {
      axle_load_kg: 3000,
      tyre_count: 2,
      unit: 'bar',
    });
    expect(out.primary_unit).toBe('bar');

    await expect(
      toolsService.executeCalculator('PRESSURE_ADVISOR', { axle_load_kg: 5, tyre_count: 2 })
    ).rejects.toThrow();
  });

  it('maps Flutter calculation history contract onto calculationsService', async () => {
    calculationsService.saveCalculation.mockResolvedValue({
      id: 'calc-1',
      calculation_type: 'TKPH_SELECTOR',
      title: 'TKPH Selector',
      inputs: { empty_tyre_load_t: 4 },
      created_at: '2026-12-20T00:00:00.000Z',
    });

    const saved = await toolsService.saveCalculationHistory(
      { id: 'user-1', is_guest: false },
      {
        tool_code: 'TKPH_SELECTOR',
        tool_name: 'TKPH Selector',
        inputs: { empty_tyre_load_t: 4 },
        input_summary: '4t',
        result_summary: '54 TKPH',
        result: { primary_value: '54.0', primary_unit: 'TKPH' },
      }
    );

    expect(saved.id).toBe('calc-1');
    expect(saved.tool_code).toBe('TKPH_SELECTOR');
    expect(calculationsService.saveCalculation).toHaveBeenCalledTimes(1);
  });
});
