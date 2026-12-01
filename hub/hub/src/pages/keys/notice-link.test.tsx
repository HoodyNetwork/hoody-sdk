// links.find: the address a notice about a token gives. The notice names its token by its name only, so the address
// is the list searched for that name: the person finds the key there and revokes it from its own menu.
import { describe, expect, it } from "vitest";
import { renderPage, screen, waitFor, within } from "@app/testing";
import { fixtureWorld } from "@core";
import { links } from "./links";
import page from "./page";

describe("keys: the link a notice gives for a token", () => {
  it("lists the key of that name and no other, with the name in the search box", async () => {
    const name = fixtureWorld.keys[0]?.alias as string;
    const others = fixtureWorld.keys.slice(1).map((k) => k.alias);
    expect(others.length).toBeGreaterThan(0);
    await renderPage(page, { path: links.find(name) });
    const table = await screen.findByRole("table", {}, { timeout: 10000 });
    const names = () => within(table).getAllByRole("row").slice(1).map((r) => r.textContent ?? "");
    await waitFor(() => expect(names().length).toBeGreaterThan(0), { timeout: 10000 });
    // One row, the key of that name; the two other keys of the account are not listed.
    await waitFor(() => expect(names()).toHaveLength(1), { timeout: 10000 });
    expect(names()[0]).toContain(name);
    for (const other of others) expect(names()[0]).not.toContain(other);
    expect(screen.getAllByRole("searchbox")[0]).toHaveValue(name);
    // The list only: no key is opened, and nothing asks to revoke before the person chooses to.
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
