import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateROI, calculateTCO, calculateProjectCost, calculateVendorScores } from '../src/calculations.js';

test('ROI documented example: net benefit, ROI, and payback', () => {
  const result = calculateROI({ initialCost: 100_000_000, monthlyBenefit: 20_000_000, monthlyRecurring: 5_000_000, months: 12 });
  assert.equal(result.valid, true);
  assert.equal(result.totalBenefit, 240_000_000);
  assert.equal(result.totalCost, 160_000_000);
  assert.equal(result.net, 80_000_000);
  assert.equal(result.roi, 50);
  assert.equal(result.payback, 100_000_000 / 15_000_000);
});

test('ROI avoids division by zero and reports no payback when monthly net benefit is zero', () => {
  const result = calculateROI({ initialCost: 0, monthlyBenefit: 0, monthlyRecurring: 0, months: 12 });
  assert.equal(result.valid, true);
  assert.equal(result.roi, null);
  assert.equal(result.payback, null);
  assert.equal(result.net, 0);
});

test('ROI with zero upfront cost and positive monthly benefit has zero payback', () => {
  const result = calculateROI({ initialCost: 0, monthlyBenefit: 10, monthlyRecurring: 2, months: 12 });
  assert.equal(result.payback, 0);
});

test('ROI identifies negative net benefit and unreached payback', () => {
  const result = calculateROI({ initialCost: 10_000_000, monthlyBenefit: 5_000, monthlyRecurring: 7_000, months: 12 });
  assert.equal(result.net, -10_024_000);
  assert.ok(result.roi < -99 && result.roi > -100);
  assert.equal(result.payback, null);
});

test('ROI rejects negative, non-finite, and out-of-range horizon values', () => {
  for (const input of [
    { initialCost: -1, monthlyBenefit: 1, monthlyRecurring: 0, months: 12 },
    { initialCost: 1, monthlyBenefit: Infinity, monthlyRecurring: 0, months: 12 },
    { initialCost: 1, monthlyBenefit: 1, monthlyRecurring: 0, months: 0 },
    { initialCost: 1_000_000_000_001, monthlyBenefit: 1, monthlyRecurring: 0, months: 12 },
  ]) assert.equal(calculateROI(input).valid, false);
});

test('TCO documented example separates upfront and recurring cost', () => {
  const result = calculateTCO({ implementation: 50_000_000, training: 10_000_000, licensePerSeat: 500_000, seats: 10, monthlySupport: 1_000_000, years: 3 });
  assert.deepEqual(result, { valid: true, months: 36, oneTime: 60_000_000, recurring: 216_000_000, total: 276_000_000 });
});

test('TCO respects horizon and number of users', () => {
  const result = calculateTCO({ implementation: 0, training: 0, licensePerSeat: 100_000, seats: 2, monthlySupport: 50_000, years: 1 });
  assert.equal(result.months, 12);
  assert.equal(result.recurring, 3_000_000);
  assert.equal(result.total, 3_000_000);
});

test('TCO rejects negative costs, non-finite values, and out-of-range users or years', () => {
  for (const input of [
    { implementation: -1, training: 0, licensePerSeat: 0, seats: 1, monthlySupport: 0, years: 1 },
    { implementation: 0, training: 0, licensePerSeat: 0, seats: 0, monthlySupport: 0, years: 1 },
    { implementation: 0, training: 0, licensePerSeat: 0, seats: 1, monthlySupport: 0, years: 11 },
    { implementation: 0, training: 0, licensePerSeat: 0, seats: 1.5, monthlySupport: 0, years: 1 },
  ]) assert.equal(calculateTCO(input).valid, false);
});

test('TCO rejects combinations whose total exceeds the safe precision range', () => {
  const result = calculateTCO({ implementation: 0, training: 0, licensePerSeat: 1_000_000_000_000, seats: 100_000, monthlySupport: 0, years: 10 });
  assert.equal(result.valid, false);
});

test('Project cost documented example: lines, subtotal, contingency, total', () => {
  const r = calculateProjectCost({ items: [{ quantity: 10, unitCost: 1500 }, { quantity: 2.5, unitCost: 4000 }], contingencyPct: 10 });
  assert.deepEqual(r, { valid: true, lines: [15000, 10000], subtotal: 25000, contingency: 2500, total: 27500 });
});

test('Project cost rounds to 2 decimals and allows zero contingency', () => {
  const r = calculateProjectCost({ items: [{ quantity: 3, unitCost: 0.335 }], contingencyPct: 0 });
  assert.equal(r.valid, true);
  assert.equal(r.subtotal, 1.01);
  assert.equal(r.total, 1.01);
});

test('Project cost rejects empty, negative, non-finite, oversized, and bad contingency input', () => {
  const ok = { quantity: 1, unitCost: 1 };
  for (const input of [
    { items: [], contingencyPct: 0 },
    { items: [{ quantity: -1, unitCost: 1 }], contingencyPct: 0 },
    { items: [{ quantity: NaN, unitCost: 1 }], contingencyPct: 0 },
    { items: [{ quantity: 1, unitCost: 1_000_000_000_001 }], contingencyPct: 0 },
    { items: [ok], contingencyPct: 101 },
    { items: [ok], contingencyPct: -1 },
    { items: Array(51).fill(ok), contingencyPct: 0 },
    { items: [{ quantity: 1_000_000_000, unitCost: 1_000_000_000_000 }], contingencyPct: 100 },
  ]) assert.equal(calculateProjectCost(input).valid, false);
});

test('Vendor scores: weighted average on a 0-5 scale', () => {
  const r = calculateVendorScores({ vendorCount: 2, criteria: [{ weight: 3, scores: [5, 2] }, { weight: 1, scores: [1, 4] }] });
  assert.deepEqual(r, { valid: true, totals: [4, 2.5], weightSum: 4 });
});

test('Vendor scores ignore scores beyond vendorCount and handle zero-weight criteria', () => {
  const r = calculateVendorScores({ vendorCount: 2, criteria: [{ weight: 0, scores: [5, 5, 5, 5] }, { weight: 2, scores: [3, 1, 0, 0] }] });
  assert.deepEqual(r.totals, [3, 1]);
});

test('Vendor scores reject zero total weight, out-of-range scores, and bad counts', () => {
  for (const input of [
    { vendorCount: 2, criteria: [{ weight: 0, scores: [1, 1] }] },
    { vendorCount: 2, criteria: [{ weight: 1, scores: [6, 1] }] },
    { vendorCount: 2, criteria: [{ weight: 1, scores: [-1, 1] }] },
    { vendorCount: 1, criteria: [{ weight: 1, scores: [1] }] },
    { vendorCount: 5, criteria: [{ weight: 1, scores: [1, 1, 1, 1, 1] }] },
    { vendorCount: 2, criteria: [{ weight: 1, scores: [1] }] },
    { vendorCount: 2, criteria: [] },
  ]) assert.equal(calculateVendorScores(input).valid, false);
});
