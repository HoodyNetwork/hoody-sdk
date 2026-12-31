// Keys > API keys: the person's warned Dismiss frees the send it was shown through core's warned release, never the
// proof rule. An older build's hold (its record carries no outcome nonce) is proved by nothing, so a
// proof-rule free refuses it: the row would stay, the Dismiss would say "Nothing was cleared" and the next press
// would show the earlier send again, with no way out. The warned Dismiss ends it.
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup } from "@testing-library/react";
import { renderPage, screen, userEvent, waitFor, within } from "@app/testing";
import { CHANGE_FMT, readChanges, underChangeStore, writeChanges, type StoredChange } from "@core/change-store";
import { heldChanges, reloadChangesForTests } from "@core/changes";
import { defineMutation } from "@core";
import { routes } from "./routes";
import page from "./page";
import strings from "./strings.en.json";
import kitStrings from "@kit/strings.en.json";
import { keys, sent, slowGate } from "./fixtures";
import { NOT_SETTLED, useSettleChange } from "./data";
import { forgetKept } from "./parts/SshTab";
import { openKey, railLine } from "./testInsp";
import { findSshReplace, openSshField, SSH_PATH } from "./testSsh";

// The SSH tab keeps its results beside the page (a later visit still shows them): each case starts from none.
afterEach(() => {
  slowGate.reset();
  forgetKept();
});

/** Core's held SSH key changes: each hold and the computer it names (none for an older writer's, converted). */
const sshHolds = () =>
  heldChanges("computer.ssh_key").map((h) => ({
    hold: h.hold,
    computer: (h.identity as { computer?: unknown } | null | undefined)?.computer,
  }));

const raw = (): StoredChange[] => readChanges() ?? [];
/** The stored records as an older writer left them (no format, no outcome nonce): core converts each held one on load
 *  into an older change that names no key and refuses every press of its kind. */
const asOldestBuild = (): void => {
  expect(writeChanges(raw().map((r) => { const { oc: _o, fmt: _f, ...rest } = r as StoredChange & { oc?: unknown }; void _o; void _f; return rest as StoredChange; }))).toBe(true);
};
/** The stored records as an older (fmt 1) build writes them: no outcome nonce. */
const asOlderBuild = (): void => {
  expect(writeChanges(raw().map((r) => { const { oc: _o, ...rest } = r as StoredChange & { oc?: unknown }; void _o; return { ...rest, fmt: CHANGE_FMT } as StoredChange; }))).toBe(true);
};

/** The page opened again on the records an older writer left (a reload). renderPage boots core on fresh storage, so the
 *  records are put back and loaded as a new tab loads them: every row and band then shows only what core holds, with
 *  the hold tokens of the loaded records (a row kept on screen across the rewrite would still name the token it had). */
const reopen = async (state: string, stored: StoredChange[]): Promise<void> => {
  cleanup();
  await renderPage(page, { state });
  // In the store's own turn: a turn the opening page began on the fresh storage ends before it, so none writes after.
  expect(await underChangeStore(() => writeChanges(stored))).toBe(true);
  await act(async () => { reloadChangesForTests(); });
};

describe("keys: the warned Dismiss of an older build's held pause", () => {
  it("frees it: the row leaves its unconfirmed state and nothing says 'Nothing was cleared'", async () => {
    await renderPage(page, { state: "readSlow" });
    const row = () => railLine(/ci-deploy/);
    await openKey(/ci-deploy/);
    await userEvent.click(await screen.findByRole("button", { name: strings["act.pause"] }));
    await within(row()).findByText(strings["state.unknown"], {}, { timeout: 8000 });
    const held = raw().filter((r) => r.pending);
    expect(held).toHaveLength(1);
    // The tab reloads its holds from a store an older build wrote: the row's hold names no outcome.
    asOlderBuild();
    await reopen("readSlow", raw());
    expect(raw().filter((r) => r.pending)).toHaveLength(1);
    // Opened again the page shows the list, with no key open: the table row.
    const again = () => screen.getByRole("row", { name: /ci-deploy/ });
    await screen.findByRole("row", { name: /ci-deploy/ }, { timeout: 8000 });
    await within(again()).findByText(strings["state.unknown"], {}, { timeout: 8000 });
    await userEvent.click(within(again()).getByRole("button", { name: kitStrings["table.rowActions"] }));
    const menu = await screen.findByRole("menu");
    await userEvent.click(within(menu).getByRole("menuitem", { name: new RegExp(strings["dismiss.act"]) }));
    const ask = await screen.findByRole("alertdialog");
    await userEvent.click(within(ask).getByRole("button", { name: strings["dismiss.go"] }));
    await waitFor(() => expect(within(again()).queryByText(strings["state.unknown"])).toBeNull(), { timeout: 8000 });
    expect(raw().filter((r) => r.pending)).toHaveLength(0);
    expect(screen.queryByText(strings["op.notSettledOf"].split("{{")[0]!, { exact: false })).toBeNull();
  }, 40000);
});

// The fixture's ci-deploy key (fixtures.ts keys[0]).
const ID = keys.find((k) => k.alias === "ci-deploy")!.id;

describe("keys: a held change no key row can show (an older writer's, converted on load)", () => {
  it("shows on the page's band, and its warned Stop tracking frees exactly it", async () => {
    await renderPage(page, { state: "readSlow" });
    const row = () => railLine(/ci-deploy/);
    await openKey(/ci-deploy/);
    await userEvent.click(await screen.findByRole("button", { name: strings["act.pause"] }));
    await within(row()).findByText(strings["state.unknown"], {}, { timeout: 8000 });
    asOldestBuild();
    await act(async () => { reloadChangesForTests(); });
    // Converted: it names no key, so no row shows it; the band does.
    const band = await screen.findByText(strings["held.unshown"], { exact: false }, { timeout: 8000 });
    expect(band).toBeInTheDocument();
    await waitFor(() => expect(within(row()).queryByText(strings["state.unknown"])).toBeNull(), { timeout: 8000 });
    expect(raw().filter((r) => r.pending)).toHaveLength(1);
    // A row's Stop tracking that names no hold frees nothing while that hold holds pauses back: never "freed".
    let said: unknown;
    await act(async () => { said = await useSettleChange().dismiss.setEnabled({ id: ID, on: false }, undefined); });
    expect(said).toBe(NOT_SETTLED);
    expect(raw().filter((r) => r.pending)).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: kitStrings["held.dismiss"] }));
    const ask = await screen.findByRole("alertdialog");
    await userEvent.click(within(ask).getByRole("button", { name: kitStrings["held.dismissGo"] }));
    await waitFor(() => expect(screen.queryByText(strings["held.unshown"], { exact: false })).toBeNull(), { timeout: 8000 });
    expect(raw().filter((r) => r.pending)).toHaveLength(0);
  }, 40000);
});

/** The stored records of key `id` as a build older still left them: no metadata at all (so no sender), no format, no
 *  outcome nonce. Core converts each held one on load into an older change that names no key and no sender. Every
 *  other record stays as written. */
const asMetalessBuild = (id: string): void => {
  expect(writeChanges(raw().map((r) => {
    if ((r.meta?.identity as { id?: unknown } | undefined)?.id !== id) return r;
    const { oc: _o, fmt: _f, meta: _m, ...rest } = r as StoredChange & { oc?: unknown };
    void _o; void _f; void _m;
    return rest as StoredChange;
  }))).toBe(true);
};

/** Another page's pause and resume of a key, on the same route (and so the same lock base) as this page's. */
const otherPagePause = defineMutation<{ id: string; on: boolean }>(routes.setEnabled, {
  lockKey: (v) => ({ id: v.id, on: v.on }),
  input: (v) => ({ params: { id: v.id }, body: { is_enabled: v.on } }),
  page: "account",
});
/** A key id the list does not hold. */
const UNLISTED = "ab12cd34ab12cd34ab12cd34";

describe("keys: a held pause that records no sender and names no key (an older writer's, converted on load)", () => {
  it("shows on the page's band and its warned Stop tracking frees exactly it; another page's held pause is neither listed nor freed", async () => {
    await renderPage(page, { state: "readSlow" });
    // Another page holds a pause of a key this list does not show: that page settles it, never this one.
    await act(async () => { await otherPagePause.run({ id: UNLISTED, on: false }); });
    expect(raw().filter((r) => r.pending)).toHaveLength(1);
    const row = () => railLine(/ci-deploy/);
    await openKey(/ci-deploy/);
    await userEvent.click(await screen.findByRole("button", { name: strings["act.pause"] }));
    await within(row()).findByText(strings["state.unknown"], {}, { timeout: 8000 });
    expect(raw().filter((r) => r.pending)).toHaveLength(2);
    asMetalessBuild(ID);
    await act(async () => { reloadChangesForTests(); });
    // No sender is recorded, so no page's own list holds it: the band lists it all the same.
    await screen.findByText(strings["held.unshown"], { exact: false }, { timeout: 8000 });
    await waitFor(() => expect(within(row()).queryByText(strings["state.unknown"])).toBeNull(), { timeout: 8000 });
    expect(raw().filter((r) => r.pending)).toHaveLength(2);
    // A row's Stop tracking that names no hold frees nothing while it holds pauses back: never "freed".
    let said: unknown;
    await act(async () => { said = await useSettleChange().dismiss.setEnabled({ id: ID, on: false }, undefined); });
    expect(said).toBe(NOT_SETTLED);
    expect(raw().filter((r) => r.pending)).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: kitStrings["held.dismiss"] }));
    const ask = await screen.findByRole("alertdialog");
    await userEvent.click(within(ask).getByRole("button", { name: kitStrings["held.dismissGo"] }));
    // The band goes: the other page's hold was never on it. It is still held, and still that page's.
    await waitFor(() => expect(screen.queryByText(strings["held.unshown"], { exact: false })).toBeNull(), { timeout: 8000 });
    const left = raw().filter((r) => r.pending);
    expect(left).toHaveLength(1);
    expect(left[0]?.meta?.identity).toEqual({ id: UNLISTED, on: false });
    expect(left[0]?.meta?.by).toEqual(expect.any(String));
  }, 40000);
});

const SSH_KEY = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFakeFixtureKeyOnly0000000000000000000000000 a@b";
const saveSsh = async () => {
  await userEvent.click(await openSshField("replace"));
  await userEvent.paste(SSH_KEY);
  await userEvent.click(screen.getByRole("button", { name: strings["ssh.saveReplace"] }));
};

describe("keys: an SSH key save held with no computer named (an older writer's, converted on load)", () => {
  it("a Save it refuses says so, a good read frees nothing, the band shows it and its warned Stop tracking frees it", async () => {
    const { queryClient } = await renderPage(page, { state: "sshCheckReadFails", path: SSH_PATH });
    await saveSsh();
    await screen.findByText(strings["ssh.pendingTitle"], {}, { timeout: 8000 });
    expect(sshHolds()).toHaveLength(1);
    asOldestBuild();
    await act(async () => { reloadChangesForTests(); });
    await screen.findByText(strings["held.unshown"], { exact: false }, { timeout: 8000 });
    // Converted: core still holds it, under a hold that names no computer.
    const [held] = sshHolds();
    expect(held?.computer).toBeUndefined();
    // A page that never saw the send (opened after it): the tab has no result of its own, only core's hold.
    await act(async () => { forgetKept(); });
    // The computer cannot be read (the state answers 503 after a save): the tab shows its read error, and the hold is
    // not hidden behind it: the band and its Stop tracking are on the page all the same.
    await act(async () => { await queryClient.resetQueries(); });
    expect(await screen.findByText(strings["ssh.read.server.title"], {}, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: strings["ssh.replace"] })).toBeNull();
    expect(screen.getByText(strings["held.unshown"], { exact: false })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: kitStrings["held.dismiss"], hidden: true })).toBeInTheDocument();
    expect(sshHolds()).toEqual([held]);
    // (The window with the read error stands over the page: the band's button is there once it closes, below.)
    // The computer answers again: a good read frees nothing (nothing proves an older writer's hold), the band stays.
    sent.setSsh = 0;
    await userEvent.click(screen.getByRole("button", { name: kitStrings["action.retry"] }));
    await waitFor(() => expect(screen.queryByText(strings["ssh.read.server.title"])).toBeNull(), { timeout: 8000 });
    expect(screen.getByText(strings["held.unshown"], { exact: false })).toBeInTheDocument();
    expect(sshHolds()).toEqual([held]);
    // Save: refused under that hold (nothing sent, nothing freed), and the tab says why instead of showing nothing.
    await userEvent.keyboard("{Escape}");
    await saveSsh();
    const refused =strings["ssh.refused.READ_BACK_FIRST"].split("{{name}}")[0]!;
    expect(await screen.findByText(refused, { exact: false }, { timeout: 8000 })).toBeInTheDocument();
    expect(sent.setSsh).toBe(0);
    expect(sshHolds()).toEqual([held]);
    // The window closes (what was typed is let go), and the band's warned Stop tracking frees exactly it.
    await userEvent.click(screen.getByRole("button", { name: strings["ssh.cancel"] }));
    await userEvent.click(await screen.findByRole("button", { name: kitStrings["drawer.discard"] }));
    await userEvent.click(await screen.findByRole("button", { name: kitStrings["held.dismiss"] }));
    const ask = await screen.findByRole("alertdialog");
    await userEvent.click(within(ask).getByRole("button", { name: kitStrings["held.dismissGo"] }));
    await waitFor(() => expect(screen.queryByText(strings["held.unshown"], { exact: false })).toBeNull(), { timeout: 8000 });
    expect(sshHolds()).toEqual([]);
    expect(raw().filter((r) => r.pending)).toHaveLength(0);
  }, 60000);
});
