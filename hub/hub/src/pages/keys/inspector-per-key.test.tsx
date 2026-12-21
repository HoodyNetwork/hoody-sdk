// The key pane is one per open key, as its footer is: another key's pane is a new pane (its title, its banner), so a
// Check again pressed for an earlier key (its focus handoff, its answer) ends with that key's pane and never lands on
// the next key's.
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, renderPage, screen, waitFor } from "@app/testing";
import userEvent from "@testing-library/user-event";
import { resetChanges } from "@core/changes";
import page from "./page";
import { inspPane } from "./testInsp";

afterEach(() => {
  cleanup();
  resetChanges();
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

describe("the key pane per open key", () => {
  it("another key's pane is a new pane: the earlier key's title is gone, not renamed", async () => {
    await renderPage(page, {});
    await open(/ci-deploy/);
    const first = await waitFor(() => {
      const h = inspPane().querySelector("h2[data-hub-title]");
      expect(h?.textContent).toMatch(/ci-deploy/);
      return h!;
    }, { timeout: 8000 });
    await open(/sdk-readonly/);
    const second = await waitFor(() => {
      const h = inspPane().querySelector("h2[data-hub-title]");
      expect(h?.textContent).toMatch(/sdk-readonly/);
      return h!;
    }, { timeout: 8000 });
    expect(second).not.toBe(first);
    expect(first.isConnected).toBe(false);
  }, 60000);
});
