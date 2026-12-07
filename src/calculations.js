const MAX_MONEY = 1_000_000_000_000;

export function calculateROI({ initialCost, monthlyBenefit, monthlyRecurring, months }) {
  const valid = [initialCost, monthlyBenefit, monthlyRecurring, months].every(Number.isFinite)
    && initialCost >= 0 && initialCost <= MAX_MONEY
    && monthlyBenefit >= 0 && monthlyBenefit <= MAX_MONEY
    && monthlyRecurring >= 0 && monthlyRecurring <= MAX_MONEY
    && Number.isInteger(months) && months >= 1 && months <= 120;
  if (!valid) return { valid: false, totalBenefit: 0, totalCost: 0, net: 0, roi: null, payback: null };

  const totalBenefit = monthlyBenefit * months;
  const totalCost = initialCost + monthlyRecurring * months;
  const net = totalBenefit - totalCost;
  const roi = totalCost > 0 ? (net / totalCost) * 100 : null;
  const payback = monthlyBenefit > monthlyRecurring
    ? initialCost / (monthlyBenefit - monthlyRecurring)
    : null;
  return { valid: true, totalBenefit, totalCost, net, roi, payback };
}

export function calculateTCO({ implementation, training, licensePerSeat, seats, monthlySupport, years }) {
  const valid = [implementation, training, licensePerSeat, seats, monthlySupport, years].every(Number.isFinite)
    && implementation >= 0 && implementation <= MAX_MONEY
    && training >= 0 && training <= MAX_MONEY
    && licensePerSeat >= 0 && licensePerSeat <= MAX_MONEY
    && Number.isInteger(seats) && seats >= 1 && seats <= 100_000
    && monthlySupport >= 0 && monthlySupport <= MAX_MONEY
    && Number.isInteger(years) && years >= 1 && years <= 10;
  if (!valid) return { valid: false, months: 0, oneTime: 0, recurring: 0, total: 0 };

  const months = years * 12;
  const oneTime = implementation + training;
  const recurring = (licensePerSeat * seats + monthlySupport) * months;
  const total = oneTime + recurring;
  if (!Number.isFinite(total) || total > Number.MAX_SAFE_INTEGER) {
    return { valid: false, months: 0, oneTime: 0, recurring: 0, total: 0 };
  }
  return { valid: true, months, oneTime, recurring, total };
}

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

/** Project cost: sum(quantity x unitCost) + contingency%. Rounded to 2 decimals per line and in total. */
export function calculateProjectCost({ items, contingencyPct }) {
  const fail = { valid: false, lines: [], subtotal: 0, contingency: 0, total: 0 };
  if (!Array.isArray(items) || items.length < 1 || items.length > 50) return fail;
  if (!Number.isFinite(contingencyPct) || contingencyPct < 0 || contingencyPct > 100) return fail;
  const lines = [];
  for (const { quantity, unitCost } of items) {
    if (![quantity, unitCost].every(Number.isFinite)) return fail;
    if (quantity < 0 || quantity > 1_000_000_000 || unitCost < 0 || unitCost > MAX_MONEY) return fail;
    lines.push(round2(quantity * unitCost));
  }
  const subtotal = round2(lines.reduce((sum, line) => sum + line, 0));
  const contingency = round2(subtotal * contingencyPct / 100);
  const total = round2(subtotal + contingency);
  if (!Number.isFinite(total) || total > Number.MAX_SAFE_INTEGER) return fail;
  return { valid: true, lines, subtotal, contingency, total };
}

/** Weighted score per vendor on a 0-5 scale: sum(weight x score) / sum(weight). Inputs are the user's own. */
export function calculateVendorScores({ criteria, vendorCount }) {
  const fail = { valid: false, totals: [], weightSum: 0 };
  if (!Number.isInteger(vendorCount) || vendorCount < 2 || vendorCount > 4) return fail;
  if (!Array.isArray(criteria) || criteria.length < 1 || criteria.length > 20) return fail;
  let weightSum = 0;
  for (const { weight, scores } of criteria) {
    if (!Number.isFinite(weight) || weight < 0 || weight > 100) return fail;
    if (!Array.isArray(scores) || scores.length < vendorCount) return fail;
    for (let v = 0; v < vendorCount; v += 1) {
      if (!Number.isFinite(scores[v]) || scores[v] < 0 || scores[v] > 5) return fail;
    }
    weightSum += weight;
  }
  if (weightSum <= 0) return fail;
  const totals = Array.from({ length: vendorCount }, (_, v) =>
    round2(criteria.reduce((sum, { weight, scores }) => sum + weight * scores[v], 0) / weightSum));
  return { valid: true, totals, weightSum };
}
