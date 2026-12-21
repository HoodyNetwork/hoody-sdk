// Vitest: a Check again that proves a held delete closes only its own key's pane. Check again pressed in ci-deploy's
// pane (its delete unconfirmed), then sdk-readonly opened while that read is out: when the read proves ci-deploy gone,
// sdk-readonly's pane stays open. Before, the check closed whatever pane the render it started in had open, read from
// that render's own `current` (ci-deploy), so it closed the pane opened since (sdk-readonly).
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from "@app/testing";
import { reply, type FixtureAnswer } from "@core";
import { resetChanges } from "@core/changes";
import overlayStrings from "@kit/overlays/strings.en.json";
import { keys, resetFixtureServer, sent } from "./fixtures";
import page from "./page";
import { routes } from "./routes";
import strings from "./strings.en.json";
import { inspPane, pickInsp } from "./testInsp";

afterEach(() => {
  cleanup();
  resetChanges();
  resetFixtureServer();
});

/** The list as the world is once the delete landed (ci-deploy gone after a delete was sent); while `hold.on`, each read
 *  waits until `release()`. */
const hold = {
  on: false,
  waiting: [] as (() => void)[],
  release() {
    this.on = false;
    for (const go of this.waiting.splice(0)) go();
  },
};
const list = reply(routes.list, async (): Promise<FixtureAnswer<never>> => {
  if (hold.on) await new Promise<void>((go) => hold.waiting.push(go));
  const first = keys[0]!.id;
  return { status: 200, body: { data: keys.filter((r) => !(sent.remove > 0 && r.id === first)), truncated: false } } as never;
});

const open = async (name: RegExp) =>
  waitFor(
    async () => {
      const row = screen.getByRole("row", { name });
      if (row.getAttribute("aria-selected") !== "true") await userEvent.click(row);
      expect(screen.getByRole("row", { name })).toHaveAttribute("aria-selected", "true");
    },
    { timeout: 10000, interval: 300 },
  );
const paneTitle = () => inspPane().querySelector("h2[data-hub-title]")?.textContent ?? "";

describe("keys: a proved delete closes only its own pane", () => {
  it("Check again in ci-deploy's pane, sdk-readonly opened while it reads: sdk-readonly's pane stays", async () => {
    await renderPage(page, { state: "deleteLands", rules: [list] });
    await open(/ci-deploy/);
    // The delete goes out and its outcome is unknown: the pane shows Check again.
    await pickInsp(strings["act.deleteKey"], "ci-deploy");
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: strings["del.go"] }));
    await within(dialog).findByRole("button", { name: strings["state.checkAgain"] }, { timeout: 8000 });
    await userEvent.click(within(dialog).getByRole("button", { name: overlayStrings.close }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    const check = await within(inspPane()).findByRole("button", { name: strings["action.checkAgain"] }, { timeout: 8000 });
    // Check again from ci-deploy's pane; its read waits.
    hold.on = true;
    await userEvent.click(check);
    await waitFor(() => expect(hold.waiting.length).toBeGreaterThan(0), { timeout: 8000 });
    // sdk-readonly opened while the read is out.
    await open(/sdk-readonly/);
    await waitFor(() => expect(paneTitle()).toMatch(/sdk-readonly/), { timeout: 8000 });
    // The read proves ci-deploy gone.
    act(() => hold.release());
    await waitFor(() => expect(screen.queryByRole("row", { name: /ci-deploy/ })).toBeNull(), { timeout: 10000 });
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.getByRole("row", { name: /sdk-readonly/ })).toHaveAttribute("aria-selected", "true");
    expect(paneTitle()).toMatch(/sdk-readonly/);
  }, 60000);

  // The read that proves the delete also drops ci-deploy from the list before its hold is settled: the render in
  // between finds no row for the open handle. ci-deploy's pane still closes (it was the key open), instead of staying
  // on "no longer in the list".
  it("Check again in ci-deploy's pane, the list drops it before the delete settles: its pane closes", async () => {
    await renderPage(page, { state: "deleteLands", rules: [list] });
    await open(/ci-deploy/);
    await pickInsp(strings["act.deleteKey"], "ci-deploy");
    const dialog = await screen.findByRole("alertdialog");
    await userEvent.click(within(dialog).getByRole("button", { name: strings["del.go"] }));
    await within(dialog).findByRole("button", { name: strings["state.checkAgain"] }, { timeout: 8000 });
    await userEvent.click(within(dialog).getByRole("button", { name: overlayStrings.close }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    const check = await within(inspPane()).findByRole("button", { name: strings["action.checkAgain"] }, { timeout: 8000 });
    hold.on = true;
    await userEvent.click(check);
    await waitFor(() => expect(hold.waiting.length).toBeGreaterThan(0), { timeout: 8000 });
    act(() => hold.release());
    await waitFor(() => expect(screen.queryByRole("row", { name: /ci-deploy/ })).toBeNull(), { timeout: 10000 });
    await waitFor(() => expect(screen.queryByText(strings["insp.notFound"])).toBeNull(), { timeout: 3000 });
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByText(strings["insp.notFound"])).toBeNull();
    expect(paneTitle).toThrow();
  }, 60000);
});
