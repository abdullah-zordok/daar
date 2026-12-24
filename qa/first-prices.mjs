// The arithmetic checks were worked out by hand on the first demo prices.
// Pinning those here keeps them about the rules, whatever the shop charges today.
import { catalog, firstPrices, firstShipping, shippingRates } from '../domain.ts'
for (const v of catalog) v.price = firstPrices[v.p] * 100 + (v.id % 2) * 2500
shippingRates.splice(0, 4, ...firstShipping)
