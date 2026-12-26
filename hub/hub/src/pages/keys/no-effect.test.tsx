// The API takes rights for account-wide things on a key limited to realms without a word, and then refuses every call
// that needs one. The picker says so beside the right, on such a key only.
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderPage, screen, waitFor, within } from "@app/testing";
import page from "./page";
import strings from "./strings.en.json";

const INVOICES = strings["right.financial.billing.download_invoices"];
const READ = strings["right.computers.read"];

/** A right's line in the picker, its area opened when it is folded. */
const line = async (d: HTMLElement, label: string): Promise<HTMLElement> => {
  const find = () => within(d).queryByRole("checkbox", { name: label });
  for (const b of within(d).queryAllByRole("button", { expanded: false }).filter((x) => !x.hasAttribute("aria-haspopup"))) {
    if (find()) break;
    await userEvent.click(b);
  }
  const item = within(d).getByRole("checkbox", { name: label }).closest("label")?.parentElement;
  if (!item) throw new Error(`no line for ${label}`);
  return item;
};

describe("keys: rights that do nothing on a key limited to realms", () => {
  it("Edit of a key limited to a realm says it beside the right, and beside no other", async () => {
    await renderPage(page, {});
    await waitFor(async () => {
      const row = screen.getByRole("row", { name: /ci-deploy/ });
      if (row.getAttribute("aria-selected") !== "true") await userEvent.click(row);
      expect(screen.getByRole("row", { name: /ci-deploy/ })).toHaveAttribute("aria-selected", "true");
    }, { timeout: 10000, interval: 300 });
    await userEvent.click(await screen.findByRole("button", { name: strings["act.editKey"] }));
    const d = await screen.findByRole("dialog", { name: /^Edit / });
    expect(await line(d, INVOICES)).toHaveTextContent(strings["nk.noEffect"]);
    expect(await line(d, READ)).not.toHaveTextContent(strings["nk.noEffect"]);
  }, 40000);

  it("a new key for all realms says nothing of it", async () => {
    await renderPage(page, { realm: "all" });
    await userEvent.click(await screen.findByRole("button", { name: strings["action.new"] }));
    const d = await screen.findByRole("dialog", { name: strings["nk.title"] });
    await userEvent.click(within(d).getByRole("radio", { name: new RegExp(strings["nk.choose"]) }));
    await line(d, INVOICES);
    expect(within(d).queryByText(strings["nk.noEffect"])).toBeNull();
  }, 40000);
});
