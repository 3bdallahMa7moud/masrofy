import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { FinanceData } from "@/types";

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || "";
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export interface CloudVaultRecord {
  data: unknown;
  updated_at: string;
}

export async function fetchCloudVault(userId: string): Promise<CloudVaultRecord | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("masrofy_vault")
    .select("data, updated_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return data as CloudVaultRecord;
}

export async function saveCloudVault(userId: string, financeData: FinanceData): Promise<string> {
  if (!supabase) throw new Error("Supabase is not configured");
  const updatedAt = new Date().toISOString();
  const { error } = await supabase.from("masrofy_vault").upsert(
    {
      user_id: userId,
      data: financeData,
      updated_at: updatedAt,
    },
    { onConflict: "user_id" },
  );
  if (error) throw error;
  return updatedAt;
}
