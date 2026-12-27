import { useState } from "react";
import Button from "@/components/ui/Button";
import Card, { CardHeader } from "@/components/ui/Card";
import { buildProjectArchive } from "@/lib/projectBundle";
import { downloadBlob } from "@/lib/zip";

type Status = "idle" | "working" | "done" | "error";

const STEPS = [
  { icon: "ri-folder-download-line", title: "فك ضغط الملف", text: "هتلاقي مجلد واحد فيه كل ملفات المشروع جاهزة." },
  { icon: "ri-computer-line", title: "ثبّت Node.js", text: "نزّل نسخة 20 أو أحدث من موقع nodejs.org (مرة واحدة بس)." },
  { icon: "ri-terminal-box-line", title: "ثبّت المكتبات", text: "افتح الطرفية جوه المجلد واكتب: npm install" },
  { icon: "ri-play-circle-line", title: "شغّل التطبيق", text: "اكتب: npm run dev ثم افتح الرابط الظاهر." },
];

export default function CodeExportCard() {
  const [status, setStatus] = useState<Status>("idle");
  const [info, setInfo] = useState<{ fileCount: number; sizeKb: number; filename: string } | null>(null);
  const [error, setError] = useState("");

  const handleDownload = async () => {
    if (status === "working") return;
    setStatus("working");
    setError("");
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 40));
      const archive = buildProjectArchive();
      downloadBlob(archive.filename, archive.blob);
      setInfo({ fileCount: archive.fileCount, sizeKb: archive.sizeKb, filename: archive.filename });
      setStatus("done");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "تعذر تجهيز الملف، حاول مرة أخرى.");
      setStatus("error");
    }
  };

  return (
    <Card className="mt-4">
      <CardHeader
        title="كود التطبيق كاملًا"
        subtitle="نسخة جاهزة للتشغيل على أي جهاز، بكل الملفات وتعليمات التشغيل"
        icon="ri-code-s-slash-line"
        action={
          <Button size="sm" icon="ri-download-2-line" onClick={handleDownload} disabled={status === "working"}>
            {status === "working" ? "جاري التجهيز…" : "تحميل الكود (ZIP)"}
          </Button>
        }
      />

      <div className="rounded-xl border border-background-200 bg-background-100 p-3 md:p-4">
        <p className="text-xs leading-6 text-foreground-700">
          الزر ده بيجهّز ملف مضغوط فيه كل ملفات المشروع: صفحات التطبيق، منطق الحسابات والتخزين، التنسيقات، وملفات الإعداد،
          ومعاها ملف <span className="font-semibold text-foreground-950">README.md</span> بخطوات التشغيل بالتفصيل. الملف
          يتنزّل على جهازك مباشرة بدون أي خادم.
        </p>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <div key={step.title} className="rounded-lg border border-background-200 bg-background-50 p-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-50 text-primary-700">
                  <i className={`${step.icon} text-sm`} aria-hidden="true" />
                </span>
                <span className="text-[10px] font-semibold text-foreground-400">خطوة {index + 1}</span>
              </div>
              <p className="mt-2 text-xs font-semibold text-foreground-950">{step.title}</p>
              <p className="mt-1 text-[11px] leading-5 text-foreground-500">{step.text}</p>
            </div>
          ))}
        </div>

        {status === "done" && info ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-primary-50 px-3 py-2 text-[11px] text-primary-800">
            <i className="ri-checkbox-circle-line" aria-hidden="true" />
            <span>
              تم تنزيل <span className="font-semibold">{info.filename}</span> · {info.fileCount} ملف · {info.sizeKb} كيلوبايت
            </span>
          </div>
        ) : null}

        {status === "error" ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-expense-soft px-3 py-2 text-[11px] text-expense">
            <i className="ri-error-warning-line" aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}

        <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-5 text-foreground-500">
          <i className="ri-information-line mt-0.5 text-foreground-400" aria-hidden="true" />
          البيانات المالية مش جزء من ملف الكود. لتصدير بياناتك استخدم زر «تنزيل نسخة JSON» فوق.
        </p>
      </div>
    </Card>
  );
}