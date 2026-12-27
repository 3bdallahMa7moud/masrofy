import { type FormEvent, type ReactNode, useState } from "react";

const USERNAME = "Abdallah Mahmoud";
const PASSWORD_SALT = "masrofy-local-login-v1";
const PASSWORD_VERIFIER = "Xs7Ovd93vp0EMYtKD/7CB6Zx/MVtRUhu6A+2k9hg4H0=";
const SESSION_KEY = "masrofy-local-session";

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

async function verifyPassword(password: string): Promise<boolean> {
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

export default function LoginGate({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(
    () => sessionStorage.getItem(SESSION_KEY) === "authenticated",
  );
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const valid = username.trim() === USERNAME && (await verifyPassword(password));
      if (!valid) {
        setError("اسم المستخدم أو كلمة المرور غير صحيحة.");
        return;
      }
      sessionStorage.setItem(SESSION_KEY, "authenticated");
      setAuthenticated(true);
    } catch {
      setError("تعذر التحقق من بيانات الدخول. يرجى المحاولة مرة أخرى.");
    } finally {
      setSubmitting(false);
    }
  };

  if (authenticated) return children;

  return (
    <main className="flex min-h-screen items-center justify-center bg-background-50 px-4" dir="rtl">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border border-background-200 bg-white p-6 shadow-card"
      >
        <div className="mb-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
            <i className="ri-lock-line text-2xl" aria-hidden="true" />
          </div>
          <h1 className="mt-3 text-xl font-bold text-foreground-950">تسجيل الدخول</h1>
          <p className="mt-1 text-sm text-foreground-500">مصروفاتي - دخول خاص</p>
        </div>

        <label className="block text-sm font-medium text-foreground-700">
          اسم المستخدم
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            className="mt-2 w-full rounded-lg border border-background-300 px-3 py-2.5 text-foreground-950 outline-none focus:border-primary-500"
          />
        </label>

        <label className="mt-4 block text-sm font-medium text-foreground-700">
          كلمة المرور
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            className="mt-2 w-full rounded-lg border border-background-300 px-3 py-2.5 text-foreground-950 outline-none focus:border-primary-500"
          />
        </label>

        {error ? (
          <p className="mt-3 rounded-lg bg-expense-soft px-3 py-2 text-sm text-expense">{error}</p>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          className="mt-5 w-full rounded-lg bg-primary-600 px-4 py-2.5 font-semibold text-white disabled:opacity-60"
        >
          {submitting ? "جاري التحقق…" : "دخول"}
        </button>
      </form>
    </main>
  );
}
