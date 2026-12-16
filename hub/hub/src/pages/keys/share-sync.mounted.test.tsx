// The Shared tab's hold sync, mounted: the page-level held-change read is delayed (its
// answer was taken before, delivered after) while the row is cleared on the page (a warned Dismiss). The tab's own freshness
// rule (opSeq / opAt) decides, so the older answer never brings the cleared row's Check again back.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderPage, screen, userEvent, waitFor, within } from "@app/testing";
import { setRealm } from "@core/ctx";
import { resetChanges } from "@core/changes";
import { resetAttempts } from "@core/attempts";
import { ATTEMPT_PREFIX, readChanges, writeChanges } from "@core/change-store";
import { REALM_A, managedShare, sharedServer } from "./fixtures";
import { resetLedgers } from "./share-logic";
import page from "./page";
import type * as DataModule from "./data";
import strings from "./strings.en.json";

const gate: { wait: Promise<void> | null; taken: number } = { wait: null, taken: 0 };
vi.mock("./data", async (orig) => {
  const real = await orig<typeof DataModule>();
  return {
    ...real,
    // The real read; a "still held" answer is held back while a gate is set (taken now, delivered later).
    isChangePending: (async (...a: Parameters<typeof real.isChangePending>) => {
      const r = await real.isChangePending(...a);
      const w = gate.wait;
      if (w && r) {
        gate.taken++;
        await w;
      }
      return r;
    }) as typeof real.isChangePending,
  };
});

const rowOf = (who: string) => screen.findByRole("row", { name: new RegExp(who) }, { timeout: 10000 });
const robin = () => managedShare(4, 70, { alias: "hoody share efghijklmnop Robin" });

beforeEach(() => {
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  resetLedgers();
  gate.wait = null;
  gate.taken = 0;
});

describe("Shared tab: a delayed hold sync never undoes a row cleared meanwhile", () => {
  it("the held pause the person stopped tracking while the sync's older answer waits stays cleared", async () => {
    sharedServer.reset([robin()]);
    sharedServer.setEnabled = "lost";
    await renderPage(page, { state: "sharedServer", path: "/keys/shared" });
    act(() => setRealm(REALM_A));
    const row = await rowOf("Robin");
    await userEvent.click(within(row).getByRole("button", { name: /^More for the / }));
    await userEvent.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: strings["share.pause"] }));
    await within(await rowOf("Robin")).findByText(strings["state.unknown"], {}, { timeout: 8000 });
    // A list read starts the sync; its held-change answer (still held) is taken now and delivered later.
    let release = () => {};
    gate.wait = new Promise<void>((r) => (release = r));
    // A field that changes the list answer, so the read is a new list and the sync runs again for it.
    (sharedServer.rows[0] as { last_used_at?: string }).last_used_at = new Date().toISOString();
    await userEvent.click(screen.getByRole("button", { name: /^Refresh/ }));
    await waitFor(() => expect(gate.taken).toBeGreaterThan(0), { timeout: 8000 });
    // Meanwhile the person stops tracking it on the page (the warned Dismiss): the row is cleared locally, and the list
    // read the sync answers for stays the current one (a Check again would read the list anew and end the sync).
    gate.wait = null;
    await userEvent.click(within(await rowOf("Robin")).getByRole("button", { name: /^More for the / }));
    await userEvent.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: new RegExp(strings["dismiss.act"]) }));
    const ask = await screen.findByRole("alertdialog");
    await userEvent.click(within(ask).getByRole("button", { name: strings["dismiss.go"] }));
    await waitFor(() => expect(within(screen.getByRole("row", { name: /Robin/ })).queryByText(strings["state.unknown"])).toBeNull(), { timeout: 8000 });
    // The older answer arrives: the row stays as the page left it.
    await act(async () => {
      release();
      await new Promise((r) => setTimeout(r, 200));
    });
    expect(within(screen.getByRole("row", { name: /Robin/ })).queryByText(strings["state.unknown"])).toBeNull();
    expect(sharedServer.sent).toHaveLength(1);
  }, 40000);
});
