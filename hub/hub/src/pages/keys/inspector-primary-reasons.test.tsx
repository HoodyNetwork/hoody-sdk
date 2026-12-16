// The key inspector while a change of this page's is not confirmed: the footer's Check again is the
// one enabled primary on the page, the page's New key included, also when the key is read-only in the realm shown;
// and every off item in the header's ⋯ says why.
import { describe, expect, it } from "vitest";
import userEvent from "@testing-library/user-event";
import { act, renderPage, screen, waitFor, within } from "@app/testing";
import { setRealm } from "@core/ctx";
import { REALM_A, sent } from "./fixtures";
import page from "./page";
import strings from "./strings.en.json";
import { inspFooter, inspPane, itemOff, openInspMenu } from "./testInsp";

const openRow = async (name: RegExp) => {
  await waitFor(
    async () => {
      const row = screen.getByRole("row", { name });
      if (row.getAttribute("aria-selected") !== "true") await userEvent.click(row);
      expect(screen.getByRole("row", { name })).toHaveAttribute("aria-selected", "true");
    },
    { timeout: 10000, interval: 300 },
  );
};
const enabledPrimaries = () =>
  [...document.querySelectorAll<HTMLButtonElement>('button[data-variant="primary"]')]
    .filter((b) => !b.disabled && b.getAttribute("aria-disabled") !== "true")
    .map((b) => b.textContent);
/** Each off item of the open ⋯ with the text its aria-describedby points to. */
const offReasons = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole("menuitem")
    .filter(itemOff)
    .map((i) => ({
      item: i.textContent,
      why: (i.getAttribute("aria-describedby") ?? "")
        .split(/\s+/)
        .filter(Boolean)
        .map((id) => document.getElementById(id)?.textContent ?? "")
        .join(" ")
        .trim(),
    }));

describe("an unconfirmed change in the key inspector", () => {
  it("a held pause of an All realms key, then one realm shown: Check again is the one enabled primary, and each off ⋯ item says why", async () => {
    sent.setEnabled = 0;
    await renderPage(page, { state: "pauseHeld", realm: "all" });
    await openRow(/sdk-readonly/);
    await userEvent.click(await within(inspFooter()!).findByRole("button", { name: strings["act.pause"] }));
    await waitFor(() => within(inspPane()).getByRole("button", { name: strings["action.checkAgain"] }), { timeout: 8000 });
    expect(inspFooter()).toBeNull();
    // Under All realms the key is editable: Check again is the one primary already.
    expect(enabledPrimaries()).toEqual([strings["action.checkAgain"]]);
    let menu = await openInspMenu();
    let off = offReasons(menu);
    expect(off.length).toBeGreaterThan(0);
    for (const o of off) expect(o.why, o.item ?? "").toContain(strings["act.why.unknown"].split("{{name}}")[0]!.trim());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

    act(() => setRealm(REALM_A));
    await waitFor(() => within(inspPane()).getByRole("button", { name: strings["action.checkAgain"] }), { timeout: 8000 });
    expect(inspFooter()).toBeNull();
    // Read-only here, Check again still offered (it only reads): New key gives way to it.
    expect(enabledPrimaries()).toEqual([strings["action.checkAgain"]]);
    menu = await openInspMenu();
    off = offReasons(menu);
    expect(off.length).toBeGreaterThan(0);
    for (const o of off) expect(o.why, o.item ?? "").toBe(strings["band.readonly"]);
  }, 60000);
});
