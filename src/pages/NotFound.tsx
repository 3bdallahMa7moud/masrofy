import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-background-100 px-5 text-center" dir="rtl">
      <div className="panel w-full max-w-md rounded-3xl border border-background-200 bg-background-50 p-8 shadow-card">
        <img src="/icon.svg" width="56" height="56" alt="مصروفاتي" className="mx-auto" />
        <p className="mt-5 font-heading text-6xl font-extrabold tabular-nums text-primary-600">404</p>
        <h1 className="mt-3 font-heading text-xl font-bold text-foreground-950">الصفحة غير موجودة</h1>
        <p className="mt-2 text-sm text-foreground-500">تحقق من الرابط أو ارجع إلى لوحة التحكم لمتابعة أموالك.</p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary-600 px-5 py-3 text-sm font-semibold text-white hover:bg-primary-700"
        >
          العودة إلى لوحة التحكم <i aria-hidden="true" className="ri-arrow-left-line" />
        </Link>
      </div>
    </main>
  );
}
