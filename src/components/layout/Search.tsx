import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useFinance } from "@/context/FinanceContext";
import { useQuickAdd } from "@/components/transaction/QuickAddProvider";
import { NAV_ITEMS } from "./navItems";
import { parseEgyptianSms, parseNaturalEntry, type ParsedEntry } from "@/lib/insights";
import { parseReceiptText, scanReceiptImage, type ParsedReceipt } from "@/lib/receiptOcr";
import { compressReceipt } from "@/lib/receipts";
import { formatDate, formatMoney, fromDateTimeInput } from "@/lib/format";
import { localDay } from "@/lib/ledger";

type Mode = "command" | "sms" | "ocr";

export function useCommandPaletteShortcut(onOpen: () => void) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpen();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onOpen]);
}

export default function Search({ triggerVariant = "icon" }: { triggerVariant?: "icon" | "omnibar" }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("command");
  const [query, setQuery] = useState("");
  const [smsText, setSmsText] = useState("");
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrPct, setOcrPct] = useState(0);
  const [ocrLabel, setOcrLabel] = useState("");
  const [ocrThumb, setOcrThumb] = useState<string | null>(null);
  const [ocrParsed, setOcrParsed] = useState<ParsedReceipt | null>(null);
  const [feedback, setFeedback] = useState("");
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const navigate = useNavigate();

  const { accounts, categories, transactions, gam3eyas, addTransaction, setTheme, data, togglePrivacyMode } = useFinance();
  const { openQuickAdd } = useQuickAdd();

  useCommandPaletteShortcut(() => {
    if (triggerVariant === "icon") setOpen((prev) => !prev);
  });

  // Web Share Target API: auto-open SMS parser when launched via Android/mobile Share sheet
  useEffect(() => {
    if (triggerVariant !== "icon") return;
    const params = new URLSearchParams(window.location.search);
    const shared = [params.get("shared_title"), params.get("shared_text")].filter(Boolean).join(" ").trim();
    if (!shared) return;
    setSmsText(shared);
    setMode("sms");
    setOpen(true);
    params.delete("shared_title");
    params.delete("shared_text");
    const nextSearch = params.toString();
    window.history.replaceState({}, "", `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${window.location.hash}`);
  }, [triggerVariant]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKey);
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(t);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    setQuery("");
    setSmsText("");
    setOcrThumb(null);
    setOcrParsed(null);
    setOcrBusy(false);
    setFeedback("");
    setMode("command");
  };

  const handlePaletteOcr = async (file: File) => {
    if (ocrBusy) return;
    setFeedback("");
    setOcrBusy(true);
    setOcrParsed(null);
    setOcrPct(5);
    setOcrLabel("جارٍ قراءة الفاتورة محلياً…");
    try {
      const compressed = await compressReceipt(file).catch(() => null);
      if (compressed) setOcrThumb(compressed);
      const raw = await scanReceiptImage(file, (pct, status) => {
        setOcrPct(pct);
        setOcrLabel(status);
      });
      const parsed = parseReceiptText(raw, categories, transactions);
      setOcrParsed(parsed);
      if (!parsed.amount) setFeedback("لم يتم رصد إجمالي واضح في الصورة. جرّب صورة أوضح.");
    } catch {
      setFeedback("تعذر قراءة الصورة محلياً. تأكد من الصيغة (JPG / PNG / WebP).");
    } finally {
      setOcrBusy(false);
    }
  };

  const commitOcr = () => {
    if (!ocrParsed?.amount || !accounts.length) return;
    const ok = addTransaction({
      kind: "expense",
      amount: ocrParsed.amount,
      title: ocrParsed.title || "فاتورة ممسوحة",
      accountId: accounts[0].id,
      categoryId: ocrParsed.splits ? undefined : ocrParsed.categoryId,
      splits: ocrParsed.splits,
      receipts: ocrThumb ? [ocrThumb] : undefined,
      date: fromDateTimeInput(`${ocrParsed.dateYmd ?? localDay()}T12:00`),
    });
    if (ok) close();
    else setFeedback("تعذر حفظ المعاملة من الفاتورة.");
  };

  const parsedNatural = useMemo(
    () => (mode === "command" && query.trim().length >= 2 ? parseNaturalEntry(query, accounts, categories, transactions) : null),
    [mode, query, accounts, categories, transactions],
  );

  const parsedSms = useMemo(
    () => (mode === "sms" && smsText.trim().length >= 6 ? parseEgyptianSms(smsText, accounts, categories, transactions) : null),
    [mode, smsText, accounts, categories, transactions],
  );

  const activeParsed = mode === "sms" ? parsedSms : parsedNatural;

  const commitParsed = (entry: ParsedEntry) => {
    const ok = addTransaction({
      kind: entry.kind,
      amount: entry.amount,
      title: entry.title,
      accountId: entry.accountId,
      toAccountId: entry.toAccountId,
      categoryId: entry.categoryId,
      date: fromDateTimeInput(`${entry.dateYmd}T12:00`),
      note: entry.note,
    });
    if (ok) {
      close();
    } else {
      setFeedback("تعذر تسجيل المعاملة. تأكد من الحسابات المتاحة.");
    }
  };

  const match = (text: string) => text.toLowerCase().includes(query.trim().toLowerCase());
  const txResults = query.trim() ? transactions.filter((tx) => match(`${tx.title} ${tx.note || ""}`)).slice(0, 5) : [];
  const accountResults = query.trim() ? accounts.filter((a) => match(a.name)) : [];
  const gamResults = query.trim() ? gam3eyas.filter((g) => match(g.name)) : [];
  const pages = NAV_ITEMS.filter((item) => !query.trim() || match(item.label)).slice(0, query.trim() ? 6 : 6);

  const accountName = (id?: string) => accounts.find((a) => a.id === id)?.name || "—";
  const categoryName = (id?: string) => categories.find((c) => c.id === id)?.name || "عام";

  const renderPreview = (entry: ParsedEntry) => (
    <div className="cmd-parse-card" role="region" aria-label="معاينة التحليل الذكي">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-700 dark:text-primary-500">
          <i className="ri-sparkling-2-fill" aria-hidden="true" />
          {entry.source === "sms" ? "تحليل رسالة البنك / المحفظة" : "تحليل ذكي فوري"}
        </span>
        <span className="text-[11px] text-foreground-500">
          {entry.kind === "income" ? "دخل" : entry.kind === "transfer" ? "تحويل" : "مصروف"} · {entry.dateLabel}
        </span>
      </div>
      <p className="mt-1.5 truncate text-sm font-bold text-foreground-950">{entry.title}</p>
      <div className="cmd-chips">
        <span className={`cmd-chip tabular-nums ${entry.kind === "income" ? "amount" : entry.kind === "expense" ? "expense" : ""}`}>
          <i className="ri-money-dollar-circle-line" aria-hidden="true" />
          {formatMoney(entry.amount)}
        </span>
        <span className="cmd-chip">
          <i className="ri-wallet-3-line" aria-hidden="true" />
          {accountName(entry.accountId)}
          {entry.toAccountId ? ` ← ${accountName(entry.toAccountId)}` : ""}
        </span>
        {entry.categoryId && (
          <span className="cmd-chip gold">
            <i className="ri-price-tag-3-line" aria-hidden="true" />
            {categoryName(entry.categoryId)}
          </span>
        )}
        <span className="cmd-chip">
          <i className="ri-calendar-event-line" aria-hidden="true" />
          {entry.dateLabel}
        </span>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-[11px] text-foreground-500">معالجة محلية 100% على جهازك</span>
        <button
          type="button"
          onClick={() => commitParsed(entry)}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-primary-600 px-4 text-xs font-semibold text-white hover:bg-primary-700"
        >
          <i className="ri-check-line" aria-hidden="true" />
          {entry.source === "sms" ? "تأكيد والتسجيل" : "تسجيل الآن ↵"}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {triggerVariant === "omnibar" ? (
        <button
          type="button"
          className="omnibar-trigger"
          onClick={() => setOpen(true)}
          aria-label="بحث أو أمر سريع"
        >
          <i className="ri-search-line text-base" aria-hidden="true" />
          <span className="truncate">بحث أو أمر سريع…</span>
          <kbd>⌘K</kbd>
        </button>
      ) : (
        <button type="button" className="tool-button" onClick={() => setOpen(true)} aria-label="بحث" title="بحث أو أمر سريع (⌘K)">
          <i className="ri-search-line" aria-hidden="true" />
        </button>
      )}

      {open && (
        <div
          className="cmd-backdrop animate-fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="لوحة الأوامر السريعة"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <div className="cmd-panel animate-scale-in" dir="rtl">
            <div className="cmd-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "command"}
                onClick={() => {
                  setMode("command");
                  setFeedback("");
                }}
              >
                <i className="ri-sparkling-line" aria-hidden="true" />
                إدخال ذكي وبحث
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "sms"}
                onClick={() => {
                  setMode("sms");
                  setFeedback("");
                }}
              >
                <i className="ri-message-3-line" aria-hidden="true" />
                لصق رسالة (SMS)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "ocr"}
                onClick={() => {
                  setMode("ocr");
                  setFeedback("");
                }}
              >
                <i className="ri-scan-2-line" aria-hidden="true" />
                مسح فاتورة (OCR)
              </button>
              <button
                type="button"
                onClick={close}
                aria-label="إغلاق"
                className="ms-auto !border-none !px-2 text-foreground-400 hover:text-foreground-900"
              >
                <i className="ri-close-line text-lg" aria-hidden="true" />
              </button>
            </div>

            {mode === "command" ? (
              <div className="flex items-center gap-2.5 border-b border-background-200 px-4 py-3">
                <i className="ri-terminal-box-line text-lg text-primary-600" aria-hidden="true" />
                <input
                  ref={(el) => { inputRef.current = el; }}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && parsedNatural) {
                      e.preventDefault();
                      commitParsed(parsedNatural);
                    }
                  }}
                  placeholder="مثال: 350 اوبر فودافون كاش امبارح — أو ابحث عن صفحة…"
                  className="w-full bg-transparent text-sm text-foreground-950 outline-none placeholder:text-foreground-400"
                />
                <kbd className="hidden rounded-md border border-background-200 bg-background-100 px-1.5 py-0.5 text-[10px] text-foreground-500 sm:inline">ESC</kbd>
              </div>
            ) : mode === "sms" ? (
              <div className="border-b border-background-200 p-4">
                <textarea
                  ref={(el) => { inputRef.current = el; }}
                  rows={3}
                  value={smsText}
                  onChange={(e) => setSmsText(e.target.value)}
                  placeholder="الصق رسالة Vodafone Cash أو InstaPay أو البنك هنا (مثال: تم خصم مبلغ 450.00 ج.م لدى سوبرماركت من فودافون كاش)"
                  className="w-full resize-none rounded-xl border border-background-200 bg-background-100 p-3 text-sm text-foreground-950 outline-none focus:border-primary-500"
                />
                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-foreground-500">
                  <span>تجربة سريعة:</span>
                  <button
                    type="button"
                    className="rounded-lg border border-background-200 px-2 py-0.5 hover:border-primary-400 hover:text-primary-700"
                    onClick={() => setSmsText("تم دفع مبلغ 450.00 ج.م لدى سوبرماركت من محفظة فودافون كاش")}
                  >
                    فودافون كاش
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border border-background-200 px-2 py-0.5 hover:border-primary-400 hover:text-primary-700"
                    onClick={() => setSmsText("تم استلام تحويل بمبلغ 5000 EGP عبر InstaPay من Ahmed")}
                  >
                    InstaPay
                  </button>
                </div>
              </div>
            ) : (
              <div className="border-b border-background-200 p-4">
                <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-primary-300 bg-background-100/70 px-4 py-6 text-center transition-colors hover:border-primary-500">
                  <i className="ri-scan-2-line text-3xl text-primary-600" aria-hidden="true" />
                  <span className="text-sm font-semibold text-foreground-900">
                    {ocrBusy ? ocrLabel : "اختر صورة فاتورة لقراءتها محلياً"}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2.5 py-0.5 text-[11px] font-semibold text-primary-700">
                    <i className="ri-shield-check-line" aria-hidden="true" />
                    100% محلي — بدون رفع للسيرفر
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={ocrBusy}
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (f) void handlePaletteOcr(f);
                    }}
                  />
                </label>
                {ocrBusy && (
                  <div className="mt-3">
                    <div className="flex justify-between text-xs text-foreground-500">
                      <span>{ocrLabel}</span>
                      <strong className="tabular-nums">{ocrPct}%</strong>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-background-200">
                      <div className="h-full rounded-full bg-primary-600 transition-all" style={{ width: `${ocrPct}%` }} />
                    </div>
                  </div>
                )}
              </div>
            )}

            {feedback && (
              <p role="alert" className="mx-4 mt-2 rounded-lg bg-expense-soft px-3 py-1.5 text-xs text-expense">
                {feedback}
              </p>
            )}

            <div className="no-scrollbar flex-1 overflow-y-auto pb-3">
              {activeParsed && renderPreview(activeParsed)}

              {mode === "ocr" && ocrParsed && (
                <div className="cmd-parse-card" role="region" aria-label="نتيجة مسح الفاتورة">
                  <div className="flex items-start gap-3">
                    {ocrThumb && <img src={ocrThumb} alt="معاينة الفاتورة" className="h-20 w-16 shrink-0 rounded-xl object-cover" />}
                    <div className="min-w-0 flex-1">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary-700">
                        <i className="ri-sparkling-2-fill" aria-hidden="true" />
                        ماسح الإيصالات الفوري
                      </span>
                      <p className="mt-1 truncate text-sm font-bold text-foreground-950">{ocrParsed.title}</p>
                      <div className="cmd-chips">
                        {ocrParsed.amount && (
                          <span className="cmd-chip expense tabular-nums">{formatMoney(ocrParsed.amount)}</span>
                        )}
                        {ocrParsed.splits
                          ? ocrParsed.splits.map((s) => (
                              <span key={s.categoryId} className="cmd-chip gold tabular-nums">
                                {categoryName(s.categoryId)}: {formatMoney(s.amount, { currency: false })}
                              </span>
                            ))
                          : ocrParsed.categoryId && (
                              <span className="cmd-chip gold">{categoryName(ocrParsed.categoryId)}</span>
                            )}
                        {ocrParsed.dateYmd && <span className="cmd-chip">{ocrParsed.dateYmd}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] text-foreground-500">
                      <i className="ri-lock-2-line text-primary-600" aria-hidden="true" />
                      100% محلي — بدون رفع
                    </span>
                    <button
                      type="button"
                      disabled={!ocrParsed.amount}
                      onClick={commitOcr}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-primary-600 px-4 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-45"
                    >
                      <i className="ri-check-line" aria-hidden="true" />
                      حفظ المعاملة
                    </button>
                  </div>
                </div>
              )}

              {mode === "sms" && !parsedSms && smsText.trim().length >= 6 && (
                <p className="px-4 py-6 text-center text-xs text-foreground-500">
                  لم نتمكن من قراءة المبلغ من النص. تأكد من وجود رقم وعملة مثل «ج.م» أو «EGP».
                </p>
              )}

              {mode === "command" && (
                <div className="search-results px-2.5">
                  {txResults.length > 0 && (
                    <p className="px-2.5 pt-2 text-[11px] font-medium text-foreground-400">معاملات مطابقة</p>
                  )}
                  {txResults.map((tx) => (
                    <Link key={tx.id} onClick={close} to={`/transactions?tx=${encodeURIComponent(tx.id)}`}>
                      <i aria-hidden="true" className="ri-receipt-line" />
                      <span className="flex-1 truncate">{tx.title} · {formatDate(tx.date)}</span>
                      <strong className="tabular-nums">{formatMoney(tx.amount)}</strong>
                    </Link>
                  ))}

                  {accountResults.map((a) => (
                    <Link key={a.id} onClick={close} to={`/transactions?account=${encodeURIComponent(a.id)}`}>
                      <i aria-hidden="true" className={a.icon} />
                      <span>حساب: {a.name}</span>
                    </Link>
                  ))}

                  {gamResults.map((g) => (
                    <Link key={g.id} onClick={close} to="/wealth?tab=gam3eya">
                      <i aria-hidden="true" className="ri-donut-chart-line" />
                      <span>جمعية: {g.name}</span>
                    </Link>
                  ))}

                  <p className="px-2.5 pt-2 text-[11px] font-medium text-foreground-400">انتقال سريع</p>
                  {pages.map((item) => (
                    <Link key={item.to} onClick={close} to={item.to}>
                      <i aria-hidden="true" className={item.icon} />
                      <span className="flex-1">{item.label}</span>
                      <span className="text-[11px] text-foreground-400">↵</span>
                    </Link>
                  ))}

                  {!query.trim() && (
                    <>
                      <p className="px-2.5 pt-2 text-[11px] font-medium text-foreground-400">أوامر سريعة</p>
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-start text-sm hover:bg-background-100"
                        onClick={() => { close(); openQuickAdd("expense"); }}
                      >
                        <i className="ri-add-circle-line text-lg text-primary-600" aria-hidden="true" />
                        <span className="flex-1">فتح نافذة إضافة معاملة</span>
                        <kbd className="rounded bg-background-100 px-1.5 py-0.5 text-[10px] text-foreground-500">N</kbd>
                      </button>
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-start text-sm hover:bg-background-100"
                        onClick={() => { setTheme(data.settings.theme === "dark" ? "light" : "dark"); close(); }}
                      >
                        <i className={data.settings.theme === "dark" ? "ri-sun-line text-lg text-primary-600" : "ri-moon-line text-lg text-primary-600"} aria-hidden="true" />
                        <span className="flex-1">تبديل الوضع {data.settings.theme === "dark" ? "النهاري" : "الليلي"}</span>
                      </button>
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-start text-sm hover:bg-background-100"
                        onClick={() => { togglePrivacyMode(); close(); }}
                      >
                        <i className="ri-eye-off-line text-lg text-primary-600" aria-hidden="true" />
                        <span className="flex-1">{data.settings.privacyMode ? "إظهار الأرقام" : "إخفاء الأرقام (وضع الخصوصية)"}</span>
                      </button>
                      <button
                        type="button"
                        className="flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-start text-sm hover:bg-background-100"
                        onClick={() => { close(); navigate("/cashflow"); }}
                      >
                        <i className="ri-flow-chart text-lg text-primary-600" aria-hidden="true" />
                        <span className="flex-1">فتح توقعات الـ ٩٠ يوم وملخص الشهر</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
