import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import { loadData, saveData } from "@/lib/storage";

const LOCAL_USERNAME = "Abdallah Mahmoud";
const PASSWORD_SALT = "masrofy-local-login-v1";
const PASSWORD_VERIFIER = "Xs7Ovd93vp0EMYtKD/7CB6Zx/MVtRUhu6A+2k9hg4H0=";
const SESSION_KEY = "masrofy-local-session";
const REMEMBER_KEY = "masrofy-remember-session";

export interface AuthContextValue {
  lockApp: () => void;
  userId: string | null;
  userEmail: string | null;
  isCloudAuth: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside LoginGate");
  return ctx;
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

async function verifyLocalPassword(password: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: encoder.encode(PASSWORD_SALT),
      iterations: 100000,
      hash: "SHA-256",
    },
    keyMaterial,
    256,
  );
  const actual = bytesToBase64(new Uint8Array(derived));
  const expected = base64ToBytes(PASSWORD_VERIFIER);
  const actualBytes = base64ToBytes(actual);
  if (actualBytes.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < actualBytes.length; index += 1) {
    difference |= actualBytes[index] ^ expected[index];
  }
  return difference === 0;
}

function isStoredLocalAuthenticated(): boolean {
  try {
    return (
      sessionStorage.getItem(SESSION_KEY) === "authenticated" ||
      localStorage.getItem(REMEMBER_KEY) === "authenticated"
    );
  } catch {
    return false;
  }
}

export default function LoginGate({ children }: { children: ReactNode }) {
  const [checkingSession, setCheckingSession] = useState<boolean>(isSupabaseConfigured);
  const [authenticated, setAuthenticated] = useState<boolean>(() =>
    isSupabaseConfigured ? false : isStoredLocalAuthenticated(),
  );
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = loadData().settings.theme === "dark";
    if (saved) document.documentElement.classList.add("dark");
    else document.documentElement.classList.remove("dark");
    return saved;
  });

  const toggleLoginTheme = () => {
    setIsDark((prev) => {
      const next = !prev;
      if (next) document.documentElement.classList.add("dark");
      else document.documentElement.classList.remove("dark");
      const current = loadData();
      saveData({ ...current, settings: { ...current.settings, theme: next ? "dark" : "light" } });
      return next;
    });
  };

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined;

    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        const user = data.session?.user ?? null;
        setUserId(user?.id ?? null);
        setUserEmail(user?.email ?? null);
        setAuthenticated(Boolean(user));
        setCheckingSession(false);
      })
      .catch(() => {
        if (!mounted) return;
        setCheckingSession(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user ?? null;
      setUserId(user?.id ?? null);
      setUserEmail(user?.email ?? null);
      setAuthenticated(Boolean(user));
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const lockApp = useCallback(() => {
    if (isSupabaseConfigured && supabase) {
      void supabase.auth.signOut();
    }
    try {
      sessionStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(REMEMBER_KEY);
    } catch {
      // ignore
    }
    setPassword("");
    setError("");
    setUserId(null);
    setUserEmail(null);
    setAuthenticated(false);
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (isSupabaseConfigured && supabase) {
        const { data, error: authError } = await supabase.auth.signInWithPassword({
          email: identifier.trim(),
          password,
        });
        if (authError || !data.user) {
          const msg = (authError?.message || "").toLowerCase();
          if (msg.includes("email not confirmed")) {
            setError("الحساب غير مؤكد بعد — فعّل Auto Confirm User من Supabase ← Authentication ← Users.");
          } else if (msg.includes("invalid api key") || msg.includes("apikey")) {
            setError("مفتاح VITE_SUPABASE_ANON_KEY غير صحيح في إعدادات Vercel.");
          } else if (msg.includes("invalid login credentials")) {
            setError("البريد الإلكتروني أو كلمة المرور غير مطابقة للحساب المُنشأ في Supabase.");
          } else {
            setError(`تعذر تسجيل الدخول: ${authError?.message || "خطأ غير متوقع"}`);
          }
          return;
        }
        setUserId(data.user.id);
        setUserEmail(data.user.email ?? null);
        setAuthenticated(true);
        return;
      }

      const valid = identifier.trim() === LOCAL_USERNAME && (await verifyLocalPassword(password));
      if (!valid) {
        setError("اسم المستخدم أو كلمة المرور غير صحيحة.");
        return;
      }
      sessionStorage.setItem(SESSION_KEY, "authenticated");
      if (rememberMe) {
        localStorage.setItem(REMEMBER_KEY, "authenticated");
      } else {
        localStorage.removeItem(REMEMBER_KEY);
      }
      setAuthenticated(true);
    } catch {
      setError("تعذر التحقق من بيانات الدخول. تأكد من الاتصال بالإنترنت وحاول مرة أخرى.");
    } finally {
      setSubmitting(false);
    }
  };

  if (checkingSession) {
    return (
      <main
        dir="rtl"
        className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background-100 px-4 text-foreground-600"
      >
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-600 text-background-50 shadow-card">
          <i className="ri-wallet-3-line text-2xl" aria-hidden="true" />
        </span>
        <p className="text-xs font-medium">جاري تحميل محفظتك…</p>
      </main>
    );
  }

  if (authenticated) {
    return (
      <AuthContext.Provider
        value={{
          lockApp,
          userId,
          userEmail,
          isCloudAuth: isSupabaseConfigured,
        }}
      >
        {children}
      </AuthContext.Provider>
    );
  }

  return (
    <main
      dir="rtl"
      className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background-100 px-4 py-10"
    >
      {/* Ambient background accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 start-1/2 h-[420px] w-[420px] -translate-x-1/2 rounded-full bg-primary-500/15 blur-3xl dark:bg-primary-500/20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 end-1/4 h-[340px] w-[340px] rounded-full bg-accent-400/15 blur-3xl dark:bg-accent-500/15"
      />

      {/* Top utility bar */}
      <div className="absolute inset-x-0 top-0 mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-4 md:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-600 text-background-50 shadow-sm">
            <i className="ri-wallet-3-line text-lg" aria-hidden="true" />
          </span>
          <div>
            <p className="font-heading text-sm font-semibold leading-tight text-foreground-950">مصروفاتي</p>
            <p className="text-[10px] text-foreground-500">محفظتك الشخصية</p>
          </div>
        </div>
        <button
          type="button"
          onClick={toggleLoginTheme}
          aria-label={isDark ? "التبديل إلى الوضع النهاري" : "التبديل إلى الوضع الليلي"}
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-background-200 bg-background-50 text-foreground-600 transition-colors hover:border-primary-300 hover:text-primary-700"
        >
          <i className={`${isDark ? "ri-sun-line" : "ri-moon-line"} text-base`} aria-hidden="true" />
        </button>
      </div>

      {/* Login card */}
      <div className="relative z-10 w-full max-w-[420px] animate-fade-up">
        <div className="overflow-hidden rounded-3xl border border-background-200 bg-background-50/95 shadow-float backdrop-blur-md">
          {/* Emerald top hero strip */}
          <div className="relative bg-primary-600 px-6 pb-7 pt-7 text-background-50">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -end-10 -top-10 h-36 w-36 rounded-full bg-accent-400/20 blur-2xl"
            />
            <div className="relative flex items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-background-50/15 px-2.5 py-1 text-[11px] font-medium text-background-50/95 backdrop-blur-sm">
                  <i
                    className={isSupabaseConfigured ? "ri-cloud-line text-xs" : "ri-shield-keyhole-line text-xs"}
                    aria-hidden="true"
                  />
                  {isSupabaseConfigured ? "مزامنة سحابية آمنة" : "دخول خاص ومحلي"}
                </span>
                <h1 className="mt-3 font-heading text-2xl font-bold tracking-tight">أهلًا بعودتك</h1>
                <p className="mt-1 text-xs leading-5 text-background-50/80">
                  {isSupabaseConfigured
                    ? "سجّل دخولك للوصول لبياناتك المتزامنة من أي جهاز."
                    : "سجّل دخولك لمتابعة حساباتك ومصروفاتك وأهدافك."}
                </p>
              </div>
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-background-50/15 text-background-50 ring-1 ring-background-50/25">
                <i className="ri-lock-password-line text-2xl" aria-hidden="true" />
              </div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6">
            <div className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-foreground-700">
                  {isSupabaseConfigured ? "البريد الإلكتروني" : "اسم المستخدم"}
                </span>
                <div className="relative">
                  <i
                    className={`${isSupabaseConfigured ? "ri-mail-line" : "ri-user-3-line"} pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-base text-foreground-400`}
                    aria-hidden="true"
                  />
                  <input
                    type={isSupabaseConfigured ? "email" : "text"}
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                    autoComplete={isSupabaseConfigured ? "email" : "username"}
                    placeholder={isSupabaseConfigured ? "name@example.com" : "أدخل اسم المستخدم"}
                    required
                    className="w-full box-border rounded-xl border border-background-300 bg-background-50 py-2.5 pe-3.5 ps-10 text-sm text-foreground-950 placeholder:text-foreground-400 transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                  />
                </div>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-foreground-700">كلمة المرور</span>
                <div className="relative">
                  <i
                    className="ri-key-2-line pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-base text-foreground-400"
                    aria-hidden="true"
                  />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    required
                    className="w-full box-border rounded-xl border border-background-300 bg-background-50 py-2.5 pe-11 ps-10 text-sm text-foreground-950 placeholder:text-foreground-400 transition-colors focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                    className="absolute end-2 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-foreground-400 transition-colors hover:bg-background-100 hover:text-foreground-700"
                  >
                    <i className={showPassword ? "ri-eye-off-line text-base" : "ri-eye-line text-base"} aria-hidden="true" />
                  </button>
                </div>
              </label>

              {!isSupabaseConfigured ? (
                <div className="flex items-center justify-between pt-0.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-foreground-600 select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(event) => setRememberMe(event.target.checked)}
                      className="h-4 w-4 cursor-pointer rounded border-background-300 accent-primary-600"
                    />
                    تذكرني على هذا الجهاز
                  </label>
                  <span className="text-[11px] text-foreground-400">تشفير PBKDF2</span>
                </div>
              ) : null}
            </div>

            {error ? (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-xl bg-expense-soft px-3.5 py-2.5 text-xs font-medium text-expense animate-fade-in"
              >
                <i className="ri-error-warning-line text-base shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="mt-5 flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 text-sm font-semibold text-background-50 shadow-sm transition-all hover:bg-primary-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <i className="ri-loader-4-line animate-spin text-base" aria-hidden="true" />
                  جاري التحقق…
                </>
              ) : (
                <>
                  <span>دخول إلى المحفظة</span>
                  <i className="ri-arrow-left-line text-base" aria-hidden="true" />
                </>
              )}
            </button>
          </form>
        </div>

        <p className="mt-5 flex items-center justify-center gap-1.5 text-center text-[11px] text-foreground-500">
          <i
            className={`${isSupabaseConfigured ? "ri-cloud-line" : "ri-hard-drive-2-line"} text-primary-600`}
            aria-hidden="true"
          />
          {isSupabaseConfigured
            ? "بياناتك محمية ومزامَنة عبر Supabase بين جميع أجهزتك"
            : "بياناتك محفوظة محليًا على جهازك فقط ولا تُرسل لأي خادم"}
        </p>
      </div>
    </main>
  );
}
