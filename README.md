# True Margin Calculator

An e-commerce SKU can look profitable on a marketplace dashboard and still
lose money once returns come back. This dependency-free calculator works out
the **true contribution margin per order** after product cost, platform fees,
shipping, packaging, ad spend and COD/RTO losses — plus the **break-even
ROAS** an ad campaign has to beat.

Built by [Manjeet Ahuja](https://manjeetahuja.online) — WordPress/full-stack
web developer and e-commerce operator (Rajkot → Brisbane). Sample figures
only; no real store data.

## Run it

No build step, no dependencies. Open `index.html` in a browser, or serve the
folder with any static host:

```bash
npx serve .        # or: python3 -m http.server
```

The calculation core (`margin.js`) is a pure function that also runs in Node:

```js
const { calculateMargin } = require("./margin.js");

calculateMargin({
  price: 999,            // selling price collected on delivery
  cogs: 320,             // product cost per unit
  platformFeePct: 15,    // marketplace/platform fee, % of price
  shipping: 85,          // per shipment
  rtoRatePct: 20,        // % of orders placed that return undelivered
  adSpendPerOrder: 150,  // ad spend to acquire one order placed
  packaging: 25,         // per shipment
});
// → contributionPerOrderPlaced: 163.32, marginPct: 20.4,
//   breakEvenRoas: 3.19, profitPer100OrdersPlaced: 16332, …
```

## Formulas

Everything is calculated **per order placed**, because that is what ads buy
and what warehouses ship. Let `d = 1 − RTO rate` (delivered probability):

| Line | Formula | Why |
|---|---|---|
| Expected revenue | `price × d` | RTO orders collect nothing |
| COGS | `cogs × d` | Returned unit goes back into stock |
| Platform fee | `price × fee% × d` | Fee is refunded on RTO |
| Shipping | `shipping` | Paid on every shipment (return freight assumed included) |
| Packaging | `packaging` | Paid on every shipment |
| Ad spend | `adSpendPerOrder` | Paid to acquire every order placed |

```
contribution per order placed = expected revenue − all six cost lines above
margin %                      = contribution ÷ expected revenue
contribution per delivered    = contribution per order placed ÷ d   (RTO-loaded)
profit per 100 orders placed  = contribution per order placed × 100
```

**Break-even ROAS** uses booked revenue (price ÷ ad spend), the way ad
platforms report ROAS, before RTO losses:

```
max ad spend per order = contribution before ads
break-even ROAS        = price ÷ max ad spend per order
```

If contribution before ads is ≤ 0 the SKU loses money before advertising,
so no ROAS can break even — the calculator says so instead of printing a
meaningless number.

### Why RTO hurts twice

An RTO order loses the revenue *and* keeps the shipping, packaging and ad
costs. At a 20% RTO rate, a SKU that keeps ₹269.15 on a delivered order
keeps only ₹163.32 per order placed — the gap most seller dashboards hide.

## Sample SKUs (illustrative figures)

| SKU | Price | COGS | Fee | Ship | RTO | Ads | Pack | Contribution / order | Margin | Break-even ROAS | Profit / 100 orders |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| A · Kitchen gadget | ₹999 | ₹320 | 15% | ₹85 | 20% | ₹150 | ₹25 | **₹163.32** | 20.4% | 3.19× | ₹16,332 |
| B · Low-ticket accessory | ₹499 | ₹210 | 18% | ₹70 | 30% | ₹120 | ₹20 | **−₹70.57** | −20.2% | 10.10× | −₹7,057 |
| C · Prepaid-heavy store SKU | ₹1,499 | ₹520 | 3% | ₹99 | 5% | ₹220 | ₹35 | **₹533.33** | 37.5% | 1.99× | ₹53,333 |

SKU B is the classic trap: a healthy-looking ₹499 price point that loses
money on every order once 30% RTO and ₹120 acquisition cost are counted. It
would need a 10.1× ROAS just to break even.

## COD vs prepaid discount

`compareCodVsPrepaid` answers a question Indian stores argue about: is a
prepaid discount cheaper than COD RTO? The discount is paid on *every*
prepaid order; RTO is only paid on orders that come back.

```js
const { compareCodVsPrepaid } = require("./margin.js");
compareCodVsPrepaid({
  price: 999, cogs: 320, platformFeePct: 3, shipping: 85,
  rtoRatePct: 20,              // COD RTO
  adSpendPerOrder: 150, packaging: 25,
  prepaidDiscountPct: 10,      // "10% off prepaid"
  prepaidRtoRatePct: 5,        // prepaid returns (sample assumption)
  gatewayFeePct: 2,
});
// COD keeps ₹259.22/order placed, prepaid ₹247.44 — COD wins by ₹11.79.
// breakEvenDiscountPct: 8.7 — offer more than that and prepaid stops
// beating COD. At 30% COD RTO the same 10% discount wins by ₹53.12/order.
```

Sample figures only — your RTO, gateway fee and return rates decide it.

## Tests

```bash
node --test "tests/*.test.js"   # Node ≥ 18, no dependencies
```

12 tests cover the sample SKU, break-even ROAS (spending exactly the max ad
spend zeroes profit), 0% and 100% RTO edge cases, loss-making SKUs, the
no-break-even case, and input validation.

## Assumptions & limits

- Returned units are restockable; damaged-return write-offs are not modelled.
- Platform fee is fully refunded on RTO; some marketplaces keep fixed fees —
  add those to shipping/packaging if yours does.
- One shipping rate for all orders; no weight/zone slabs, GST/tax, payment
  gateway charges on prepaid orders, or fixed overheads. Contribution margin,
  not net profit.

## Roadmap

- Multi-SKU table with CSV import/export
- Sensitivity view: margin across RTO % × ad spend

Topics: `ecommerce` `shopify` `marketplace` `margin-calculator` `roas` `javascript`
