// Vitest: the State filter's chips and rows are counted anew when the State choice changes. The State filter reads what
// KeysTab keeps under the chosen State (a key paused under Active stays listed there), and that is settled in the same
// render after the view has counted. So when it changes (a State chosen, switched or cleared), the view must be handed
// new filters in a later render, or its counts stay those of the old choice until some other input changes (pause the
// only active key under Active, clear State: Active still counted 1). The view (kit useDataView) is the real one, only
// watched: each render's filters and its State choice are recorded.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderPage, waitFor } from "@app/testing";
import type * as Kit from "@kit";
import { resetChanges } from "@core/changes";
import page from "./page";

type Seen = { filters: unknown; state: string | undefined; counts: Record<string, number | undefined>; truth: Record<string, number> };
const seen = vi.hoisted(() => ({ renders: [] as Seen[] }));
vi.mock("@kit", async (orig) => {
  const real = await orig<typeof Kit>();
  return {
    ...real,
    useDataView: ((o: Parameters<typeof real.useDataView>[0]) => {
      const v = real.useDataView(o);
      const f = v.filterValue("state");
      // The State chip's counts as shown, and the keys the view was handed, counted by their own state.
      const chip = v.chips.find((c) => c.id === "state");
      const counts = Object.fromEntries((chip?.options ?? []).map((x) => [x.value, x.count]));
      const truth: Record<string, number> = {};
      for (const r of (o.rows ?? []) as readonly { key: { state: string } }[]) truth[r.key.state] = (truth[r.key.state] ?? 0) + 1;
      seen.renders.push({ filters: o.filters, state: f?.kind === "single" ? f.value : undefined, counts, truth });
      return v;
    }) as typeof real.useDataView,
  };
});

afterEach(() => {
  cleanup();
  resetChanges();
  seen.renders.length = 0;
});

describe("keys: the State choice changes, the view counts again", () => {
  it.each([
    ["switched", "/keys?state=paused", "paused"],
    ["cleared", "/keys", undefined],
  ] as const)("State %s: a later render hands the view new filters", async (_what, to, want) => {
    const { router } = await renderPage(page, {});
    // The list opens on Active (the default State, set once the first list arrives).
    await waitFor(() => expect(seen.renders.at(-1)?.state).toBe("active"), { timeout: 10000 });
    const before = seen.renders.length;
    act(() => router.history.push(to));
    await waitFor(() => expect(seen.renders.at(-1)?.state).toBe(want), { timeout: 10000 });
    await new Promise((r) => setTimeout(r, 300));
    const after = seen.renders.slice(before);
    // The first render under the new choice still has the filters made before it (the view counted against the old
    // keep); the view's last render must have been handed new ones.
    const first = after.find((r) => r.state === want)!;
    const last = after.at(-1)!;
    expect(last.state).toBe(want);
    expect(last.filters).not.toBe(first.filters);
    // And the counts it shows are those of the keys listed (no change is held here, nothing is kept across the
    // switch): each State counts exactly the keys in that state.
    expect(Object.values(last.truth).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    for (const s of ["active", "paused", "expired"]) expect(last.counts[s]).toBe(last.truth[s] ?? 0);
  }, 40000);
});
