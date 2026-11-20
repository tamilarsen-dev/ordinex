import { env } from "cloudflare:workers";
import { defaultDeps } from "../../src/worker/deps";
import { createApp } from "../../src/worker/index";

export { resetDb } from "./db";

/** 12:00 in Jakarta on Friday 2026-11-20. */
export const FIXED_NOW = new Date("2026-11-20T05:00:00Z");

export type CallOpts = { now?: Date; fetchFn?: typeof fetch };

export function call(method: string, path: string, body?: unknown, opts: CallOpts = {}): Promise<Response> {
  const app = createApp({
    ...defaultDeps,
    ...(opts.fetchFn ? { fetchFn: opts.fetchFn } : {}),
    now: () => opts.now ?? FIXED_NOW,
  });
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(body);
  }
  return Promise.resolve(app.request(`/api${path}`, init, env));
}

export async function json<T = Record<string, unknown>>(res: Response | Promise<Response>): Promise<T> {
  return (await (await res).json()) as T;
}

export async function onboard(overrides: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  const res = await call("PATCH", "/settings", { name: "Tester", timezone: "Asia/Jakarta", ...overrides });
  if (res.status !== 200) throw new Error(`onboard failed: ${res.status} ${await res.text()}`);
  return res.json<Record<string, unknown>>();
}

export const routineBody = (over: Record<string, unknown> = {}) => ({
  name: "Read",
  identity: "I read daily",
  full_version: "20 pages",
  minimum_version: "1 page",
  after_what: "after dinner",
  time: "21:00",
  place: "desk",
  days: "1111111",
  color: "#2F80ED",
  session_id: null,
  ...over,
});

/** Creates a routine through the API and returns its id. */
export async function createRoutine(over: Record<string, unknown> = {}, opts: CallOpts = {}): Promise<string> {
  const res = await call("POST", "/routines", routineBody(over), opts);
  if (res.status !== 201) throw new Error(`createRoutine failed: ${res.status} ${await res.text()}`);
  return (await res.json<{ id: string }>()).id;
}

export async function createSession(name = "Main"): Promise<string> {
  return (await (await call("POST", "/sessions", { name })).json<{ id: string }>()).id;
}
