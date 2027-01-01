import { expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

test("service worker caches navigation, excludes APIs and leaves unrelated caches alone", async () => {
  const handlers = new Map();
  const cache = { addAll: vi.fn(), match: vi.fn(async path => path) };
  const caches = { open: async () => cache, keys: async () => ["masrofy-cache-v4", "other-app"], delete: vi.fn() };
  const self = {
    clients: { claim: vi.fn() }, location: { origin: "https://test.invalid" },
    addEventListener: (name: string, callback: Function) => handlers.set(name, callback),
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), { self, caches, URL });
  let task: Promise<unknown>;
  const waitUntil = (p: Promise<unknown>) => { task = p; };
  handlers.get("install")({ waitUntil });
  await task!;
  expect(cache.addAll).toHaveBeenCalledWith(expect.arrayContaining(["/index.html"]));
  handlers.get("activate")({ waitUntil });
  await task!;
  expect(caches.delete.mock.calls).toEqual([["masrofy-cache-v4"]]);
  const request = { method: "GET", mode: "navigate", url: "https://test.invalid/transactions" };
  handlers.get("fetch")({ request, respondWith: waitUntil });
  expect(await task!).toBe("/index.html");
  const respondWith = vi.fn();
  handlers.get("fetch")({ request: { ...request, mode: "cors", url: "https://test.invalid/api" }, respondWith });
  expect(respondWith).not.toHaveBeenCalled();
});
