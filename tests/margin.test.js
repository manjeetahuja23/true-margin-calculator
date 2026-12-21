const { test } = require("node:test");
const assert = require("node:assert/strict");
const { calculateMargin } = require("../margin.js");

const close = (actual, expected, eps = 1e-9) =>
  assert.ok(Math.abs(actual - expected) < eps, `${actual} ≈ ${expected}`);

const sample = {
  price: 999, cogs: 320, platformFeePct: 15, shipping: 85,
  rtoRatePct: 20, adSpendPerOrder: 150, packaging: 25,
};

test("sample SKU: contribution, margin % and profit per 100 orders", () => {
  const r = calculateMargin(sample);
  // d=0.8; revenue 799.20; costs 256 + 119.88 + 85 + 25 + 150 = 635.88
  close(r.expectedRevenuePerOrderPlaced, 799.2);
  close(r.contributionPerOrderPlaced, 163.32);
  close(r.contributionPerDeliveredOrder, 204.15);
  close(r.marginPct, (163.32 / 799.2) * 100);
  close(r.profitPer100OrdersPlaced, 16332);
  assert.equal(r.isProfitable, true);
});

test("break-even ROAS: spending exactly maxAdSpendPerOrder zeroes profit", () => {
  const r = calculateMargin(sample);
  close(r.maxAdSpendPerOrder, 313.32);
  close(r.breakEvenRoas, 999 / 313.32);
  const atBreakEven = calculateMargin({
    ...sample, adSpendPerOrder: r.maxAdSpendPerOrder,
  });
  close(atBreakEven.contributionPerOrderPlaced, 0);
  close(atBreakEven.currentRoas, r.breakEvenRoas);
});

test("zero RTO reduces to the plain delivered-order margin", () => {
  const r = calculateMargin({ ...sample, rtoRatePct: 0 });
  // 999 − 320 − 149.85 − 85 − 25 − 150
  close(r.contributionPerOrderPlaced, 269.15);
  close(r.contributionPerDeliveredOrder, 269.15);
  assert.equal(r.expectedRtoPer100, 0);
});

test("RTO hurts twice: lost revenue, shipping/packaging/ads still paid", () => {
  const noRto = calculateMargin({ ...sample, rtoRatePct: 0 });
  const rto = calculateMargin(sample);
  assert.ok(rto.contributionPerOrderPlaced < noRto.contributionPerOrderPlaced);
  // Shipping, packaging and ad spend are NOT scaled by delivered rate.
  assert.equal(rto.costsPerOrderPlaced.shipping, 85);
  assert.equal(rto.costsPerOrderPlaced.packaging, 25);
  assert.equal(rto.costsPerOrderPlaced.adSpend, 150);
  // COGS and platform fee ARE scaled (restock / fee refunded).
  close(rto.costsPerOrderPlaced.cogs, 320 * 0.8);
  close(rto.costsPerOrderPlaced.platformFee, 999 * 0.15 * 0.8);
});

test("100% RTO: everything shipped comes back, only sunk costs remain", () => {
  const r = calculateMargin({ ...sample, rtoRatePct: 100 });
  close(r.expectedRevenuePerOrderPlaced, 0);
  close(r.contributionPerOrderPlaced, -(85 + 25 + 150));
  assert.equal(r.contributionPerDeliveredOrder, null);
  assert.equal(r.marginPct, null);
  assert.equal(r.isProfitable, false);
});

test("loss-making SKU: negative contribution, break-even ROAS above current", () => {
  const r = calculateMargin({
    price: 499, cogs: 210, platformFeePct: 18, shipping: 70,
    rtoRatePct: 30, adSpendPerOrder: 120, packaging: 20,
  });
  close(r.contributionPerOrderPlaced, -70.574);
  assert.equal(r.isProfitable, false);
  assert.ok(r.breakEvenRoas > r.currentRoas);
});

test("no break-even exists when contribution before ads is ≤ 0", () => {
  const r = calculateMargin({
    price: 300, cogs: 250, platformFeePct: 20, shipping: 80,
    rtoRatePct: 0, adSpendPerOrder: 0, packaging: 20,
  });
  assert.ok(r.contributionBeforeAds < 0);
  assert.equal(r.breakEvenRoas, null);
  assert.equal(r.currentRoas, null); // zero ad spend
});

test("validation rejects nonsense instead of returning NaN", () => {
  assert.throws(() => calculateMargin({ ...sample, price: 0 }), TypeError);
  assert.throws(() => calculateMargin({ ...sample, cogs: -1 }), TypeError);
  assert.throws(() => calculateMargin({ ...sample, rtoRatePct: 101 }), TypeError);
  assert.throws(() => calculateMargin({ ...sample, shipping: NaN }), TypeError);
});

const { compareCodVsPrepaid } = require("../margin.js");

// Own-store SKU: ₹999, 3% platform/payment costs on COD, 20% COD RTO.
const ownStore = {
  price: 999, cogs: 320, platformFeePct: 3, shipping: 85,
  rtoRatePct: 20, adSpendPerOrder: 150, packaging: 25,
};

test("10% prepaid discount can lose to 20% COD RTO", () => {
  const r = compareCodVsPrepaid({
    ...ownStore, prepaidDiscountPct: 10, prepaidRtoRatePct: 5, gatewayFeePct: 2,
  });
  // COD: 799.20 − 256 − 23.98 − 85 − 25 − 150
  close(r.cod.contributionPerOrderPlaced, 259.224);
  // Prepaid ₹899.10, 5% RTO: 854.15 − 304 − 42.71 (3%+2%) − 85 − 25 − 150
  close(r.prepaid.contributionPerOrderPlaced, 247.43775, 1e-6);
  assert.equal(r.winner, "cod");
  assert.ok(r.differencePerOrderPlaced < 0);
});

test("break-even discount is where prepaid exactly matches COD", () => {
  const r = compareCodVsPrepaid({
    ...ownStore, prepaidDiscountPct: 10, prepaidRtoRatePct: 5, gatewayFeePct: 2,
  });
  assert.ok(r.breakEvenDiscountPct > 8 && r.breakEvenDiscountPct < 9);
  const atBreakEven = compareCodVsPrepaid({
    ...ownStore, prepaidDiscountPct: r.breakEvenDiscountPct,
    prepaidRtoRatePct: 5, gatewayFeePct: 2,
  });
  close(atBreakEven.differencePerOrderPlaced, 0, 1e-6);
});

test("at 30% COD RTO the same 10% prepaid discount wins clearly", () => {
  const r = compareCodVsPrepaid({
    ...ownStore, rtoRatePct: 30,
    prepaidDiscountPct: 10, prepaidRtoRatePct: 5, gatewayFeePct: 2,
  });
  assert.equal(r.winner, "prepaid");
  assert.ok(r.differencePer100OrdersPlaced > 4000);
});

test("compare validates its extra inputs", () => {
  assert.throws(() => compareCodVsPrepaid({
    ...ownStore, prepaidDiscountPct: 101, prepaidRtoRatePct: 5,
  }), TypeError);
  assert.throws(() => compareCodVsPrepaid({
    ...ownStore, prepaidDiscountPct: 10,
  }), TypeError);
});
