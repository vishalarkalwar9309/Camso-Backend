'use strict';

/**
 * Pure deterministic engineering calculation helpers for CAMSO technical tools.
 * Coefficients can be overridden at runtime via CalculatorConfig.coefficients in PostgreSQL.
 */

const DEFAULT_COEFFICIENTS = {
  PRESSURE_ADVISOR: {
    base_bar: 2.2,
    load_per_tyre_kg_divisor: 1200,
    max_bar: 8.5,
    min_bar: 1.5,
    speed_penalty_per_10kmh: 0.15,
    surface_adjustments: {
      'Paved / Concrete': 0.3,
      'Compacted Gravel': 0.1,
      'Soft Soil / Mud': -0.25,
      'Mixed Construction Site': 0.0,
    },
    dropdown_options: {
      application_surface: [
        'Paved / Concrete',
        'Compacted Gravel',
        'Soft Soil / Mud',
        'Mixed Construction Site',
      ],
    },
    bounds: {
      axle_load_kg: { min: 200, max: 60000 },
      tyre_count: { min: 1, max: 12 },
      operating_speed_kmh: { min: 1, max: 65 },
    },
    safety_information: [
      'Measure and adjust inflation pressure when tyres are cold.',
      'Never exceed rim or sidewall maximum pressure ratings.',
    ],
  },
  TKPH_SELECTOR: {
    ambient_baseline_c: 38,
    ambient_temp_slope: 0.012,
    dropdown_options: {
      tyre_size: ['10-16.5', '12-16.5', '14-17.5', '15.5-25', '17.5-25', '20.5-25'],
    },
    bounds: {
      empty_tyre_load_t: { min: 0.2, max: 80 },
      loaded_tyre_load_t: { min: 0.3, max: 120 },
      cycle_distance_km: { min: 0.05, max: 50 },
      cycles_per_hour: { min: 0.5, max: 60 },
      ambient_temp_c: { min: -20, max: 60 },
    },
    safety_information: [
      'Select tyres with a rated TKPH equal to or greater than the computed site TKPH.',
      'High ambient temperatures accelerate heat buildup in continuous haul cycles.',
    ],
  },
  LOCS_CALCULATOR: {
    reference_divisor: 1500,
    class_multipliers: {
      'Skid Steer': 1.0,
      'Compact Wheel Loader': 1.15,
      'Telehandler': 1.1,
      'Backhoe Loader': 1.05,
    },
    dropdown_options: {
      equipment_class: ['Skid Steer', 'Compact Wheel Loader', 'Telehandler', 'Backhoe Loader'],
    },
    bounds: {
      operating_load_kg: { min: 100, max: 40000 },
      travel_speed_kmh: { min: 1, max: 50 },
      haul_distance_m: { min: 5, max: 10000 },
    },
    safety_information: [
      'High LOCS severity scores require deep-tread or solid compound tyres to prevent thermal degradation.',
    ],
  },
  MHE_INTENSITY_CALCULATOR: {
    surface_multipliers: {
      'Smooth Concrete': 1.0,
      'Asphalt / Yard': 1.15,
      'Rough / Debris': 1.35,
      'Cold Storage / Wet': 1.2,
    },
    dropdown_options: {
      surface_condition: ['Smooth Concrete', 'Asphalt / Yard', 'Rough / Debris', 'Cold Storage / Wet'],
    },
    bounds: {
      cycles_per_shift: { min: 1, max: 1000 },
      shift_duration_hrs: { min: 1, max: 24 },
    },
    safety_information: [
      'Continuous multi-shift heavy MHE operation benefits from non-marking or high-duty solid tyres.',
    ],
  },
};

function round2(n) {
  return Math.round(n * 100) / 100;
}

function calculatePressureAdvisor(inputs, config = {}) {
  const coeff = { ...DEFAULT_COEFFICIENTS.PRESSURE_ADVISOR, ...(config.coefficients || {}) };
  const axleLoadKg = Number(inputs.axle_load_kg);
  const tyreCount = Number(inputs.tyre_count);
  const speedKmh = inputs.operating_speed_kmh != null ? Number(inputs.operating_speed_kmh) : 15;
  const surface = inputs.application_surface || 'Mixed Construction Site';
  const unit = String(inputs.unit || 'bar').toLowerCase() === 'psi' ? 'psi' : 'bar';

  const loadPerTyreKg = axleLoadKg / tyreCount;
  const baseBar = coeff.base_bar + loadPerTyreKg / coeff.load_per_tyre_kg_divisor;
  const speedAdj = Math.max(0, (speedKmh - 15) / 10) * coeff.speed_penalty_per_10kmh;
  const surfaceAdj = (coeff.surface_adjustments && coeff.surface_adjustments[surface]) || 0;

  const rawBar = Math.min(coeff.max_bar, Math.max(coeff.min_bar, baseBar + speedAdj + surfaceAdj));
  const recBar = round2(rawBar);
  const recPsi = round2(recBar * 14.5038);

  const primaryValue = unit === 'psi' ? recPsi.toFixed(1) : recBar.toFixed(2);
  return {
    primary_label: 'Recommended Cold Inflation Pressure',
    primary_value: primaryValue,
    primary_unit: unit,
    summary: `Based on ${round2(loadPerTyreKg)} kg per tyre on ${surface} at ${speedKmh} km/h.`,
    metrics: [
      { label: 'Pressure (bar)', value: recBar.toFixed(2), unit: 'bar' },
      { label: 'Pressure (psi)', value: recPsi.toFixed(1), unit: 'psi' },
      { label: 'Load Per Tyre', value: round2(loadPerTyreKg).toString(), unit: 'kg' },
    ],
    safety_information: config.safety_information?.length
      ? config.safety_information
      : DEFAULT_COEFFICIENTS.PRESSURE_ADVISOR.safety_information,
    explanatory_notes: [
      `Surface factor applied for ${surface}.`,
      inputs.tyre_size ? `Reference tyre size: ${inputs.tyre_size}.` : 'Verify against tyre sidewall max load/pressure.',
    ],
    recommendations: [
      recBar >= 5.0
        ? 'High-load application: consider heavy-duty or solid construction tyres.'
        : 'Standard pneumatic or reinforced radial construction tyres are suitable.',
    ],
  };
}

function calculateTkph(inputs, config = {}) {
  const coeff = { ...DEFAULT_COEFFICIENTS.TKPH_SELECTOR, ...(config.coefficients || {}) };
  const emptyLoad = Number(inputs.empty_tyre_load_t);
  const loadedLoad = Number(inputs.loaded_tyre_load_t);
  const cycleKm = Number(inputs.cycle_distance_km);
  const cyclesPerHr = Number(inputs.cycles_per_hour);
  const ambientC = Number(inputs.ambient_temp_c);

  const meanLoadT = (emptyLoad + loadedLoad) / 2;
  const meanSpeedKmh = cycleKm * cyclesPerHr;
  const basicTkph = meanLoadT * meanSpeedKmh;
  const tempFactor =
    ambientC > coeff.ambient_baseline_c
      ? 1 + (ambientC - coeff.ambient_baseline_c) * coeff.ambient_temp_slope
      : 1.0;
  const siteTkph = round2(basicTkph * tempFactor);

  const dutyBand = siteTkph >= 120 ? 'Severe Thermal Duty' : siteTkph >= 60 ? 'Heavy Haul Duty' : 'Standard Duty';

  return {
    primary_label: 'Required Site TKPH',
    primary_value: siteTkph.toFixed(1),
    primary_unit: 'TKPH',
    summary: `${dutyBand} — Mean load ${round2(meanLoadT)} t × ${round2(meanSpeedKmh)} km/h (temp factor ${round2(tempFactor)}x).`,
    metrics: [
      { label: 'Mean Tyre Load (Qm)', value: round2(meanLoadT).toString(), unit: 't' },
      { label: 'Average Work Speed (Vm)', value: round2(meanSpeedKmh).toString(), unit: 'km/h' },
      { label: 'Basic TKPH', value: round2(basicTkph).toString(), unit: 'TKPH' },
      { label: 'Ambient Factor', value: round2(tempFactor).toString(), unit: 'x' },
    ],
    safety_information: config.safety_information?.length
      ? config.safety_information
      : DEFAULT_COEFFICIENTS.TKPH_SELECTOR.safety_information,
    explanatory_notes: [
      `Ambient temperature evaluated against ${coeff.ambient_baseline_c}°C baseline.`,
      inputs.tyre_size ? `Target size: ${inputs.tyre_size}.` : 'Confirm selected tyre rating exceeds Site TKPH.',
    ],
    recommendations: [
      siteTkph >= 120
        ? 'Use heat-resistant compound / solid or deep-lug radial tyres and monitor shift intervals.'
        : 'Select CAMSO tyres with rated TKPH above the required site TKPH.',
    ],
  };
}

function calculateLocs(inputs, config = {}) {
  const coeff = { ...DEFAULT_COEFFICIENTS.LOCS_CALCULATOR, ...(config.coefficients || {}) };
  const loadKg = Number(inputs.operating_load_kg);
  const speedKmh = Number(inputs.travel_speed_kmh);
  const distanceM = Number(inputs.haul_distance_m);
  const equipClass = inputs.equipment_class || 'Skid Steer';

  const classMult = (coeff.class_multipliers && coeff.class_multipliers[equipClass]) || 1.0;
  const speedMs = (speedKmh * 1000) / 3600;
  const cycleMinutes = round2((distanceM / Math.max(speedMs, 0.1)) / 60);
  const locsIndex = round2(((loadKg * speedKmh * Math.sqrt(distanceM / 100)) / coeff.reference_divisor) * classMult);
  const severity = locsIndex >= 80 ? 'HIGH' : locsIndex >= 35 ? 'MODERATE' : 'LOW';

  return {
    primary_label: 'LOCS Severity Index',
    primary_value: locsIndex.toFixed(1),
    primary_unit: severity,
    summary: `${severity} cycle severity for ${equipClass} carrying ${loadKg} kg over ${distanceM} m at ${speedKmh} km/h.`,
    metrics: [
      { label: 'Severity Tier', value: severity, unit: null },
      { label: 'Est. One-Way Transit', value: cycleMinutes.toString(), unit: 'min' },
      { label: 'Class Multiplier', value: classMult.toString(), unit: 'x' },
    ],
    safety_information: config.safety_information?.length
      ? config.safety_information
      : DEFAULT_COEFFICIENTS.LOCS_CALCULATOR.safety_information,
    explanatory_notes: [
      'LOCS combines operating load, travel velocity, haul distance, and machine class.',
    ],
    recommendations: [
      severity === 'HIGH'
        ? 'Severe-duty solid or premium bias/radial tyres recommended for sidewall and tread life.'
        : 'Standard compact construction tread patterns are well suited for this duty cycle.',
    ],
  };
}

function calculateMheIntensity(inputs, config = {}) {
  const coeff = { ...DEFAULT_COEFFICIENTS.MHE_INTENSITY_CALCULATOR, ...(config.coefficients || {}) };
  const cyclesPerShift = Number(inputs.cycles_per_shift);
  const shiftHours = Number(inputs.shift_duration_hrs);
  const surface = inputs.surface_condition || 'Smooth Concrete';

  const cyclesPerHour = round2(cyclesPerShift / shiftHours);
  const surfaceMult = (coeff.surface_multipliers && coeff.surface_multipliers[surface]) || 1.0;
  const intensityScore = round2(cyclesPerHour * surfaceMult * 4.5);
  const rating = intensityScore >= 75 ? 'SEVERE' : intensityScore >= 45 ? 'HEAVY' : intensityScore >= 20 ? 'MEDIUM' : 'LIGHT';

  return {
    primary_label: 'MHE Intensity Score',
    primary_value: intensityScore.toFixed(1),
    primary_unit: rating,
    summary: `${rating} intensity (${cyclesPerHour} cycles/hr on ${surface}).`,
    metrics: [
      { label: 'Cycles Per Hour', value: cyclesPerHour.toString(), unit: 'cycles/hr' },
      { label: 'Surface Multiplier', value: surfaceMult.toString(), unit: 'x' },
      { label: 'Duty Classification', value: rating, unit: null },
    ],
    safety_information: config.safety_information?.length
      ? config.safety_information
      : DEFAULT_COEFFICIENTS.MHE_INTENSITY_CALCULATOR.safety_information,
    explanatory_notes: [
      `Evaluated across ${shiftHours}-hour shift with ${cyclesPerShift} handling cycles.`,
    ],
    recommendations: [
      rating === 'SEVERE' || rating === 'HEAVY'
        ? 'High-duty resilient solid tyres recommended to minimize heat buildup and downtime.'
        : 'Standard cushion or resilient MHE tyres are appropriate.',
    ],
  };
}

module.exports = {
  DEFAULT_COEFFICIENTS,
  calculatePressureAdvisor,
  calculateTkph,
  calculateLocs,
  calculateMheIntensity,
};
