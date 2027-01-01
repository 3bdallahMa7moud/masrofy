import { useRef, useState } from "react";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import type { MonthlyWrappedData } from "@/lib/insights";
import { formatMoney } from "@/lib/format";

export default function WrappedModal({
  open,
  onClose,
  wrapped,
  privacyMode,
}: {
  open: boolean;
  onClose: () => void;
  wrapped: MonthlyWrappedData;
  privacyMode: boolean;
}) {
  const [hideMoney, setHideMoney] = useState(privacyMode);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const downloadImage = () => {
    const canvas = canvasRef.current || document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 720, 1080);
    grad.addColorStop(0, "#052623");
    grad.addColorStop(0.55, "#0b4640");
    grad.addColorStop(1, "#041c1a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 720, 1080);

    // Ambient gold halo
    const halo = ctx.createRadialGradient(360, 380, 20, 360, 380, 280);
    halo.addColorStop(0, "rgba(212,168,83,0.28)");
    halo.addColorStop(1, "rgba(212,168,83,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 720, 1080);

    // Brand
    ctx.direction = "rtl";
    ctx.textAlign = "center";
    ctx.fillStyle = "#e0b45a";
    ctx.font = "bold 38px sans-serif";
    ctx.fillText("مصروفاتي · ملخص الشهر", 360, 110);
    ctx.fillStyle = "#b8e4d5";
    ctx.font = "28px sans-serif";
    ctx.fillText(wrapped.label, 360, 165);

    // Ring gauge
    const rate = Math.max(0, Math.min(100, wrapped.savingsRate));
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.arc(360, 390, 140, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = rate >= 15 ? "#e0b45a" : "#36d3a3";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(360, 390, 140, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * rate) / 100);
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 76px sans-serif";
    ctx.fillText(`${wrapped.savingsRate}%`, 360, 412);
    ctx.fillStyle = "#cbeee2";
    ctx.font = "24px sans-serif";
    ctx.fillText("نسبة الادخار", 360, 456);

    // Rows
    const rows = [
      ["أكثر تصنيف", wrapped.topCategory ? wrapped.topCategory.name : "—"],
      ["أفضل يوم صرف", wrapped.bestDay ? `يوم ${wrapped.bestDay.day}` : "—"],
      ["سلسلة الالتزام", `${wrapped.streak} يوم`],
      ["عدد المعاملات", `${wrapped.txCount} حركة`],
      ...(hideMoney
        ? []
        : [
            ["صافي الشهر", formatMoney(wrapped.net)],
            ["إجمالي المصروفات", formatMoney(wrapped.expense)],
          ]),
    ];

    let y = 610;
    for (const [label, val] of rows) {
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fillRect(72, y, 576, 60);
      ctx.fillStyle = "#bfe6d8";
      ctx.font = "22px sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(label, 616, y + 38);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 24px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(val, 104, y + 38);
      y += 74;
    }

    const link = document.createElement("a");
    link.download = `masrofy-wrapped-${wrapped.month}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(100, wrapped.savingsRate));
  const dashOffset = circumference - (circumference * pct) / 100;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ملخص شهرك (Wrapped)"
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={() => setHideMoney((v) => !v)} icon={hideMoney ? "ri-eye-line" : "ri-eye-off-line"}>
            {hideMoney ? "إظهار المبالغ" : "إخفاء المبالغ"}
          </Button>
          <Button icon="ri-download-2-line" onClick={downloadImage}>
            تنزيل كصورة PNG
          </Button>
        </>
      }
    >
      <div
        className="relative overflow-hidden rounded-3xl p-6 text-center text-white"
        style={{
          background: "radial-gradient(circle at 50% 24%, rgba(224,180,90,0.28), transparent 52%), linear-gradient(155deg, #062a26, #0d4b44 55%, #041b19)",
        }}
      >
        <p className="text-xs font-semibold tracking-wide text-[#e0b45a]">✨ مصروفاتي · ملخص الشهر</p>
        <h3 className="mt-1 font-heading text-xl font-bold">{wrapped.label}</h3>

        <div className="relative mx-auto my-5 h-40 w-40">
          <svg viewBox="0 0 160 160" className="h-full w-full -rotate-90">
            <circle cx="80" cy="80" r={radius} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="14" />
            <circle
              cx="80"
              cy="80"
              r={radius}
              fill="none"
              stroke={wrapped.savingsRate >= 15 ? "#e0b45a" : "#36d3a3"}
              strokeWidth="14"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <strong className="font-heading text-3xl font-extrabold tabular-nums">{wrapped.savingsRate}%</strong>
            <span className="text-[11px] text-[#c7eee0]">نسبة الادخار</span>
          </div>
        </div>

        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between rounded-xl bg-white/10 px-3.5 py-2.5">
            <span className="text-[#cdeee2]">أكثر تصنيف</span>
            <strong className="truncate">{wrapped.topCategory?.name || "—"}</strong>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-white/10 px-3.5 py-2.5">
            <span className="text-[#cdeee2]">أقل يوم صرف</span>
            <strong>{wrapped.bestDay ? `يوم ${wrapped.bestDay.day}` : "—"}</strong>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-white/10 px-3.5 py-2.5">
            <span className="text-[#cdeee2]">سلسلة الالتزام</span>
            <strong>{wrapped.streak} يوم متواصل</strong>
          </div>
          {!hideMoney && (
            <div className="flex items-center justify-between rounded-xl bg-white/10 px-3.5 py-2.5">
              <span className="text-[#cdeee2]">صافي الشهر</span>
              <strong className="tabular-nums text-[#e0b45a]">{formatMoney(wrapped.net)}</strong>
            </div>
          )}
        </div>
      </div>
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
    </Modal>
  );
}
