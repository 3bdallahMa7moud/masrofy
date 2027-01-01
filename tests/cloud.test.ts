import { afterEach, expect, test, vi } from "vitest";
import { createEmptyData } from "@/lib/storage";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

test("cloud update is conditional on both the owner and original timestamp", async () => {
  vi.stubEnv("VITE_SUPABASE_URL", "https://test.invalid");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test");
  const fake = vi.fn().mockImplementation(async () => Response.json([]));
  vi.stubGlobal("fetch", fake);
  const { saveCloudVault } = await import("@/lib/supabase");
  const stamp = "2027-01-01T00:00:00.000123+00:00";
  await expect(saveCloudVault("reader", createEmptyData(), stamp)).rejects.toThrow();
  expect(fake).toHaveBeenCalledTimes(1);
  const [url, init] = fake.mock.calls[0];
  expect(init.method).toBe("PATCH");
  expect(new URL(url).searchParams.get("user_id")).toBe("eq.reader");
  expect(new URL(url).searchParams.get("updated_at")).toBe("eq." + stamp);
  fake.mockImplementationOnce(async () => Response.json([{ updated_at: stamp }]));
  expect(await saveCloudVault("reader", createEmptyData(), null)).toBe(stamp);
  expect(fake.mock.calls[1][1].method).toBe("POST");
  expect(new Headers(fake.mock.calls[1][1].headers).get("prefer")).not.toContain("merge-duplicates");
});
