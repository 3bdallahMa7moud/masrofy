// Supabase Edge Function: market-rates
// Deploy with: supabase functions deploy market-rates
// Fetches global USD/EUR/SAR -> EGP and XAU/USD -> 24K/21K/18K EGP/gram with 15-min DB cache.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const TROY_OUNCE_GRAMS = 31.1034768;
const CACHE_TTL_MS = 15 * 60 * 1000;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Content-Type": "application/json; charset=utf-8",
};

interface RatesPayload {
  usd: number;
  eur: number;
  sar: number;
  gold_24: number;
  gold_21: number;
  gold_18: number;
  xauUsd: number;
  updatedAt: string;
  source: "supabase";
  cached?: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

async function fetchUpstream(): Promise<RatesPayload> {
  const [fxRes, goldRes] = await Promise.all([
    fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(8000) }),
    fetch("https://api.gold-api.com/price/XAU", { signal: AbortSignal.timeout(8000) }),
  ]);

  if (!fxRes.ok) throw new Error(`FX upstream failed: ${fxRes.status}`);
  if (!goldRes.ok) throw new Error(`Gold upstream failed: ${goldRes.status}`);

  const fxJson = await fxRes.json();
  const goldJson = await goldRes.json();

  const egpPerUsd = Number(fxJson?.rates?.EGP);
  const eurPerUsd = Number(fxJson?.rates?.EUR);
  const sarPerUsd = Number(fxJson?.rates?.SAR);
  const xauUsd = Number(goldJson?.price);

  if (![egpPerUsd, eurPerUsd, sarPerUsd, xauUsd].every((n) => Number.isFinite(n) && n > 0)) {
    throw new Error("Invalid upstream numbers");
  }

  const gold24 = (xauUsd * egpPerUsd) / TROY_OUNCE_GRAMS;
  return {
    usd: round2(egpPerUsd),
    eur: round2(egpPerUsd / eurPerUsd),
    sar: round2(egpPerUsd / sarPerUsd),
    gold_24: round2(gold24),
    gold_21: round2(gold24 * (21 / 24)),
    gold_18: round2(gold24 * (18 / 24)),
    xauUsd: round2(xauUsd),
    updatedAt: new Date().toISOString(),
    source: "supabase",
    cached: false,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const admin = url && serviceKey ? createClient(url, serviceKey) : null;
  let stale: RatesPayload | null = null;

  if (admin) {
    const { data } = await admin
      .from("market_rates")
      .select("rates, updated_at")
      .eq("id", "latest")
      .maybeSingle();

    if (data?.rates && data.updated_at) {
      stale = { ...(data.rates as RatesPayload), updatedAt: data.updated_at, source: "supabase", cached: true };
      const ageMs = Date.now() - Date.parse(data.updated_at);
      if (ageMs < CACHE_TTL_MS) {
        return new Response(JSON.stringify(stale), { headers: corsHeaders });
      }
    }
  }

  try {
    const fresh = await fetchUpstream();
    if (admin) {
      await admin.from("market_rates").upsert({
        id: "latest",
        rates: fresh,
        updated_at: fresh.updatedAt,
      });
    }
    return new Response(JSON.stringify(fresh), { headers: corsHeaders });
  } catch (error) {
    if (stale) {
      return new Response(JSON.stringify({ ...stale, cached: true }), { headers: corsHeaders });
    }
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Failed to fetch market rates" }),
      { status: 502, headers: corsHeaders },
    );
  }
});
