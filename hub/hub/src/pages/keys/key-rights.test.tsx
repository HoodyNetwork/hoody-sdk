// A key's Rights in its panel: grouped by area as collapsible disclosures with plain names
// (no raw API permission ids), a Read or Write mark per right, and Full on an area the key holds whole.
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderPage, screen, within } from "@app/testing";
import { templates } from "./fixtures";
import { access, catalogue, fullRights, heldGroups, leafOf, rightKind } from "./logic";
import { links } from "./links";
import page from "./page";
import strings from "./strings.en.json";

/** Finds the disclosure root for a rights area by its trigger button title. */
const findArea = async (label: string) => {
  const trigger = await screen.findByRole("button", { name: new RegExp(`^${label}\\b`) }, { timeout: 8000 });
  return trigger.closest("[data-expanded], [aria-expanded]")?.parentElement?.parentElement ?? trigger.parentElement!.parentElement!;
};

describe("keys: rights by area", () => {
  it("rightKind marks only the rights that show or download as Read", () => {
    for (const p of ["computers.read", "computers.actions.logs", "financial.wallet.read", "financial.billing.read", "resources.events", "resources.realms"])
      expect(rightKind(p)).toBe("read");
    // projects.read also answers pool invitations; download_invoices also generates an invoice.
    for (const p of ["projects.read", "financial.billing.download_invoices", "computers.create", "computers.update", "computers.actions.exec", "financial.wallet.transfer", "resources.vault"])
      expect(rightKind(p)).toBe("write");
  });

  it("Withdraw and End rentals open nothing: the server lists them, the page never offers, counts or names them", () => {
    const fullTree = templates.find((t) => t.name === "full_access")!.permissions;
    const cat = catalogue(templates);
    for (const p of ["financial.wallet.withdraw", "financial.server_rental.terminate_rentals"]) {
      // the template still has it, as the server sends it
      expect(leafOf(fullTree, p)).toBe(true);
      expect(cat.rights).not.toContain(p);
      for (const t of cat.templates) expect(t.rights).not.toContain(p);
      expect(strings).not.toHaveProperty([`right.${p}`]);
    }
    // an old Full key that holds both, and one made without them, are Full alike
    const without = structuredClone(fullTree) as { financial: Record<string, Record<string, boolean>> };
    delete without.financial.wallet!.withdraw;
    delete without.financial.server_rental!.terminate_rentals;
    for (const tree of [fullTree, without as never]) {
      expect(access(tree, cat)).toMatchObject({ full: true });
      expect(access(tree, cat)?.beyond).toBeUndefined();
    }
  });

  it("billing details: discoverable from the template's explicit false, marked Read, never granted by Full", () => {
    const D = "financial.billing.read_details";
    const cat = catalogue(templates);
    // in the catalogue (a key can be given it), with its own plain name
    expect(cat.rights).toContain(D);
    expect(strings[`right.${D}` as keyof typeof strings]).toMatch(/billing details/);
    expect(strings[`right.${D}` as keyof typeof strings]).toMatch(/name, address and tax ID/);
    expect(rightKind(D)).toBe("read");
    // Full never counts it: a key minted from Full does not hold it, and a key holding Full is still Full without it
    expect(fullRights(cat)).not.toContain(D);
    const fullTree = templates.find((t) => t.name === "full_access")!.permissions;
    expect(access(fullTree, cat)).toMatchObject({ full: true });
    expect(access(fullTree, cat)?.beyond).toBeUndefined();
    // a key given it on top of Full holds one right beyond Full
    const plus = structuredClone(fullTree) as { financial: { billing: Record<string, boolean> } };
    plus.financial.billing.read_details = true;
    expect(access(plus as never, cat)).toMatchObject({ full: true, beyond: 1 });
    // no named template grants it
    for (const t of cat.templates) expect(t.rights).not.toContain(D);
    // Choose rights, where it can be ticked, says it stays hidden otherwise
    expect(strings["nk.fullHidden"]).toMatch(/billing details stay hidden/);
  });

  it("heldGroups keeps catalogue order, leaves out areas held not at all, and counts each area's size", () => {
    const rights = ["a.x", "a.y", "b.x", "c.x", "c.y"];
    expect(heldGroups(rights, ["c.y", "a.x", "c.x"])).toEqual([
      { key: "a", paths: ["a.x"], of: 2 },
      { key: "c", paths: ["c.x", "c.y"], of: 2 },
    ]);
  });

  it("the panel lists each right on its own readable row with its Read/Write mark, and each area's share of the catalogue", async () => {
    await renderPage(page, { path: links.item("hdy_9e37.3779b1") });
    const area = await findArea(strings["group.computers"]);
    expect(within(area).getByText(/^\d+ of \d+$/)).toBeInTheDocument();
    const row = (name: string) => within(area).getByText(name).closest("li") as HTMLElement;
    expect(within(row(strings["right.computers.read"])).getByText(strings["insp.markRead"])).toBeInTheDocument();
    expect(within(row(strings["right.computers.read"])).queryByText("computers.read")).toBeNull();
    expect(within(row(strings["right.computers.update"])).getByText(strings["insp.markWrite"])).toBeInTheDocument();
    expect(within(row(strings["right.computers.actions.logs"])).getByText(strings["insp.markRead"])).toBeInTheDocument();
    expect(within(area).queryByText(strings["insp.markFull"])).toBeNull();
  }, 40000);

  it("a Full key with more lists only what it holds beyond Full", async () => {
    await renderPage(page, { state: "fullPlusSend" });
    await userEvent.click(await screen.findByRole("row", { name: /full-and-send/ }, { timeout: 8000 }));
    const area = await findArea(strings["group.mail"]);
    expect(within(area).getByText(strings["right.mail.send"])).toBeInTheDocument();
    expect(within(area).queryByText(strings["right.mail.read"])).toBeNull();
    expect(screen.queryByRole("button", { name: new RegExp(`^${strings["group.computers"]}\\b`) })).toBeNull();
  }, 40000);

  it("an area the key holds whole says Full instead of a count", async () => {
    await renderPage(page, { state: "rightsWhole" });
    await userEvent.click(await screen.findByRole("row", { name: /projects-admin/ }, { timeout: 8000 }));
    const area = await findArea(strings["group.projects"]);
    expect(within(area).getByText(strings["insp.markFull"])).toBeInTheDocument();
    expect(within(area).queryByText(/^\d+ of \d+$/)).toBeNull();
    const comp = await findArea(strings["group.computers"]);
    expect(within(comp).getByText(/^1 of \d+$/)).toBeInTheDocument();
  }, 40000);
});
