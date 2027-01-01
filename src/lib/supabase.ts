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

export async function fetchCloudVault(userId: string, signal?: AbortSignal): Promise<CloudVaultRecord | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("masrofy_vault")
    .select("data, updated_at")
    .eq("user_id", userId)
    .abortSignal(signal ?? AbortSignal.timeout(10000))
    .maybeSingle();

  if (error) throw new Error("تعذر تحميل البيانات السحابية. تحقق من الاتصال وأعد المزامنة.");
  if (!data) return null;
  return data as CloudVaultRecord;
}

export async function saveCloudVault(userId: string, data: FinanceData, base: string | null): Promise<string> {
  if (!supabase) throw new Error("Supabase is not configured");
  const updated_at = new Date(Math.max(Date.now(), base ? Date.parse(base) + 1 : 0)).toISOString();
  const table = supabase.from("masrofy_vault");
  const query = base === null
    ? table.insert({ user_id: userId, data, updated_at })
    : table.update({ data, updated_at }).eq("user_id", userId).eq("updated_at", base);
  const result = await query.select("updated_at").abortSignal(AbortSignal.timeout(10000)).maybeSingle();
  if (result.error || !result.data) throw new Error("تعذر الحفظ أو تغيرت النسخة السحابية. أعد المزامنة لمراجعتها.");
  return result.data.updated_at;
}
