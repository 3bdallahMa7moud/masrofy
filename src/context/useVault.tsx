import { useCallback, useEffect, useRef, useState } from "react";
import type { FinanceData } from "@/types";
import { buildBackupPayload, createEmptyData, parseBackup, STORAGE_KEY } from "@/lib/storage";
import { computeVaultDiff, mergeVaultData } from "@/lib/merge";
import { readLegacy, readVault, reconciliation, writeVault, type Snapshot } from "@/lib/vault";
import { fetchCloudVault, saveCloudVault } from "@/lib/supabase";
import { downloadFile } from "@/lib/csv";
import type { CloudSyncState } from "./FinanceContext";

function download(data: FinanceData, label: string) {
  downloadFile("masrofy-" + label + "-" + Date.now() + ".json", buildBackupPayload(data), "application/json");
}

export function useVault(userId: string | null) {
  const owner = userId ?? "local";
  const [data, render] = useState(createEmptyData);
  const dataRef = useRef(data);
  const saved = useRef<Snapshot | null>(null);
  const [ready, setReady] = useState(false);
  const [syncState, status] = useState<CloudSyncState>("loading");
  const [syncError, report] = useState<string | null>(null);
  const [lastSyncedAt, stamp] = useState<string | null>(null);
  const [conflict, choose] = useState<{ remote: FinanceData | null; base: string | null } | null>(null);
  const [localError, warn] = useState("");
  const [busy, setBusy] = useState(false);
  const queue = useRef(Promise.resolve());
  const pending = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const reading = useRef<AbortController | null>(null);
  const active = useRef(false);
  const checkpoint = useRef(false);

  const display = useCallback((next: FinanceData) => {
    dataRef.current = next;
    render(next);
  }, []);

  // All writes share a queue. Only the exact revision read by this tab may be replaced.
  const persist = useCallback(async (next: FinanceData, base: string | null, dirty: boolean, backup = false) => {
    try {
      saved.current = await writeVault(owner, { data: next, base, dirty, revision: saved.current?.revision ?? 0 }, backup);
      warn("");
    } catch (error) {
      warn(error instanceof Error && error.message.includes("تبويب") ? error.message : "فشل الحفظ المحلي. نزّل نسخة قبل إغلاق التطبيق وتحقق من مساحة التخزين.");
      throw error;
    }
  }, [owner]);

  const enqueue = useCallback((job: () => Promise<void>) => {
    pending.current++;
    setBusy(true);
    queue.current = queue.current.then(job).catch((err) => {
      status("error");
      report(err instanceof Error ? err.message : "تعذرت المزامنة. أعد المحاولة عند الاتصال.");
    }).finally(() => {
      if (!--pending.current) setBusy(false);
    });
    return queue.current;
  }, []);

  const syncNow = useCallback(() => enqueue(async () => {
    if (!active.current || conflict) return;
    report(null);
    if (!ready) {
      warn("");
      const snapshot = await readVault(owner);
      if (!active.current) return;
      saved.current = snapshot;
      if (snapshot) {
        display(snapshot.data);
        stamp(snapshot.base);
        setReady(true);
      } else if (!userId) {
        const initial = readLegacy() ?? createEmptyData();
        display(initial);
        await persist(initial, null, false);
        setReady(true);
      }
    } else if (saved.current?.data !== dataRef.current) {
      await persist(dataRef.current, saved.current?.base ?? null, !!userId, checkpoint.current);
      checkpoint.current = false;
    }
    if (!userId) { status("local"); return; }
    status("syncing");
    const local = saved.current;
    const controller = new AbortController();
    reading.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    const row = await fetchCloudVault(userId, controller.signal).finally(() => {
      clearTimeout(timeout);
      reading.current = null;
    });
    if (!active.current || (local && local.data !== dataRef.current)) return;
    const remote = row ? parseBackup(JSON.stringify(row.data)) : null;
    const base = row?.updated_at ?? null;
    const legacy = local ? null : (await readVault("local"))?.data ?? readLegacy();
    if (!active.current) return;
    if (legacy && JSON.stringify(legacy) !== JSON.stringify(remote)) {
      display(legacy);
      choose({ remote, base });
      status("error");
      return;
    }
    const action = reconciliation(local, remote, base);
    if (action === "conflict") {
      choose({ remote, base });
      status("error");
      return;
    }
    let updated = base;
    const next = remote && action === "pull" ? remote : local?.data ?? createEmptyData();
    if (action === "push") updated = await saveCloudVault(userId, next, base);
    if (action === "pull" || action === "empty") display(next);
    if (!local || local.dirty || local.base !== updated || action === "pull") {
      await persist(next, updated, false, action === "pull");
    }
    stamp(updated);
    setReady(true);
    status(next === dataRef.current ? "synced" : "syncing");
  }), [ready, userId, owner, conflict, display, enqueue, persist]);

  const latestSync = useRef(syncNow);
  latestSync.current = syncNow;
  useEffect(() => {
    active.current = true;
    const sync = () => { if (!pending.current) void latestSync.current(); };
    const guard = (event: BeforeUnloadEvent) => {
      if (saved.current && saved.current.data !== dataRef.current) {
        event.preventDefault();
        event.returnValue = true;
      }
    };
    sync();
    window.addEventListener("beforeunload", guard);
    if (userId) {
      window.addEventListener("online", sync);
      window.addEventListener("focus", sync);
    }
    return () => {
      active.current = false;
      reading.current?.abort();
      clearTimeout(timer.current);
      window.removeEventListener("beforeunload", guard);
      window.removeEventListener("online", sync);
      window.removeEventListener("focus", sync);
    };
  }, [userId]);

  const setData = useCallback((change: (prev: FinanceData) => FinanceData, backup = false) => {
    const next = change(dataRef.current);
    if (next === dataRef.current) return;
    reading.current?.abort();
    display(next);
    if (userId) status("syncing");
    void enqueue(async () => {
      checkpoint.current ||= backup;
      await persist(next, saved.current?.base ?? null, !!userId, checkpoint.current);
      checkpoint.current = false;
      if (!userId) { status("local"); report(null); }
      else if (active.current) {
        status("syncing");
        clearTimeout(timer.current);
        timer.current = window.setTimeout(() => void latestSync.current(), 650);
      }
    });
  }, [display, enqueue, persist, userId]);

  function resolve(mode: "local" | "cloud" | "merge") {
    if (!conflict || !userId || busy) return;
    const { remote, base } = conflict;
    if (!window.confirm(
      mode === "merge"
        ? "سيتم دمج جميع السجلات الفريدة من الجهاز والسحابة مع تنزيل نسخة احتياطية قبل الدمج. هل تريد المتابعة؟"
        : "سيتم اعتماد النسخة المختارة وتنزيل النسخة الأخرى إن وجدت. هل تريد المتابعة؟",
    )) return;
    if (mode === "local" && remote) download(remote, "cloud");
    if (mode === "cloud") download(data, "local");
    if (mode === "merge") {
      download(data, "pre-merge-local");
      if (remote) download(remote, "pre-merge-cloud");
    }
    const willPush = mode === "local" || mode === "merge";
    void enqueue(async () => {
      const next =
        mode === "merge" && remote
          ? mergeVaultData(data, remote)
          : mode === "local"
            ? data
            : remote ?? createEmptyData();
      await persist(next, base, willPush, true);
      display(next);
      choose(null);
      setReady(true);
      stamp(base);
      report(null);
      if (willPush) {
        status("syncing");
        timer.current = window.setTimeout(() => void latestSync.current(), 100);
      } else status("synced");
    });
  }

  const button = "rounded-xl border border-background-300 bg-background-50 px-3.5 py-2 text-sm font-medium hover:bg-background-100";
  const diff = conflict?.remote ? computeVaultDiff(data, conflict.remote) : null;
  const notice = conflict ? (
    <section dir="rtl" className="mx-auto my-8 max-w-2xl space-y-4 rounded-2xl border border-background-200 bg-background-50 p-6 shadow-card">
      <h1 className="font-heading text-lg font-bold text-foreground-950">اختلاف بين بيانات الجهاز والسحابة</h1>
      <p className="text-sm text-foreground-600">توقفت المزامنة لحماية النسختين. يمكنك دمج جميع السجلات الفريدة تلقائياً أو اختيار نسخة محددة.</p>
      {diff && diff.collections.length > 0 && (
        <div className="rounded-xl border border-background-200 bg-background-100 p-3 text-xs">
          <p className="mb-2 font-semibold text-foreground-800">
            ملخص الفروقات: +{diff.totalLocalOnly} محلي فقط · +{diff.totalRemoteOnly} سحابي فقط · {diff.totalChanged} تعديل مشترك
          </p>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {diff.collections.map((c) => (
              <div key={c.key} className="flex items-center justify-between rounded-lg bg-background-50 px-2.5 py-1.5">
                <span className="font-medium">{c.label}</span>
                <span className="tabular-nums text-foreground-500">
                  {c.localOnly ? `+${c.localOnly} محلي ` : ""}
                  {c.remoteOnly ? `+${c.remoteOnly} سحابي ` : ""}
                  {c.changed ? `${c.changed} مختلف` : ""}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button className={button} onClick={() => download(data, "local")}>تنزيل بيانات الجهاز ({data.transactions.length} معاملة)</button>
        {conflict.remote && <button className={button} onClick={() => download(conflict.remote!, "cloud")}>تنزيل بيانات السحابة ({conflict.remote.transactions.length} معاملة)</button>}
      </div>
      <div className="flex flex-wrap gap-2 border-t border-background-200 pt-3">
        {conflict.remote && (
          <button
            disabled={busy}
            className="rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700"
            onClick={() => resolve("merge")}
          >
            دمج ذكي للنسختين (حفظ الكل)
          </button>
        )}
        <button disabled={busy} className={button} onClick={() => resolve("local")}>اعتماد بيانات الجهاز</button>
        <button disabled={busy} className={button} onClick={() => resolve("cloud")}>{conflict.remote ? "اعتماد السحابة" : "بدء حساب فارغ"}</button>
      </div>
      {(localError || syncError) && <p className="text-xs text-expense">{localError || syncError}</p>}
    </section>
  ) : !ready || localError || syncState === "error" ? (
    <div role="alert" dir="rtl" className="relative z-50 bg-background-50 p-4 text-center text-foreground-950">
      {localError || syncError || "جارٍ فتح بياناتك…"}
      {(localError || syncError) && <>
        <button className={button} disabled={busy} onClick={() => void syncNow()}>إعادة المحاولة</button>
        {ready && <button className={button} onClick={() => download(data, "local")}>تنزيل البيانات الحالية</button>}
        {!ready && <button className={button} onClick={() => {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (raw !== null) downloadFile("masrofy-original.json", raw, "application/json");
          else window.alert("لا توجد نسخة محلية قديمة.");
        }}>تنزيل النسخة القديمة</button>}
      </>}
    </div>
  ) : null;

  return { data, dataRef, setData, syncState, lastSyncedAt, syncError, syncNow, notice, blocked: !ready || !!conflict };
}
