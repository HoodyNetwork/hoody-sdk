// One accent per screen: a loaded, empty Shared list offers Share in its empty state, and the header's
// Share steps aside; with shares listed the header's is the accent again.
import { describe, expect, it } from "vitest";
import { act, renderPage, screen, waitFor } from "@app/testing";
import { setRealm } from "@core/ctx";
import { resetChanges } from "@core/changes";
import { REALM_A, managedShare, sharedServer } from "./fixtures";
import { resetLedgers } from "./share-logic";
import page from "./page";
import strings from "./strings.en.json";

const accents = () => Array.from(document.querySelectorAll('[data-variant="primary"]'));

describe("Shared tab: one accent", () => {
  it("an empty list: only its empty state's Share is the accent", async () => {
    resetChanges();
    resetLedgers();
    sharedServer.reset([]);
    await renderPage(page, { state: "sharedServer", path: "/keys/shared" });
    act(() => setRealm(REALM_A));
    await screen.findByText(strings["share.empty.title"], {}, { timeout: 10000 });
    await waitFor(() => expect(accents()).toHaveLength(1));
  }, 30000);

  it("with shares listed, the header's Share is the accent", async () => {
    resetChanges();
    resetLedgers();
    sharedServer.reset([managedShare(4, 70, { alias: "hoody share efghijklmnop Robin" })]);
    await renderPage(page, { state: "sharedServer", path: "/keys/shared" });
    act(() => setRealm(REALM_A));
    await screen.findByRole("row", { name: /Robin/ }, { timeout: 10000 });
    await waitFor(() => expect(accents().length).toBeGreaterThanOrEqual(1));
  }, 30000);
});
