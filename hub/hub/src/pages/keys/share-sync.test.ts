// Vitest: the Shared tab's hold sync merge (mergeHeldOps). A sync a later change made stale never lands (the tab drops
// it on core's change version: share-sync.mounted.test.tsx), so the merge takes what core holds as current.
import { describe, expect, it } from "vitest";
import { mergeHeldOps } from "./share-logic";

type Op = { kind: "busy" | "unknown"; hold?: string; away?: unknown; said?: string };
const held = (hold: string, said?: string): Op => ({ kind: "unknown", hold, ...(said ? { said } : {}) });

describe("mergeHeldOps", () => {
  it("what core holds replaces what was synced; a send on its way stays", () => {
    const o = { a: held("h1"), b: { kind: "busy" } as Op };
    expect(mergeHeldOps(o, { c: held("h3") })).toEqual({ b: { kind: "busy" }, c: held("h3") });
  });

  it("a row core no longer holds goes", () => {
    expect(mergeHeldOps({ a: held("h1", "not yet") }, {})).toEqual({});
  });

  it("a moved hold replaces the shown row, even one its Check just said something on", () => {
    // The Check read the hold as moved and said so on the old send's row; core's newer hold is what the row shows.
    expect(mergeHeldOps({ a: held("h1", "moved") }, { a: held("h2") })).toEqual({ a: held("h2") });
  });

  it("the same entries return the same object; a held one keeps what its Check said", () => {
    const o = { a: held("h1", "not yet") };
    expect(mergeHeldOps(o, { a: held("h1") })).toBe(o);
  });

  it("a held row that another page now holds shows that, and keeps its note while it stays so", () => {
    const away = { page: "bots" };
    const now = mergeHeldOps({ a: held("h1", "not yet") }, { a: { ...held("h1"), away } });
    expect(now).toEqual({ a: { ...held("h1"), away } });
    const o = { a: { ...held("h1", "held elsewhere"), away } };
    expect(mergeHeldOps(o, { a: { ...held("h1"), away } })).toBe(o);
  });
});
