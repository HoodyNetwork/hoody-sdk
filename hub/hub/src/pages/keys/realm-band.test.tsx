// Keys usability: the realm band names its realm once, a list that never loaded shows no key count,
// the Copy drawer's whole explanation is readable on a phone, and the Full access help no longer points "above".
import { describe, expect, it } from "vitest";
import userEvent from "@testing-library/user-event";
import { renderPage, screen, waitFor, within } from "@app/testing";
import { links } from "./links";
import page from "./page";
import strings from "./strings.en.json";
import { pickInsp } from "./testInsp";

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

describe("keys: smaller fixes", () => {
  it("the realm band says which realm once, in one sentence", async () => {
    await renderPage(page);
    const line = await screen.findByText("Keys that work in Personal.");
    expect(line.closest("[class]")?.textContent?.match(/Personal/g)).toHaveLength(1);
  }, 30000);

  it("a key list that failed to load shows no count (0 keys would be a claim)", async () => {
    await renderPage(page, { state: "error" });
    await screen.findByRole("alert");
    expect(screen.queryByText(/^\d+ keys?$/)).toBeNull();
  }, 30000);

  // The title line never says the body's sentence again ("A new secret with the
  // same settings."). The body keeps the whole explanation (readable on a phone), said once; the title
  // line under the name is gone, and so is the "Reading the key again…" line under the form (the button shows busy).
  it("the Copy drawer explains the copy once, in the body", async () => {
    await renderPage(page);
    await openRow(/ci-deploy/);
    await pickInsp(strings["act.copy"]);
    const d = await screen.findByRole("dialog");
    expect(within(d).getAllByText("Same rights, realms and addresses, with a new secret. The original keeps working.")).toHaveLength(1);
    expect(within(d).queryByText("A new secret with the same settings.")).toBeNull();
    expect(within(d).getAllByText(/new secret/i)).toHaveLength(1);
    expect(Object.keys(strings).filter((k) => k === "cp.sub" || k === "cp.checking")).toEqual([]);
  }, 30000);

  // With no list of rights there is no Choose card, and Full is the only place left to say it.
  it.each([["noCatalogue", 1], ["many", 1]] as const)("New key for all realms says that saved billing details stay hidden (%s)", async (state, times) => {
    await renderPage(page, { state, realm: "all", path: links.create });
    const d = await screen.findByRole("dialog", {}, { timeout: 10000 });
    const full = await within(d).findByRole("radio", { name: new RegExp(`^${strings["access.full"]}`) }, { timeout: 10000 });
    await waitFor(() => expect(within(d).queryAllByText((_, el) => el?.children.length === 0 && (el.textContent ?? "").includes(strings["nk.fullHidden"]))).toHaveLength(times), { timeout: 10000 });
    if (state === "noCatalogue") {
      expect(within(d).queryByRole("radio", { name: new RegExp(`^${strings["nk.choose"]}`) })).toBeNull();
      expect(full.closest("label")).toHaveTextContent(`${strings["nk.fullBilling"]} ${strings["nk.fullHidden"]}`);
    }
  }, 30000);

  // The page shows the realm Personal, so the key works in it alone: the API refuses such a key the wallet's balance,
  // transactions, invoices and billing details, whatever is ticked. It can still spend.
  it.each(["noCatalogue", "many"])("New key for one realm says that it can spend, but not see the wallet (%s)", async (state) => {
    await renderPage(page, { state, path: links.create });
    const d = await screen.findByRole("dialog", {}, { timeout: 10000 });
    const full = await within(d).findByRole("radio", { name: new RegExp(`^${strings["access.full"]}`) }, { timeout: 10000 });
    await waitFor(() => expect(full.closest("label")).toHaveTextContent(strings["nk.fullRealm"]), { timeout: 10000 });
    expect(d).not.toHaveTextContent(strings["nk.fullBilling"]);
    // Billing details are not offered to be ticked for it either.
    expect(d).not.toHaveTextContent(strings["nk.fullHidden"]);
  }, 30000);

  it("the Full access help names the realms the key works in, not a place on the form", () => {
    for (const k of ["nk.fullH", "nk.fullBilling", "nk.fullRealm"] as const) {
      expect(strings[k]).not.toMatch(/above|below/);
      expect(strings[k]).toMatch(/realms this key works in/);
    }
    // No key can add funds (that needs the person's own sign-in), so no help promises payments.
    for (const k of ["nk.fullBilling", "nk.fullRealm"] as const) {
      expect(strings[k]).toMatch(/add funds/);
      expect(strings[k]).not.toMatch(/payments included/);
    }
  });
});
