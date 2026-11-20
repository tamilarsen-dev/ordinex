import { describe, expect, it } from "vitest";
import { recordCheckin } from "../src/web/sw-actions";

const json = (status: number) =>
  new Response(JSON.stringify({ id: "x" }), { status, headers: { "content-type": "application/json" } });

const checkin = { routine_id: "01ROUTINE", date: "2026-11-20" };
const FAILED = "Couldn't save — open ORDINEX";

describe("recordCheckin (service worker → API)", () => {
  it("PUTs the check-in with credentials and reports success", async () => {
    let seen: { url: string; init?: RequestInit } | undefined;
    const result = await recordCheckin("full", checkin, async (input, init) => {
      seen = { url: String(input), init };
      return json(200);
    });
    expect(seen?.url).toBe("/api/checkins");
    expect(seen?.init?.method).toBe("PUT");
    expect(seen?.init?.credentials).toBe("include");
    expect(seen?.init?.redirect).toBe("manual");
    expect(JSON.parse(String(seen?.init?.body))).toEqual({
      routine_id: "01ROUTINE",
      date: "2026-11-20",
      value: "full",
      source: "notification",
    });
    expect(result).toEqual({ title: "Saved: Full", body: "Recorded in ORDINEX." });
  });

  it("sends minimum as the value", async () => {
    let body: unknown;
    const result = await recordCheckin("minimum", checkin, async (_i, init) => {
      body = JSON.parse(String(init?.body));
      return json(200);
    });
    expect(body).toMatchObject({ value: "minimum" });
    expect(result.title).toBe("Saved: Minimum");
  });

  it("reports failure when Access answers with its HTML login page", async () => {
    const result = await recordCheckin("minimum", checkin, async () =>
      new Response("<html>login</html>", { status: 200, headers: { "content-type": "text/html" } }),
    );
    expect(result.title).toBe(FAILED);
  });

  it("reports failure on a redirect to the login page", async () => {
    const redirect = Response.redirect("https://team.cloudflareaccess.com/login", 302);
    expect((await recordCheckin("full", checkin, async () => redirect)).title).toBe(FAILED);
  });

  it("reports failure on a server error", async () => {
    expect((await recordCheckin("full", checkin, async () => json(500))).title).toBe(FAILED);
  });

  it("a rejected check-in (4xx JSON) is not blamed on the login", async () => {
    const result = await recordCheckin("full", checkin, async () => json(422));
    expect(result).toEqual({ title: "Couldn't save this check-in", body: "Open ORDINEX to check in from the app." });
  });

  it("reports failure when offline", async () => {
    const result = await recordCheckin("full", checkin, async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(result.title).toBe(FAILED);
  });
});
