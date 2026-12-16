// Keys > Shared access, what a row says and offers in three states: a share ending within a day shows its time on
// screen ("Today 14:30"), a share whose text never reached this page reads as lost (never Active) and opens its
// read-only details, and a pause another page holds leaves this page's Stop free (only a stop held elsewhere keeps it
// off, with the reason).
import { beforeEach, describe, expect, it } from "vitest";
import { act, renderPage, screen, userEvent, waitFor, within } from "@app/testing";
import { defineMutation } from "@core";
import { resetAttempts } from "@core/attempts";
import { resetChanges } from "@core/changes";
import { ATTEMPT_PREFIX, readChanges, writeChanges } from "@core/change-store";
import { setRealm } from "@core/ctx";
import { REALM_A, managedShare, sharedServer } from "./fixtures";
import page from "./page";
import { routes } from "./routes";
import { resetLedgers } from "./share-logic";
import strings from "./strings.en.json";

beforeEach(() => {
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  resetLedgers();
  sharedServer.reset([]);
});

/** Another page's pause of a share, on this page's route and lock. */
const otherPagePause = defineMutation<{ id: string; on: boolean }>(routes.setEnabled, {
  lockKey: (v) => ({ id: v.id, on: v.on }),
  input: (v) => ({ params: { id: v.id }, body: { is_enabled: v.on } }),
  page: "account",
});

const rowOf = (who: string) => screen.findByRole("row", { name: new RegExp(who) }, { timeout: 10000 });
const esc = (x: string) => x.replace(/[.*+?^$()[\]\\|{}]/g, "\\$&");
/** A "Today {{time}}" string as a pattern: its words around any time. */
const asPattern = (text: string) => {
  const [pre = "", post = ""] = text.split("{{time}}");
  return new RegExp(`^${esc(pre)}\\d.*${esc(post)}$`);
};

describe("keys: Shared rows", () => {
  it("a share ending within a day shows its time on screen, as Today or Tomorrow", async () => {
    sharedServer.reset([managedShare(1, 3, { alias: "hoody share bcdefghijklm Soon" })]);
    await renderPage(page, { state: "sharedServer", path: "/keys/shared" });
    const row = await rowOf("Soon");
    const ends = within(row).getAllByRole("cell").map((c) => c.textContent?.trim() ?? "");
    const today = asPattern(strings["share.todayAt"]);
    const tomorrow = asPattern(strings["share.tomorrowAt"]);
    expect(ends.some((x) => today.test(x) || tomorrow.test(x)), `one cell reads Today/Tomorrow with a time: ${JSON.stringify(ends)}`).toBe(true);
  }, 30000);

  it("a pause another page holds marks the row and links to that page; Stop stays free here", async () => {
    const share = managedShare(4, 70, { alias: "hoody share efghijklmnop Robin" });
    sharedServer.reset([share]);
    sharedServer.setEnabled = "lost";
    await renderPage(page, { state: "sharedServer", path: "/keys/shared" });
    act(() => setRealm(REALM_A));
    await rowOf("Robin");
    await act(async () => {
      await otherPagePause.run({ id: share.id, on: false });
    });
    const row = await screen.findByRole("row", { name: new RegExp(strings["state.heldElsewhere"]) }, { timeout: 10000 });
    await userEvent.click(within(row).getByRole("button", { name: /^More for the / }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByRole("menuitem", { name: new RegExp(strings["op.openSender"]) })).toBeInTheDocument();
    const stop = within(menu).getByRole("menuitem", { name: new RegExp(strings["share.stopGo"]) });
    expect(stop).not.toHaveAttribute("aria-disabled", "true");
    expect(within(menu).queryByText(strings["op.heldElsewhereOf"].replace("{{name}}", "Robin"))).toBeNull();
    await userEvent.click(stop);
    expect(await screen.findByRole("alertdialog", undefined, { timeout: 8000 })).toBeInTheDocument();
  }, 40000);
});

describe("keys: a share whose text never reached this page", () => {
  it("its row reads lost, not Active, and pressing it opens its read-only details", async () => {
    await renderPage(page, { state: "shareTextLostListed", path: "/keys/shared" });
    await userEvent.click(await screen.findByRole("button", { name: strings["action.share"] }, { timeout: 8000 }));
    const drawer = await screen.findByRole("dialog");
    await userEvent.click(within(drawer).getByRole("button", { name: strings["share.review"] }));
    await userEvent.click(await within(drawer).findByRole("button", { name: strings["share.create"] }));
    await within(drawer).findByText(strings["share.lostSecret"], undefined, { timeout: 8000 });
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), { timeout: 8000 });
    // The banner's Check again reads the list: the share is there, its text lost.
    await userEvent.click(await screen.findByRole("button", { name: strings["action.checkAgain"] }, { timeout: 8000 }));
    const lost = await screen.findByText(strings["share.lostRowShort"], undefined, { timeout: 8000 });
    const row = lost.closest("tr") as HTMLElement;
    expect(within(row).queryByText(strings["state.active"])).toBeNull();
    await userEvent.click(within(row).getAllByRole("cell")[0]!);
    const d = await screen.findByRole("dialog", { name: strings["share.details"] });
    expect(within(d).queryByRole("textbox")).toBeNull();
  }, 40000);
});
