import { afterEach, expect, test, vi } from "vitest";
import { computeRatesFromUpstream, fetchMarketRates, ratesToAssetMap, TROY_OUNCE_GRAMS } from "@/lib/marketRates";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

test("computeRatesFromUpstream converts XAU/USD and FX rates into EGP accurately", () => {
  const xauUsd = 3000;
  const fx = { EGP: 50, EUR: 0.92, SAR: 3.75 };
  const rates = computeRatesFromUpstream(xauUsd, fx, "supabase", "2027-01-01T00:00:00Z");

  const rawGold24 = (xauUsd * 50) / TROY_OUNCE_GRAMS;
  expect(rates.gold_24).toBe(Math.round(rawGold24 * 100) / 100);
  expect(rates.gold_21).toBe(Math.round(rawGold24 * (21 / 24) * 100) / 100);
  expect(rates.gold_18).toBe(Math.round(rawGold24 * (18 / 24) * 100) / 100);
  expect(rates.usd).toBe(50);
  expect(rates.eur).toBe(Math.round((50 / 0.92) * 100) / 100);
  expect(rates.sar).toBe(Math.round((50 / 3.75) * 100) / 100);
  expect(ratesToAssetMap(rates).gold_21).toBe(rates.gold_21);

  expect(() => computeRatesFromUpstream(0, fx, "direct")).toThrow();
});

test("fetchMarketRates falls back cleanly to direct upstream APIs when Supabase is not configured", async () => {
  const mockFetch = vi.fn(async (url: string) => {
    if (url.includes("open.er-api.com")) {
      return new Response(JSON.stringify({ rates: { EGP: 49.5, EUR: 0.9, SAR: 3.75 } }), { status: 200 });
    }
    return new Response(JSON.stringify({ price: 3200, updatedAt: "2027-01-01T03:00:00Z" }), { status: 200 });
  });
  vi.stubGlobal("fetch", mockFetch);

  const rates = await fetchMarketRates();
  expect(rates.source).toBe("direct");
  expect(rates.usd).toBe(49.5);
  expect(rates.xauUsd).toBe(3200);
  expect(rates.gold_21).toBeGreaterThan(0);
  expect(mockFetch).toHaveBeenCalledTimes(2);
});
