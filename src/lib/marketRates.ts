import type { AssetKind } from "@/types";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

export const TROY_OUNCE_GRAMS = 31.1034768;
const CLIENT_CACHE_KEY = "masrofy.market.rates.v1";
const CLIENT_CACHE_TTL_MS = 15 * 60 * 1000;

export interface MarketRates {
  usd: number;
  eur: number;
  sar: number;
  gold_24: number;
  gold_21: number;
  gold_18: number;
  xauUsd: number;
  updatedAt: string;
  source: "supabase" | "direct";
  cached?: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function computeRatesFromUpstream(
  xauUsd: number,
  fxRates: Record<string, number>,
  source: MarketRates["source"],
  updatedAt = new Date().toISOString(),
): MarketRates {
  const egp = Number(fxRates?.EGP);
  const eur = Number(fxRates?.EUR);
  const sar = Number(fxRates?.SAR);
  if (![xauUsd, egp, eur, sar].every((n) => Number.isFinite(n) && n > 0)) {
    throw new Error("بيانات أسعار السوق غير صالحة.");
  }
  const gold24 = (xauUsd * egp) / TROY_OUNCE_GRAMS;
  return {
    usd: round2(egp),
    eur: round2(egp / eur),
    sar: round2(egp / sar),
    gold_24: round2(gold24),
    gold_21: round2(gold24 * (21 / 24)),
    gold_18: round2(gold24 * (18 / 24)),
    xauUsd: round2(xauUsd),
    updatedAt,
    source,
  };
}

function isValidRates(raw: unknown): raw is MarketRates {
  if (!raw || typeof raw !== "object") return false;
  const r = raw as Record<string, unknown>;
  return ["usd", "eur", "sar", "gold_24", "gold_21", "gold_18"].every(
    (k) => typeof r[k] === "number" && Number.isFinite(r[k]) && (r[k] as number) > 0,
  );
}

export function readCachedMarketRates(): MarketRates | null {
  try {
    const raw = localStorage.getItem(CLIENT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; rates?: unknown };
    if (!parsed.savedAt || Date.now() - parsed.savedAt > CLIENT_CACHE_TTL_MS) return null;
    return isValidRates(parsed.rates) ? parsed.rates : null;
  } catch {
    return null;
  }
}

function writeCachedMarketRates(rates: MarketRates) {
  try {
    localStorage.setItem(CLIENT_CACHE_KEY, JSON.stringify({ savedAt: Date.now(), rates }));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Tier 1: Supabase Edge Function (`market-rates`) with 15-min server cache & zero CORS issues.
 * Tier 2: Direct browser fallback to open public feeds when Edge Function isn't deployed or offline-local mode.
 */
export async function fetchMarketRates(force = false): Promise<MarketRates> {
  if (!force) {
    const cached = readCachedMarketRates();
    if (cached) return { ...cached, cached: true };
  }

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.functions.invoke("market-rates");
      if (!error && isValidRates(data)) {
        const result: MarketRates = {
          ...data,
          source: "supabase",
          updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : new Date().toISOString(),
        };
        writeCachedMarketRates(result);
        return result;
      }
    } catch {
      // Fall through cleanly to direct public feed if Edge Function is not yet deployed.
    }
  }

  const [fxRes, goldRes] = await Promise.all([
    fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(8000) }),
    fetch("https://api.gold-api.com/price/XAU", { signal: AbortSignal.timeout(8000) }),
  ]);
  if (!fxRes.ok || !goldRes.ok) {
    throw new Error("تعذر جلب أسعار السوق حالياً. تحقق من الاتصال أو عدّل الأسعار يدوياً.");
  }
  const [fxJson, goldJson] = await Promise.all([fxRes.json(), goldRes.json()]);
  const result = computeRatesFromUpstream(
    Number(goldJson?.price),
    (fxJson?.rates ?? {}) as Record<string, number>,
    "direct",
    typeof goldJson?.updatedAt === "string" ? goldJson.updatedAt : new Date().toISOString(),
  );
  writeCachedMarketRates(result);
  return result;
}

export function priceForAssetKind(rates: MarketRates | null, kind: AssetKind): number | null {
  if (!rates || kind === "other") return null;
  const val = rates[kind];
  return typeof val === "number" && Number.isFinite(val) && val > 0 ? val : null;
}

export function ratesToAssetMap(rates: Pick<MarketRates, "usd" | "eur" | "sar" | "gold_24" | "gold_21" | "gold_18">): Partial<Record<AssetKind, number>> {
  return {
    usd: rates.usd,
    eur: rates.eur,
    sar: rates.sar,
    gold_24: rates.gold_24,
    gold_21: rates.gold_21,
    gold_18: rates.gold_18,
  };
}
