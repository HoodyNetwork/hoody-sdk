// Keys > Shared: while a Check again is reading, that Check shows it is busy and the Dismiss of the same change is
// off until the read answers, as on the API keys and SSH tabs (a Dismiss now could free a change the read is about to
// settle, and its send could go out a second time). Two places: a row's pause, resume or edit, and the banner over
// unresolved shares. (A stop is checked in the Stop dialog, which cannot be closed while its Check reads.)
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { showToast } from "@kit";
import { act, renderPage, screen, userEvent, waitFor, within } from "@app/testing";
import { capture } from "@core";
import { setRealm } from "@core/ctx";
import { resetChanges } from "@core/changes";
import { resetAttempts } from "@core/attempts";
import { ATTEMPT_PREFIX, readChanges, writeChanges } from "@core/change-store";
import { REALM_A, managedShare, sharedServer } from "./fixtures";
import { ledgerFor, resetLedgers } from "./share-logic";
import page from "./page";
import strings from "./strings.en.json";
import { itemOff } from "./testInsp";

vi.mock("@kit", async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: vi.fn() }));

function freshStart(): void {
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  resetLedgers();
  vi.mocked(showToast).mockClear();
}

const robin = () => managedShare(4, 70, { alias: "hoody share efghijklmnop Robin" });
const rowOf = () => screen.findByRole("row", { name: /Robin/ }, { timeout: 10000 });
const openShared = async () => {
  const view = await renderPage(page, { state: "sharedServer", path: "/keys/shared" });
  act(() => setRealm(REALM_A));
  return view;
};
/** Holds the next read of the list until `release()`; `out()`: that read has arrived and is waiting. */
function holdNextList(): { release: () => void; out: () => boolean } {
  let release = (): void => {};
  let arrived = false;
  const held = new Promise<void>((go) => {
    release = go;
  });
  sharedServer.beforeList = () => {
    arrived = true;
    return held;
  };
  return { release: () => release(), out: () => arrived };
}
let gate: ReturnType<typeof holdNextList> | null = null;

describe("Shared tab: a Check again that is out turns the Dismiss of the same change off", () => {
  beforeEach(() => freshStart());
  afterEach(() => {
    gate?.release();
    gate = null;
    sharedServer.beforeList = null;
  });

  it("a row's pause that may have gone through: while Check again is reading, Check again and Stop tracking are off in the row menu until the read answers", async () => {
    sharedServer.reset([robin()]);
    sharedServer.setEnabled = "lost";
    await openShared();
    const openMenu = async () => {
      await userEvent.click(within(await rowOf()).getByRole("button", { name: /^More for the / }));
      return screen.findByRole("menu");
    };
    await userEvent.click(within(await openMenu()).getByRole("menuitem", { name: new RegExp(strings["share.pause"]) }));
    await within(await rowOf()).findByText(strings["state.unknown"], {}, { timeout: 8000 });
    let menu = await openMenu();
    expect(itemOff(within(menu).getByRole("menuitem", { name: new RegExp(strings["dismiss.act"]) }))).toBe(false);
    gate = holdNextList();
    await userEvent.click(within(menu).getByRole("menuitem", { name: new RegExp(strings["state.checkAgain"]) }));
    await waitFor(() => expect(gate?.out()).toBe(true));
    menu = await openMenu();
    expect(itemOff(within(menu).getByRole("menuitem", { name: new RegExp(strings["state.checkAgain"]) }))).toBe(true);
    expect(itemOff(within(menu).getByRole("menuitem", { name: new RegExp(strings["dismiss.act"]) }))).toBe(true);
    await userEvent.keyboard("{Escape}");
    gate.release();
    // The share is still live: the read proved nothing, and the row menu keeps both ways out enabled again.
    await waitFor(
      async () => {
        const m = await openMenu();
        const off = itemOff(within(m).getByRole("menuitem", { name: new RegExp(strings["dismiss.act"]) }));
        await userEvent.keyboard("{Escape}");
        expect(off).toBe(false);
      },
      { timeout: 8000 },
    );
    expect(sharedServer.sent.filter((x) => x.kind === "setEnabled")).toHaveLength(1);
  }, 40000);

  it("while the row's Check is out, Stop tracking stays disabled and sends nothing", async () => {
    sharedServer.reset([robin()]);
    sharedServer.setEnabled = "lost";
    await openShared();
    const openMenu = async () => {
      await userEvent.click(within(await rowOf()).getByRole("button", { name: /^More for the / }));
      return screen.findByRole("menu");
    };
    await userEvent.click(within(await openMenu()).getByRole("menuitem", { name: new RegExp(strings["share.pause"]) }));
    await within(await rowOf()).findByText(strings["state.unknown"], {}, { timeout: 8000 });
    gate = holdNextList();
    await userEvent.click(within(await openMenu()).getByRole("menuitem", { name: new RegExp(strings["state.checkAgain"]) }));
    await waitFor(() => expect(gate?.out()).toBe(true));
    const menu = await openMenu();
    const dismissItem = within(menu).getByRole("menuitem", { name: new RegExp(strings["dismiss.act"]) });
    expect(itemOff(dismissItem)).toBe(true);
    await userEvent.click(dismissItem);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await userEvent.keyboard("{Escape}");
    gate.release();
    // Still unconfirmed: the row keeps Check again (the read proved nothing).
    await within(await rowOf()).findByText(strings["said.notYet"], {}, { timeout: 8000 });
    const after = await openMenu();
    expect(within(after).getByRole("menuitem", { name: new RegExp(strings["state.checkAgain"]) })).toBeInTheDocument();
  }, 40000);

  it("the banner over unresolved shares: while its Check is out, its Dismiss is off", async () => {
    sharedServer.reset([robin()]);
    ledgerFor(capture().account, REALM_A).push({ alias: "hoody share shown0000", state: "unknown", id: null });
    await openShared();
    const title = await screen.findByText(strings["share.cantCheck"], undefined, { timeout: 8000 });
    const banner = title.closest("div[class*='heldBanner']") as HTMLElement;
    expect(banner).not.toBeNull();
    const dismiss = () => within(banner).getByRole("button", { name: strings["dismiss.act"] });
    expect(dismiss()).toBeEnabled();
    gate = holdNextList();
    await userEvent.click(within(banner).getByRole("button", { name: /Check again/ }));
    await waitFor(() => expect(gate?.out()).toBe(true));
    await waitFor(() => expect(dismiss()).toBeDisabled());
    gate.release();
    await waitFor(() => expect(dismiss()).toBeEnabled(), { timeout: 8000 });
    // Not proved (the list holds no such share): the entry is still unresolved.
    expect(ledgerFor(capture().account, REALM_A).find((x) => x.alias === "hoody share shown0000")?.state).toBe("unknown");
  }, 40000);
});
