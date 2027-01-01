import { useState } from "react";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";

const labels = {
  summary: "ملخص الشهر",
  charts: "الرسوم البيانية",
  activity: "المعاملات والميزانية",
  presets: "قوالب الإضافة السريعة",
};
type Section = keyof typeof labels;
const keys = Object.keys(labels) as Section[];
type Layout = { order: Section[]; hidden: Section[] };
const initial: Layout = { order: keys, hidden: [] };
const storageKey = "masrofy.dashboard.layout.v1";

function readLayout(): Layout {
  try {
    const layout = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (Array.isArray(layout?.order) && Array.isArray(layout.hidden) &&
        layout.order.length === keys.length && keys.every(key => layout.order.includes(key))) {
      return { order: layout.order, hidden: keys.filter(key => layout.hidden.includes(key)) };
    }
  } catch { /* Preferences are optional */ }
  return initial;
}

export function useDashboardLayout() {
  const [layout, setLayout] = useState(readLayout);
  const [draft, setDraft] = useState<Layout | null>(null);
  const [warning, setWarning] = useState(false);
  function save() {
    if (!draft) return;
    setLayout(draft);
    setDraft(null);
    try {
      localStorage.setItem(storageKey, JSON.stringify(draft));
      setWarning(false);
    } catch { setWarning(true); }
  }

  function move(index: number, offset: number) {
    if (!draft) return;
    const order = [...draft.order];
    const next = index + offset;
    [order[index], order[next]] = [order[next], order[index]];
    setDraft({ ...draft, order });
  }
  return {
    sections: layout.order.filter(key => !layout.hidden.includes(key)),
    picker: <>
      <button className="tool-button" title="تخصيص لوحة التحكم" aria-label="تخصيص لوحة التحكم" onClick={() => setDraft(layout)}>
        <i className="ri-equalizer-2-line" aria-hidden="true"/>
      </button>
      {draft && <Modal open title="تخصيص لوحة التحكم" description="اختر الأقسام ورتّبها على هذا الجهاز. يظل الرصيد والحسابات في الأعلى."
        size="sm" onClose={() => setDraft(null)}
        footer={<>
          <Button variant="ghost" onClick={() => setDraft(initial)}>الترتيب الأصلي</Button>
          <Button onClick={save}>حفظ الترتيب</Button>
        </>}>
        {draft.order.map((key, i) => (
          <div className="flex items-center gap-1.5 border-b border-background-200 py-3 last:border-none" key={key}>
            <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 shrink-0 accent-primary-600" checked={!draft.hidden.includes(key)}
                onChange={e => setDraft({ ...draft, hidden: e.target.checked ? draft.hidden.filter(item => item !== key) : [...draft.hidden, key] })}/>
              {labels[key]}
            </label>
            <button className="tool-button disabled:opacity-30" disabled={!i} aria-label={"رفع " + labels[key]} onClick={() => move(i, -1)}><i aria-hidden="true" className="ri-arrow-up-line"/></button>
            <button className="tool-button disabled:opacity-30" disabled={i === keys.length - 1} aria-label={"خفض " + labels[key]} onClick={() => move(i, 1)}><i aria-hidden="true" className="ri-arrow-down-line"/></button>
          </div>
        ))}
      </Modal>}
    </>,
    warning,
  };
}
