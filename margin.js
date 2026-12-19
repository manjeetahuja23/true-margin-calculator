/**
 * true-margin-calculator — pure calculation core.
 *
 * Works in the browser (window.TrueMargin) and in Node (module.exports),
 * with no dependencies. All money values are in a single currency unit;
 * the caller decides whether that is ₹, $, A$, …
 *
 * Model (per order *placed*):
 *   d            = 1 − RTO rate          (probability an order is delivered)
 *   revenue      = price × d             (RTO orders collect nothing)
 *   COGS         = cogs × d              (returned unit is restocked)
 *   platform fee = price × fee% × d      (fee is refunded on RTO)
 *   shipping     = shipping              (paid on every shipment;
 *                                         return freight assumed included)
 *   packaging    = packaging             (paid on every shipment)
 *   ad spend     = adSpendPerOrder       (paid to acquire every order placed)
 *
 *   contribution per order placed
 *     = revenue − COGS − fee − shipping − packaging − ad spend
 *
 * Break-even ROAS is expressed on *booked* revenue (price ÷ ad spend),
 * the way ad platforms report ROAS, before RTO losses:
 *   max ad spend per order = contribution before ads
 *   break-even ROAS        = price ÷ max ad spend per order
 * If contribution before ads is ≤ 0, no ROAS can break even (null).
 */
(function (global) {
  "use strict";

  function validate(input) {
    var money = ["price", "cogs", "shipping", "adSpendPerOrder", "packaging"];
    money.forEach(function (key) {
      var v = input[key];
      if (typeof v !== "number" || !isFinite(v) || v < 0) {
        throw new TypeError(key + " must be a finite number ≥ 0");
      }
    });
    ["platformFeePct", "rtoRatePct"].forEach(function (key) {
      var v = input[key];
      if (typeof v !== "number" || !isFinite(v) || v < 0 || v > 100) {
        throw new TypeError(key + " must be between 0 and 100");
      }
    });
    if (input.price === 0) throw new TypeError("price must be > 0");
  }

  /**
   * @param {object} input
   * @param {number} input.price            Selling price collected on delivery
   * @param {number} input.cogs             Product cost per unit
   * @param {number} input.platformFeePct   Marketplace/platform fee, % of price
   * @param {number} input.shipping         Shipping cost per shipment
   * @param {number} input.rtoRatePct       COD/RTO rate, % of orders placed
   * @param {number} input.adSpendPerOrder  Ad spend to acquire one order placed
   * @param {number} input.packaging        Packaging cost per shipment
   * @returns {object} breakdown + headline metrics (see README for formulas)
   */
  function calculateMargin(input) {
    validate(input);

    var d = 1 - input.rtoRatePct / 100; // delivered probability
    var feeRate = input.platformFeePct / 100;

    var expectedRevenue = input.price * d;
    var expectedCogs = input.cogs * d;
    var expectedFee = input.price * feeRate * d;
    var shipping = input.shipping;
    var packaging = input.packaging;
    var adSpend = input.adSpendPerOrder;

    var contributionBeforeAds =
      expectedRevenue - expectedCogs - expectedFee - shipping - packaging;
    var contributionPerOrderPlaced = contributionBeforeAds - adSpend;

    return {
      deliveredRate: d,
      expectedRevenuePerOrderPlaced: expectedRevenue,
      costsPerOrderPlaced: {
        cogs: expectedCogs,
        platformFee: expectedFee,
        shipping: shipping,
        packaging: packaging,
        adSpend: adSpend,
        total: expectedCogs + expectedFee + shipping + packaging + adSpend,
      },
      contributionBeforeAds: contributionBeforeAds,
      // Headline outputs
      contributionPerOrderPlaced: contributionPerOrderPlaced,
      // RTO losses loaded onto the orders that actually deliver:
      contributionPerDeliveredOrder:
        d > 0 ? contributionPerOrderPlaced / d : null,
      marginPct:
        expectedRevenue > 0
          ? (contributionPerOrderPlaced / expectedRevenue) * 100
          : null,
      breakEvenRoas:
        contributionBeforeAds > 0 ? input.price / contributionBeforeAds : null,
      maxAdSpendPerOrder: contributionBeforeAds,
      currentRoas: adSpend > 0 ? input.price / adSpend : null,
      profitPer100OrdersPlaced: contributionPerOrderPlaced * 100,
      expectedDeliveredPer100: d * 100,
      expectedRtoPer100: (1 - d) * 100,
      isProfitable: contributionPerOrderPlaced > 0,
    };
  }

  var api = { calculateMargin: calculateMargin };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.TrueMargin = api;
})(typeof window !== "undefined" ? window : globalThis);
