// Vitest: an All realms key is read-only in one realm. An Edit or Delete opened for it under All realms
// closes when the shell switches to one realm, and nothing it held can be sent from there.
import { describe, expect, it } from "vitest";
import userEvent from "@testing-library/user-event";
import { act, renderPage, screen, waitFor, within } from "@app/testing";
import { setRealm } from "@core/ctx";
import { REALM_A, sent } from "./fixtures";
import page from "./page";
import strings from "./strings.en.json";
import { openKey, pickInsp } from "./testInsp";

const openRow = openKey;

describe("keys: overlays after a realm switch", () => {
  it("Edit of an All realms key closes when one realm is chosen", async () => {
    await renderPage(page, { realm: "all" });
    await openRow(/sdk-readonly/);
    await userEvent.click(await screen.findByRole("button", { name: strings["act.editKey"] }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    act(() => setRealm(REALM_A));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), { timeout: 10000 });
  }, 30000);

  it("a Delete not yet pressed closes too, and nothing is sent", async () => {
    const before = sent.remove;
    await renderPage(page, { realm: "all" });
    await openRow(/sdk-readonly/);
    await pickInsp(strings["act.deleteKey"]);
    const confirm = await screen.findByRole("alertdialog");
    expect(within(confirm).getAllByRole("button").length).toBeGreaterThan(0);
    act(() => setRealm(REALM_A));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull(), { timeout: 10000 });
    expect(sent.remove).toBe(before);
  }, 30000);
});
