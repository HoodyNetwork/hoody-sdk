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
import { catalogue, editForm, keyMovedSince, normToken, rebaseEdit, treeOf, type Body } from "./logic";
import { keyFacts } from "./parts/KeySummary";
import page from "./page";
import strings from "./strings.en.json";
import type { RawToken, Tree } from "./types";

const ID = "0123456789abcdef01234567";
const NOW = Date.UTC(2026, 9, 24, 12);
const S = strings as Record<string, string>;
/** The page's words with their {{vars}} filled, as the kit's t does. */
const t = ((key: string, vars?: Record<string, unknown>) =>
  Object.entries(vars ?? {}).reduce((s, [a, b]) => s.split(`{{${a}}}`).join(String(b)), S[key] ?? key)) as unknown as Parameters<
  typeof keyFacts
>[0];
/** The summary's facts, label → value, read off the docked plate; null when there is no plate. */
const facts = (d: HTMLElement, title: string): Record<string, string> | null => {
  const plate = within(d).queryByRole("group", { name: title });
  if (!plate) return null;
  const out: Record<string, string> = {};
  for (const dt of plate.querySelectorAll("dt")) out[dt.textContent ?? ""] = dt.nextElementSibling?.textContent ?? "";
  return out;
};
const leaves = (tree: Tree | undefined, prefix = ""): string[] =>
  Object.entries(tree ?? {})
    .flatMap(([k, v]) => (v === true ? [`${prefix}${k}`] : v && typeof v === "object" ? leaves(v as Tree, `${prefix}${k}.`) : []))
    .sort();
const openEdit = async (state = "default") => {
  await renderPage(page, { state });
  await waitFor(async () => {
    const row = screen.getByRole("row", { name: /ci-deploy/ });
    if (row.getAttribute("aria-selected") !== "true") await userEvent.click(row);
    expect(screen.getByRole("row", { name: /ci-deploy/ })).toHaveAttribute("aria-selected", "true");
  }, { timeout: 10000, interval: 300 });
  await userEvent.click(await screen.findByRole("button", { name: strings["act.editKey"] }));
  return screen.findByRole("dialog", { name: /^Edit / });
};
const save = (d: HTMLElement) => within(d).getByRole("button", { name: strings["ed.go"] });
/** A right's box, its group opened when it is folded. */
const box = async (d: HTMLElement, label: string) => {
  let b = within(d).queryByRole("checkbox", { name: label });
  if (!b)
    for (const btn of within(d).queryAllByRole("button", { expanded: false })) {
      await userEvent.click(btn);
      b = within(d).queryByRole("checkbox", { name: label });
      if (b) break;
    }
  if (!b) throw new Error(`no checkbox ${label}`);
  return b;
};
const delegateBox = (d: HTMLElement) => within(d).getByRole("checkbox", { name: new RegExp(`^${strings["nk.delegate"]}`) });
const pasteInto = async (el: HTMLElement, text: string) => {
  await userEvent.click(el);
  await userEvent.paste(text);
};

const ci = keys[0] as RawToken;
const ciPerms = ci.permissions;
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
    catalogueFixture.reset();
  });

  it("a right the rights list no longer shows stays in what Save sends, and the summary does not say it is removed", async () => {
    catalogueFixture.dropAfterRefusal = ["computers.actions.logs"];
    catalogueFixture.dropNow = true;
    expect(leaves(ci.permissions as Tree)).toContain("computers.actions.logs");
    const d = await openEdit("catalogueMoves");
    await userEvent.click(await box(d, "Create computers"));
    const shown = facts(d, strings["ed.sumTitle"]);
    await userEvent.click(save(d));
    await waitFor(() => expect(sent.edit).toBe(1), { timeout: 8000 });
    const sentLeaves = leaves((editBodies[0] as Body).permissions);
    expect(sentLeaves).toContain("computers.actions.logs");
    expect(sentLeaves).toContain("computers.create");
    expect(shown?.[strings["ed.adds"]]).toBe("Create computers");
    expect(shown?.[strings["ed.removes"]]).toBeUndefined();
  }, 40000);

  it("making keys taken away after Edit opened: Save sends nothing, the form shows the key as it is now, and Save again sends that", async () => {
    ci.permissions = withMake();
    const d = await openEdit();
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

  it("a list read sent before the press does not answer the check: Save reads again on its own and sees the change", async () => {
    ci.permissions = withMake();
    const d = await openEdit();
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

  it("an id typed and not added, nothing else changed: Works in says to add or clear it", async () => {
    const d = await openEdit();
    await pasteInto(within(d).getByLabelText(strings["nk.add"]), ID);
    await waitFor(() => expect(facts(d, strings["ed.sumTitle"])?.[strings["col.works"]]).toBe(strings["e.realmDraft.pending"]));
  }, 40000);

  it("a realm ticked and an id typed, then the name changed: Works in still says to add or clear it", async () => {
    const d = await openEdit();
    const acme = within(d).getAllByText("Acme client").find((x) => x.closest("[role=option],label,[role=checkbox],[role=row]"));
    if (!acme) throw new Error("no Acme client in the picker");
    await userEvent.click(acme);
    await waitFor(() => expect(facts(d, strings["ed.sumTitle"])?.[strings["col.works"]]).toMatch(/Acme client/));
    await pasteInto(within(d).getByLabelText(strings["nk.add"]), ID);
    await waitFor(() => expect(facts(d, strings["ed.sumTitle"])?.[strings["col.works"]]).toBe(strings["e.realmDraft.pending"]));
    await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "-2");
    const withName = facts(d, strings["ed.sumTitle"]);
    expect(withName?.[strings["nk.name"]]).toBe("ci-deploy-2");
    expect(withName?.[strings["col.works"]]).toBe(strings["e.realmDraft.pending"]);
    await userEvent.click(save(d));
    expect(sent.edit).toBe(0);
  }, 40000);

  it("New key: a realm ticked and an id typed: Works in says to add or clear it, never the ticked realm alone", async () => {
    await renderPage(page);
    act(() => setRealm("global"));
    await screen.findByText("ci-deploy");
    await userEvent.click(screen.getAllByRole("button", { name: strings["action.new"] })[0] as HTMLElement);
    const d = await screen.findByRole("dialog", { name: strings["nk.title"] });
    await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "ci");
    await userEvent.click(within(d).getByRole("radio", { name: new RegExp(strings["nk.pick"]) }));
    const list = await within(d).findByRole("group", { name: strings["nk.pickList"] });
    await userEvent.click(within(list).getByRole("checkbox", { name: /Acme client/ }));
    await waitFor(() => expect(facts(d, strings["insp.verdict"])?.[strings["col.works"]]).toMatch(/Acme client/));
    await pasteInto(within(d).getByLabelText(strings["nk.add"]), ID);
    await waitFor(() => expect(facts(d, strings["insp.verdict"])?.[strings["col.works"]]).toBe(strings["e.realmDraft.pending"]));
  }, 40000);
});
