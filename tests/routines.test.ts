import { beforeEach, describe, expect, it } from "vitest";
import { call, json, resetDb, routineBody } from "./helpers/api";

type Routine = Record<string, unknown> & { id: string; sort: number; archived_at: string | null; session_id: string | null };

beforeEach(resetDb);

describe("sessions", () => {
  it("create, list, patch, delete", async () => {
    const created = await call("POST", "/sessions", { name: "Main" });
    expect(created.status).toBe(201);
    const s = await json<{ id: string; name: string; sort: number }>(created);
    expect(s).toMatchObject({ name: "Main", sort: 0 });

    const patched = await json(call("PATCH", `/sessions/${s.id}`, { name: "Main track" }));
    expect(patched.name).toBe("Main track");

    expect(await json(call("GET", "/sessions"))).toHaveLength(1);
    expect((await call("DELETE", `/sessions/${s.id}`)).status).toBe(204);
    expect(await json(call("GET", "/sessions"))).toEqual([]);
  });

  it("PATCH unknown id → 404", async () => {
    expect((await call("PATCH", "/sessions/nope", { name: "x" })).status).toBe(404);
  });

  it("deleting a session nulls session_id on its routines", async () => {
    const s = await json<{ id: string }>(call("POST", "/sessions", { name: "Main" }));
    const r = await json<Routine>(call("POST", "/routines", routineBody({ session_id: s.id })));
    expect(r.session_id).toBe(s.id);
    await call("DELETE", `/sessions/${s.id}`);
    const [after] = await json<Routine[]>(call("GET", "/routines"));
    expect(after?.session_id).toBeNull();
  });
});

describe("routines", () => {
  it("create returns snake_case row with id and timestamps", async () => {
    const res = await call("POST", "/routines", routineBody());
    expect(res.status).toBe(201);
    const r = await json<Routine>(res);
    expect(r).toMatchObject({ ...routineBody(), sort: 0, archived_at: null });
    expect(r.id).toHaveLength(26);
    expect(r.created_at).toBe("2026-11-20T05:00:00.000Z");
  });

  it("auto sort increments", async () => {
    await call("POST", "/routines", routineBody());
    const second = await json<Routine>(call("POST", "/routines", routineBody({ name: "DSA" })));
    expect(second.sort).toBe(1);
  });

  it("time null is accepted", async () => {
    expect((await call("POST", "/routines", routineBody({ time: null }))).status).toBe(201);
  });

  it.each([[{ days: "11111" }], [{ color: "blue" }], [{ time: "9:00" }], [{ name: "" }], [{ extra: 1 }]])(
    "rejects %j with 400",
    async (over) => {
      expect((await call("POST", "/routines", routineBody(over))).status).toBe(400);
    },
  );

  it("unknown session_id → 422 unknown_session", async () => {
    const res = await call("POST", "/routines", routineBody({ session_id: "nope" }));
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: "unknown_session" });
  });

  it("PATCH updates given fields only; unknown id → 404", async () => {
    const r = await json<Routine>(call("POST", "/routines", routineBody()));
    const p = await json<Routine>(call("PATCH", `/routines/${r.id}`, { minimum_version: "2 pages", days: "1111100" }));
    expect(p).toMatchObject({ name: "Read", minimum_version: "2 pages", days: "1111100" });
    expect((await call("PATCH", "/routines/nope", { name: "x" })).status).toBe(404);
  });

  it("DELETE archives; hidden by default, shown with include_archived=1; second DELETE keeps timestamp", async () => {
    const r = await json<Routine>(call("POST", "/routines", routineBody()));
    expect((await call("DELETE", `/routines/${r.id}`)).status).toBe(204);
    expect(await json(call("GET", "/routines"))).toEqual([]);
    const [archived] = await json<Routine[]>(call("GET", "/routines?include_archived=1"));
    expect(archived?.archived_at).toBe("2026-11-20T05:00:00.000Z");

    await call("DELETE", `/routines/${r.id}`, undefined, { now: new Date("2026-11-22T05:00:00Z") });
    const [again] = await json<Routine[]>(call("GET", "/routines?include_archived=1"));
    expect(again?.archived_at).toBe("2026-11-20T05:00:00.000Z");
  });

  it("DELETE unknown id → 404", async () => {
    expect((await call("DELETE", "/routines/nope")).status).toBe(404);
  });
});
