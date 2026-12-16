// The footer's Check again, pressed from the keyboard. Check again and the Pause that replaces it
// once the change is proved are never the same button: focus moves to the pane's title, so a second Enter sends
// nothing. A Check again that proves nothing brings its banner into view and moves focus to it, so its words are seen.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderPage, screen, waitFor, within } from "@app/testing";
import userEvent from "@testing-library/user-event";
import { resetChanges } from "@core/changes";
import { editBodies, editRead, keys as rows, sent, slowGate } from "./fixtures";
import page from "./page";
import strings from "./strings.en.json";
import { inspFooter, inspPane } from "./testInsp";
import type { RawToken } from "./types";

const pauses = vi.hoisted(() => ({ sent: [] as unknown[] }));
vi.mock("./data", async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useSetEnabled: () => async (args: unknown) => {
    pauses.sent.push(args);
    return { outcome: "done" };
  },
}));
vi.mock("@kit", async (orig) => ({ ...(await orig<Record<string, unknown>>()), showToast: vi.fn() }));

const scrolled: Element[] = [];
const had = Element.prototype.scrollIntoView;

/** Opens ci-deploy, renames it, and leaves the edit held (its answer lost): the inspector band shows Check again, focused. */
async function heldEdit(): Promise<HTMLElement> {
  await renderPage(page, { state: "editHeld" });
  await waitFor(
    async () => {
      const row = screen.getByRole("row", { name: /ci-deploy/ });
      if (row.getAttribute("aria-selected") !== "true") await userEvent.click(row);
      expect(screen.getByRole("row", { name: /ci-deploy/ })).toHaveAttribute("aria-selected", "true");
    },
    { timeout: 10000, interval: 300 },
  );
  await userEvent.click(await within(inspFooter()!).findByRole("button", { name: strings["act.editKey"] }));
  const d = await screen.findByRole("dialog", { name: /^Edit / });
  const f = within(d).getByLabelText(strings["nk.name"]);
  await userEvent.clear(f);
  await userEvent.type(f, "ci-renamed");
  await userEvent.click(within(d).getByRole("button", { name: strings["ed.go"] }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: /^Edit / })).toBeNull());
  const check = await waitFor(() => within(inspPane()).getByRole("button", { name: strings["action.checkAgain"] }), { timeout: 8000 });
  check.focus();
  expect(document.activeElement).toBe(check);
  return check;
}

describe("the inspector's Check again from the keyboard", () => {
  beforeEach(() => {
    resetChanges();
    sent.edit = 0;
    sent.setEnabled = 0;
    sent.remove = 0;
    editBodies.length = 0;
    editRead.row = null;
    slowGate.reset();
    pauses.sent.length = 0;
    scrolled.length = 0;
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
  });
  afterEach(() => {
    Element.prototype.scrollIntoView = had;
  });

  it("a proved change moves focus to the pane's title: Pause never takes the press, and a second Enter sends nothing", async () => {
    const check = await heldEdit();
    editRead.row = { ...(rows[0] as RawToken), alias: "ci-renamed" };
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(within(inspPane()).queryByRole("button", { name: strings["action.checkAgain"] })).toBeNull(), { timeout: 8000 });
    const pause = await waitFor(() => within(inspFooter()!).getByRole("button", { name: strings["act.pause"] }), { timeout: 8000 });
    // A new button, not the old one renamed, and focus is not on it.
    expect(pause).not.toBe(check);
    await waitFor(() => expect(document.activeElement).toBe(inspPane().querySelector("h2[data-hub-title]")));
    expect(document.activeElement).not.toBe(pause);
    await userEvent.keyboard("{Enter}");
    await new Promise((r) => setTimeout(r, 300));
    expect(pauses.sent).toEqual([]);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  }, 60000);

  it("a check that proves nothing brings the banner into view and moves focus to it", async () => {
    await heldEdit();
    // editRead.row stays null: the fresh read fails, the change stays held, the banner's words change.
    await userEvent.keyboard("{Enter}");
    const banner = inspPane().querySelector<HTMLElement>("[data-key-banner]");
    expect(banner).not.toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(banner), { timeout: 8000 });
    expect(scrolled).toContain(banner);
    // The change is still held: Check again stays in the banner, and nothing was paused.
    expect(within(inspPane()).getByRole("button", { name: strings["action.checkAgain"] })).toBeInTheDocument();
    expect(pauses.sent).toEqual([]);
  }, 60000);

  it("while the change is held, the footer hides so Check again and Stop tracking appear once in the band; once proved, Pause and Edit key return", async () => {
    await heldEdit();
    expect(inspFooter()).toBeNull();
    const banner = inspPane().querySelector<HTMLElement>("[data-key-banner]")!;
    expect(within(banner).getAllByRole("button").map((b) => b.textContent)).toEqual([
      strings["action.checkAgain"],
      strings["dismiss.act"],
    ]);
    editRead.row = { ...(rows[0] as RawToken), alias: "ci-renamed" };
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(within(inspPane()).queryByRole("button", { name: strings["action.checkAgain"] })).toBeNull(), { timeout: 8000 });
    const after = await waitFor(() => within(inspFooter()!).getAllByRole("button"), { timeout: 8000 });
    expect(after.map((b) => b.textContent)).toEqual([strings["act.pause"], strings["act.editKey"]]);
    expect(after[0]!.getAttribute("aria-disabled")).not.toBe("true");
    expect(pauses.sent).toEqual([]);
  }, 60000);

  it("the footer is one per open key: another key's footer is new buttons, so an earlier key's Check again ends with its footer", async () => {
    await renderPage(page, { state: "editHeld" });
    const open = async (name: RegExp) =>
      waitFor(
        async () => {
          const row = screen.getByRole("row", { name });
          if (row.getAttribute("aria-selected") !== "true") await userEvent.click(row);
          expect(screen.getByRole("row", { name })).toHaveAttribute("aria-selected", "true");
        },
        { timeout: 10000, interval: 300 },
      );
    await open(/ci-deploy/);
    const first = await within(inspFooter()!).findByRole("button", { name: strings["act.editKey"] });
    await open(/sdk-readonly/);
    const second = await waitFor(() => {
      const b = within(inspFooter()!).getByRole("button", { name: strings["act.editKey"] });
      expect(inspPane().querySelector("h2[data-hub-title]")?.textContent).toMatch(/sdk-readonly/);
      return b;
    }, { timeout: 8000 });
    expect(second).not.toBe(first);
    expect(first.isConnected).toBe(false);
  }, 60000);
});
