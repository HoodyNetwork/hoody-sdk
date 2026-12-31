// Edit a key against the key as it is stored. A right the key holds that the rights list cannot show (an admin right,
// a right the list no longer has) stays in the rights Save sends, and the summary counts adds and removes from the key
// as stored. A key changed elsewhere after Edit opened (making keys taken away, say) is read again before Save: nothing
// is sent, and the form shows the key as it is now with the person's changes on top. A realm id typed and not added
// says so on the summary's Works in row, in Edit and in New key alike.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderPage, screen, waitFor, within } from "@app/testing";
import userEvent from "@testing-library/user-event";
import { setRealm } from "@core/ctx";
import { resetChanges } from "@core/changes";
import { useKeyReader } from "./data";
import { catalogueFixture, createBodies, editBodies, keys, listHold, sent, slowGate, templates } from "./fixtures";
import { catalogue, editDraft, editForm, heldLeaves, keptLeaves, keyMovedSince, normToken, rebaseEdit, rebaseIps, treeOf, type Body } from "./logic";
import { keyFacts } from "./parts/KeySummary";
import page from "./page";
import strings from "./strings.en.json";
import { findRight, openLimits, realmIdField } from "./testForm";
import { openKey } from "./testInsp";
import type { RawToken, Tree } from "./types";

const ID = "0123456789abcdef01234567";
const NOW = Date.UTC(2026, 9, 24, 12);
const S = strings as Record<string, string>;
/** The page's words with their {{vars}} filled, as the kit's t does. */
const t = ((key: string, vars?: Record<string, unknown>) =>
  Object.entries(vars ?? {}).reduce((s, [a, b]) => s.split(`{{${a}}}`).join(String(b)), S[key] ?? key)) as unknown as Parameters<
  typeof keyFacts
>[0];
const footer = (d: HTMLElement) => d.querySelector("footer")?.textContent ?? "";
const leaves = (tree: Tree | undefined, prefix = ""): string[] =>
  Object.entries(tree ?? {})
    .flatMap(([k, v]) => (v === true ? [`${prefix}${k}`] : v && typeof v === "object" ? leaves(v as Tree, `${prefix}${k}.`) : []))
    .sort();
const openEdit = async (state = "default") => {
  await renderPage(page, { state });
  await openKey(/ci-deploy/);
  await userEvent.click(await screen.findByRole("button", { name: strings["act.editKey"] }));
  return screen.findByRole("dialog", { name: /^Edit / });
};
const save = (d: HTMLElement) => within(d).getByRole("button", { name: strings["ed.go"] });
/** Edit folds the key's realms; the fold's line says which are set. */
const openRealms = async (d: HTMLElement) => {
  const fold = within(d).getByRole("button", { name: new RegExp(`^${strings["nk.works"]}`) });
  if (fold.getAttribute("aria-expanded") !== "true") await userEvent.click(fold);
};
const box = findRight;
const delegateBox = (d: HTMLElement) => within(d).getByRole("switch", { name: new RegExp(`^${strings["nk.delegate"]}`) });
const pasteInto = async (el: HTMLElement, text: string) => {
  await userEvent.click(el);
  await userEvent.paste(text);
};

const ci = keys[0] as RawToken;
const ciPerms = ci.permissions;
const ciIps = ci.ip_whitelist;
const withMake = () =>
  ({ ...(ciPerms as Tree), resources: { ...((ciPerms as Tree).resources as Tree), create_tokens: true } }) as RawToken["permissions"];

describe("edit: counted from the key as stored", () => {
  const cat = catalogue(templates);
  const k = normToken(ci, cat, NOW);

  it("Removes names a right the key holds that the rights list cannot show, when the body leaves it out", () => {
    const before = editForm(k, cat);
    // The body gives the boxes' rights only; the key also holds an admin right the list never shows.
    const body: Body = {
      permissions: treeOf(before.rights),
      event_access: before.rights.includes("resources.events"),
      vault_access: before.rights.includes("resources.vault"),
    };
    const held = [...before.rights, "admin.tokens.read"];
    const out = keyFacts(t, body, { cat, realms: [], ends: before.ends, before, held, only: ["access"] });
    expect(out.find((f) => f.id === "removes")?.value).toBe("admin.tokens.read");
    expect(out.find((f) => f.id === "adds")).toBeUndefined();
  });

  it("an old key with Withdraw and End rentals keeps both through an edit, and the summary names neither", () => {
    const both = ["financial.server_rental.terminate_rentals", "financial.wallet.withdraw"];
    const old = normToken({ ...ci, permissions: treeOf([...editForm(k, cat).rights, ...both]) }, cat, NOW);
    const before = editForm(old, cat);
    const keep = keptLeaves(old, cat);
    expect([...keep].sort()).toEqual(both);
    expect(before.rights).toContain("computers.read");
    const { body, errors } = editDraft(before, { ...before, access: "choose", rights: before.rights.filter((r) => r !== "computers.read") }, cat, NOW, keep);
    expect(errors).toEqual({});
    expect(leaves(body.permissions)).toEqual(expect.arrayContaining(both));
    const out = keyFacts(t, body, { cat, realms: [], ends: before.ends, before, held: heldLeaves(old), only: ["access"] });
    expect(out.find((f) => f.id === "removes")?.value).toBe(strings["right.computers.read"]);
    expect(out.find((f) => f.id === "adds")).toBeUndefined();
  });

  it("a switch to Full sends both with the rest of Full's rights, and the summary does not name them", () => {
    const before = editForm(k, cat);
    expect(before.access).toBe("choose");
    const { body } = editDraft(before, { ...before, access: "full" }, cat, NOW, keptLeaves(k, cat));
    // Full goes out as the server lists it: a key that sends a whole tree for a new key has to hold each of its rights.
    expect(leaves(body.permissions)).toEqual(expect.arrayContaining(["financial.server_rental.terminate_rentals", "financial.wallet.withdraw"]));
    const adds = keyFacts(t, body, { cat, realms: [], ends: before.ends, before, held: heldLeaves(k), only: ["access"] }).find((f) => f.id === "adds")?.value ?? "";
    expect(adds).toContain(strings["right.financial.wallet.transfer"]);
    // Every name is a plain one: none falls back to its path.
    expect(adds).not.toMatch(/financial\.|terminate|withdraw/i);
  });

  it("a key changed elsewhere: only the groups the body replaces are compared, and the form is rebased on it", () => {
    const made = normToken({ ...ci, permissions: withMake() }, cat, NOW);
    expect(keyMovedSince(made, k, { permissions: {} })).toBe(true);
    // The body leaves the rights out: a change to them elsewhere is kept by the update, so nothing to compare.
    expect(keyMovedSince(made, k, { alias: "x" })).toBe(false);
    const was = editForm(made, cat);
    const mine = { ...was, rights: [...was.rights, "computers.create"] };
    const again = rebaseEdit(was, mine, editForm(k, cat));
    expect(again.delegate).toBe(false);
    expect(again.rights).toContain("computers.create");
  });

  it("allowed addresses changed on both sides: one taken away elsewhere stays away, the person's own change is kept", () => {
    expect(rebaseIps("203.0.113.7, 198.51.100.1", "203.0.113.7, 198.51.100.1, 192.0.2.5", "203.0.113.7")).toEqual({
      ips: "203.0.113.7, 192.0.2.5",
      kept: true,
    });
    // A single address is the same with its /32 and without.
    expect(rebaseIps("203.0.113.7/32, 198.51.100.1/32", "203.0.113.7", "203.0.113.7/32, 198.51.100.1/32, 192.0.2.5/32")).toEqual({
      ips: "203.0.113.7/32, 192.0.2.5/32",
      kept: true,
    });
    // Changed on one side only: that side's list.
    expect(rebaseIps("203.0.113.7", "192.0.2.5", "203.0.113.7")).toEqual({ ips: "192.0.2.5", kept: true });
    expect(rebaseIps("203.0.113.7", "203.0.113.7", "")).toEqual({ ips: "", kept: true });
  });

  it("anywhere on one side, or nothing left: the key's own list stands, and the answer says the change was not kept", () => {
    expect(rebaseIps("203.0.113.7, 198.51.100.1", "", "203.0.113.7")).toEqual({ ips: "203.0.113.7", kept: false });
    expect(rebaseIps("203.0.113.7", "203.0.113.7, 192.0.2.5", "")).toEqual({ ips: "", kept: false });
    expect(rebaseIps("", "192.0.2.5", "203.0.113.7")).toEqual({ ips: "203.0.113.7", kept: false });
    // Each side took the other's last address away: never an empty list, which would let every address in.
    expect(rebaseIps("203.0.113.7, 198.51.100.1", "203.0.113.7", "198.51.100.1")).toEqual({ ips: "198.51.100.1", kept: false });
  });

  it("both sides replaced the same address with another one: never both new ones, the key's own list stands", () => {
    expect(rebaseIps("10.0.0.0/8", "10.1.0.0/16", "10.2.0.0/16")).toEqual({ ips: "10.2.0.0/16", kept: false });
    expect(rebaseIps("203.0.113.7, 10.0.0.0/8", "203.0.113.7, 10.1.0.0/16", "203.0.113.7, 10.2.0.0/16")).toEqual({
      ips: "203.0.113.7, 10.2.0.0/16",
      kept: false,
    });
    // Different addresses replaced on each side: both changes fit together.
    expect(rebaseIps("203.0.113.7, 198.51.100.1", "192.0.2.5, 198.51.100.1", "203.0.113.7, 192.0.2.9")).toEqual({
      ips: "192.0.2.9, 192.0.2.5",
      kept: true,
    });
  });

  it("both sides only added an address: the key gets both", () => {
    expect(rebaseIps("203.0.113.7", "203.0.113.7, 192.0.2.5", "203.0.113.7, 192.0.2.9")).toEqual({
      ips: "203.0.113.7, 192.0.2.9, 192.0.2.5",
      kept: true,
    });
  });
});

describe("keys: Edit against the key as it is stored", () => {
  beforeEach(() => {
    resetChanges();
    createBodies.length = 0;
    editBodies.length = 0;
    sent.create = 0;
    sent.edit = 0;
    catalogueFixture.reset();
  });
  afterEach(() => {
    listHold.on = false;
    slowGate.reset();
    ci.permissions = ciPerms;
    ci.ip_whitelist = ciIps;
    catalogueFixture.reset();
  });

  it("a right the rights list no longer shows stays in what Save sends", async () => {
    catalogueFixture.dropAfterRefusal = ["computers.actions.logs"];
    catalogueFixture.dropNow = true;
    expect(leaves(ci.permissions as Tree)).toContain("computers.actions.logs");
    const d = await openEdit("catalogueMoves");
    await userEvent.click(await box(d, "Create computers"));
    await userEvent.click(save(d));
    await waitFor(() => expect(sent.edit).toBe(1), { timeout: 8000 });
    const sentLeaves = leaves((editBodies[0] as Body).permissions);
    expect(sentLeaves).toContain("computers.actions.logs");
    expect(sentLeaves).toContain("computers.create");
  }, 40000);

  it("making keys taken away after Edit opened: Save sends nothing, the form shows the key as it is now, and Save again sends that", async () => {
    ci.permissions = withMake();
    const d = await openEdit();
    await openLimits(d);
    expect(delegateBox(d)).toBeChecked();
    // Another session takes making keys away, and it lands.
    ci.permissions = ciPerms;
    await userEvent.click(await box(d, "Create computers"));
    await userEvent.click(save(d));
    await waitFor(() => expect(sent.edit > 0 || !!within(d).queryByText(strings["out.refused.EDIT_CHANGED"])).toBe(true), { timeout: 8000 });
    expect(sent.edit).toBe(0);
    expect(within(d).getByText(strings["out.refused.EDIT_CHANGED"])).toBeInTheDocument();
    // The key as it is now, the person's own change on top.
    expect(delegateBox(d)).not.toBeChecked();
    expect(await box(d, "Create computers")).toBeChecked();
    await userEvent.click(save(d));
    await waitFor(() => expect(sent.edit).toBe(1), { timeout: 8000 });
    const sentLeaves = leaves((editBodies[0] as Body).permissions);
    expect(sentLeaves).not.toContain("resources.create_tokens");
    expect(sentLeaves).toContain("computers.create");
  }, 40000);

  it("an address taken away after Edit opened never comes back with the person's own address", async () => {
    ci.ip_whitelist = ["203.0.113.7/32", "198.51.100.1/32"];
    const d = await openEdit();
    const field = within(d).getByLabelText(strings["nk.ips"]);
    // Another session takes one address away, and it lands.
    ci.ip_whitelist = ["203.0.113.7/32"];
    await userEvent.click(field);
    await userEvent.keyboard("{End}, 192.0.2.5");
    await userEvent.click(save(d));
    expect(await within(d).findByText(strings["out.refused.EDIT_CHANGED"], {}, { timeout: 8000 })).toBeInTheDocument();
    expect(sent.edit).toBe(0);
    expect(within(d).getByLabelText(strings["nk.ips"])).toHaveValue("203.0.113.7/32, 192.0.2.5");
    await userEvent.click(save(d));
    await waitFor(() => expect(sent.edit).toBe(1), { timeout: 8000 });
    expect((editBodies[0] as Body).ip_whitelist).toEqual(["203.0.113.7/32", "192.0.2.5"]);
  }, 40000);

  it("opened to every address meanwhile: the form shows that, and says the address change was not kept", async () => {
    const d = await openEdit();
    ci.ip_whitelist = [];
    await userEvent.click(within(d).getByLabelText(strings["nk.ips"]));
    await userEvent.keyboard("{End}, 192.0.2.5");
    await userEvent.click(save(d));
    expect(await within(d).findByText(strings["out.refused.EDIT_CHANGED_IPS"], {}, { timeout: 8000 })).toBeInTheDocument();
    expect(within(d).getByLabelText(strings["nk.ips"])).toHaveValue("");
    expect(sent.edit).toBe(0);
  }, 40000);

  it("a list read sent before the press does not answer the check: Save reads again on its own and sees the change", async () => {
    ci.permissions = withMake();
    const d = await openEdit();
    await openLimits(d);
    expect(delegateBox(d)).toBeChecked();
    await userEvent.click(await box(d, "Create computers"));
    // A list read goes out while the key still makes keys, and is held on its way back.
    listHold.on = true;
    slowGate.hold();
    const early = useKeyReader()();
    await waitFor(() => expect(slowGate.arrived).toBe(1));
    // Then another session takes making keys away, and it lands; then Save.
    ci.permissions = ciPerms;
    await userEvent.click(save(d));
    // Save's own read arrives too (a check that joined the early read would send none); then both answer.
    await waitFor(() => expect(slowGate.arrived).toBe(2), { timeout: 3000 }).catch(() => undefined);
    slowGate.release();
    await early;
    await waitFor(() => expect(sent.edit > 0 || !!within(d).queryByText(strings["out.refused.EDIT_CHANGED"])).toBe(true), { timeout: 8000 });
    expect(sent.edit).toBe(0);
    expect(slowGate.arrived).toBe(2);
    expect(within(d).getByText(strings["out.refused.EDIT_CHANGED"])).toBeInTheDocument();
  }, 40000);

  it("an id typed and not added, nothing else changed: Save reveals and refuses with the pending-realm error", async () => {
    const d = await openEdit();
    await openRealms(d);
    await userEvent.click(within(d).getByRole("button", { name: strings["nk.add"] }));
    await pasteInto(realmIdField(d), ID);
    await userEvent.click(save(d));
    expect(await within(d).findByText(strings["e.realmDraft.pending"])).toBeInTheDocument();
    expect(sent.edit).toBe(0);
  }, 40000);

  it("a realm ticked and an id typed, then the name changed: Save still stops with the pending-realm error", async () => {
    const d = await openEdit();
    await openRealms(d);
    const acme =within(d).getAllByText("Acme client").find((x) => x.closest("[role=option],label,[role=checkbox],[role=row]"));
    if (!acme) throw new Error("no Acme client in the picker");
    await userEvent.click(acme);
    await userEvent.click(within(d).getByRole("button", { name: strings["nk.add"] }));
    await pasteInto(realmIdField(d), ID);
    await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "-2");
    await userEvent.click(save(d));
    expect(await within(d).findByText(strings["e.realmDraft.pending"])).toBeInTheDocument();
    expect(sent.edit).toBe(0);
  }, 40000);

  it("New key: a realm ticked and an id typed: the foot says to add or clear it and Create sends nothing", async () => {
    await renderPage(page);
    act(() => setRealm("global"));
    await screen.findByText("ci-deploy");
    await userEvent.click(screen.getAllByRole("button", { name: strings["action.new"] })[0] as HTMLElement);
    const d = await screen.findByRole("dialog", { name: strings["nk.title"] });
    await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "ci");
    await userEvent.click(within(d).getByRole("radio", { name: new RegExp(strings["nk.pick"]) }));
    const list = await within(d).findByRole("group", { name: strings["nk.pickList"] });
    await userEvent.click(within(list).getByRole("checkbox", { name: /Acme client/ }));
    // The choice is said where it is made; the foot does not repeat it.
    await waitFor(() => expect(within(list).getByRole("checkbox", { name: /Acme client/ })).toBeChecked());
    await userEvent.click(within(d).getByRole("button", { name: strings["nk.add"] }));
    await pasteInto(realmIdField(d), ID);
    await waitFor(() => expect(footer(d)).toContain(strings["e.realmDraft.pending"]));
    await userEvent.click(within(d).getByRole("button", { name: strings["nk.go"] }));
    expect(sent.create).toBe(0);
  }, 40000);
});
