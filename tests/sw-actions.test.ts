import { describe, expect, it } from "vitest";
import { recordAction } from "../src/web/sw-actions";

const json = (status: number) =>
  new Response(JSON.stringify({ id: "x" }), { status, headers: { "content-type": "application/json" } });

describe("recordAction (service worker → API)", () => {
  it("posts the action with credentials and reports success", async () => {
    let seen: { url: string; init?: RequestInit } | undefined;
    const result = await recordAction("full", async (input, init) => {
      seen = { url: String(input), init };
      return json(201);
    });
    expect(seen?.url).toBe("/api/spike/actions");
    expect(seen?.init?.method).toBe("POST");
    expect(seen?.init?.credentials).toBe("include");
    expect(seen?.init?.redirect).toBe("manual");
    expect(JSON.parse(String(seen?.init?.body))).toEqual({ action: "full" });
    expect(result).toEqual({ title: "Saved: Full", body: "Recorded in ORDINEX." });
  });

  it("reports failure when Access answers with its HTML login page", async () => {
    const result = await recordAction("minimum", async () =>
      new Response("<html>login</html>", { status: 200, headers: { "content-type": "text/html" } }),
    );
    expect(result.title).toBe("Couldn't save — open ORDINEX");
  });

  it("reports failure on a redirect to the login page", async () => {
    const redirect = Response.redirect("https://team.cloudflareaccess.com/login", 302);
    expect((await recordAction("full", async () => redirect)).title).toBe("Couldn't save — open ORDINEX");
  });

  it("reports failure on a server error", async () => {
    expect((await recordAction("full", async () => json(500))).title).toBe("Couldn't save — open ORDINEX");
  });

  it("reports failure when offline", async () => {
    const result = await recordAction("full", async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(result.title).toBe("Couldn't save — open ORDINEX");
  });
});
