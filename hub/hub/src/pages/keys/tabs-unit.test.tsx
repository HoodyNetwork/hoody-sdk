// The Keys page's tab count (narrow window) says what it counts. The Shared access tab
// reads "Shared access 1 share" / "2 shares", and those words are part of the
// tab's name; the API keys and SSH keys tabs have no count. The tab names keep the label first, so lookups by label still match.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderPage, screen, waitFor } from "@app/testing";
import { setRealm } from "@core/ctx";
import { resetChanges } from "@core/changes";
import { resetAttempts } from "@core/attempts";
import { REALM_A, managedShare, sharedServer } from "./fixtures";
import { resetLedgers } from "./share-logic";
import page from "./page";
import strings from "./strings.en.json";
import { narrowWindow } from "./testNarrow";

let wide = () => {};
beforeEach(() => {
  resetAttempts();
  resetChanges();
  resetLedgers();
  wide = narrowWindow();
});
afterEach(() => wide());

const tab = (label: string) => screen.getByRole("tab", { name: new RegExp(`^${label}`) });
const openShared = async (shares: number) => {
  sharedServer.reset(Array.from({ length: shares }, (_, i) => managedShare(i + 4, 70)));
  await renderPage(page, { state: "sharedServer", path: "/keys/shared" });
  act(() => setRealm(REALM_A));
};

describe("Keys tabs: a count names its unit", () => {
  it.each([
    [1, "1 share"],
    [2, "2 shares"],
  ])("%i share(s): the Shared access tab reads the count with its unit, in its text and its name", async (n, words) => {
    await openShared(n);
    await waitFor(() => expect(tab(strings["tab.shared"]).textContent).toBe(`${strings["tab.shared"]}${words}`), { timeout: 10000 });
    expect(tab(strings["tab.shared"])).toHaveAccessibleName(new RegExp(`^${strings["tab.shared"]}\\s*${words}$`));
  });

  it("the API keys and SSH keys tabs have no count", async () => {
    await renderPage(page, { path: "/keys" });
    act(() => setRealm(REALM_A));
    await screen.findByRole("row", { name: /ci-deploy/ }, { timeout: 10000 });
    expect(tab(strings["tab.keys"]).textContent).toBe(strings["tab.keys"]);
    expect(tab(strings["tab.ssh"]).textContent).toBe(strings["tab.ssh"]);
  });
});
