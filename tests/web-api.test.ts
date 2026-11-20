import { describe, expect, it } from "vitest";
import { ApiError, createApi } from "../src/web/lib/api";
import { shouldUseDark } from "../src/web/lib/theme";

const jsonRes = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("api client", () => {
  it("sends JSON with credentials and returns the parsed body", async () => {
    let seen: RequestInit | undefined;
    const api = createApi(async (_url, init) => {
      seen = init;
      return jsonRes(200, { ok: true });
    });
    expect(await api<{ ok: boolean }>("/health", { method: "PATCH", body: { a: 1 } })).toEqual({ ok: true });
    expect(seen?.credentials).toBe("include");
    expect(seen?.redirect).toBe("manual");
    expect(new Headers(seen?.headers).get("content-type")).toBe("application/json");
    expect(seen?.body).toBe('{"a":1}');
  });

  it("prefixes /api", async () => {
    let url = "";
    const api = createApi(async (u) => {
      url = String(u);
      return jsonRes(200, {});
    });
    await api("/today");
    expect(url).toBe("/api/today");
  });

  it("returns null for 204", async () => {
    const api = createApi(async () => new Response(null, { status: 204 }));
    expect(await api("/off", { method: "DELETE" })).toBeNull();
  });

  it("throws ApiError with the server's error code", async () => {
    const api = createApi(async () => jsonRes(422, { error: "future_date" }));
    await expect(api("/checkins")).rejects.toMatchObject({ status: 422, code: "future_date" });
  });

  it("an HTML page or redirect means the login expired", async () => {
    const html = createApi(async () => new Response("<html>", { status: 200, headers: { "content-type": "text/html" } }));
    await expect(html("/today")).rejects.toMatchObject({ code: "login_expired" });
    const redirect = createApi(async () => Response.redirect("https://x.cloudflareaccess.com/", 302));
    await expect(redirect("/today")).rejects.toMatchObject({ code: "login_expired" });
  });

  it("a failed fetch is a network error", async () => {
    const api = createApi(async () => {
      throw new TypeError("Failed to fetch");
    });
    const err = await api("/today").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 0, code: "network" });
  });
});

describe("shouldUseDark", () => {
  it("follows the setting, or the system when it is 'system'", () => {
    expect(shouldUseDark("dark", false)).toBe(true);
    expect(shouldUseDark("light", true)).toBe(false);
    expect(shouldUseDark("system", true)).toBe(true);
    expect(shouldUseDark("system", false)).toBe(false);
  });
});
