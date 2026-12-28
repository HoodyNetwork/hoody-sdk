// New key's footer summary and Edit's unsaved-change bar, in the page: what is shown before the press matches
// what the press sends (the body caught at the send), with literal values, never values worked out by the page's own
// logic. A field that stops the press says so at the field, and a refusal clears as soon as a field changes.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderPage, screen, waitFor, within } from "@app/testing";
import userEvent from "@testing-library/user-event";
import { resetChanges } from "@core/changes";
import { createBodies, editBodies, keys, REALM_A, sent } from "./fixtures";
import type { Body } from "./logic";
import page from "./page";
import strings from "./strings.en.json";
import type { RawToken, Tree } from "./types";

const DAY = 86_400_000;
/** Every true leaf of a rights tree, as sorted dotted paths. */
const leaves = (tree: Tree | undefined, prefix = ""): string[] =>
  Object.entries(tree ?? {})
    .flatMap(([k, v]) => (v === true ? [`${prefix}${k}`] : v && typeof v === "object" ? leaves(v as Tree, `${prefix}${k}.`) : []))
    .sort();
const reason = (d: HTMLElement) => d.querySelector("[data-drawer-reason]")?.textContent ?? null;
const footer = (d: HTMLElement) => d.querySelector("footer")?.textContent ?? "";
const FAILED = "Didn't go through";

const openNew = async (o: { realm?: string; state?: string } = { realm: "all" }) => {
  await renderPage(page, o);
  await userEvent.click(await screen.findByRole("button", { name: strings["action.new"] }));
  return screen.findByRole("dialog", { name: strings["nk.title"] });
};
const make = async (d: HTMLElement): Promise<Body> => {
  await userEvent.click(within(d).getByRole("button", { name: strings["nk.go"] }));
  await waitFor(() => expect(createBodies.length).toBe(1), { timeout: 8000 });
  return createBodies[0] as Body;
};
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
/** A right's box, its group opened when it is folded (skipping Select triggers with aria-haspopup). */
const box = async (d: HTMLElement, label: string) => {
  let b = within(d).queryByRole("checkbox", { name: label });
  if (!b)
    for (const btn of within(d).queryAllByRole("button", { expanded: false }).filter((x) => !x.hasAttribute("aria-haspopup"))) {
      await userEvent.click(btn);
      b = within(d).queryByRole("checkbox", { name: label });
      if (b) break;
    }
  if (!b) throw new Error(`no checkbox ${label}`);
  return b;
};
const delegateSwitch = (d: HTMLElement) => within(d).getByRole("switch", { name: new RegExp(`^${strings["nk.delegate"]}`) });

const ci = keys[0] as RawToken;
const ciPerms = ci.permissions;

describe("keys: New key's and Edit's footer summary matches the body the press sends", () => {
  beforeEach(() => {
    resetChanges();
    createBodies.length = 0;
    editBodies.length = 0;
    sent.create = 0;
    sent.edit = 0;
  });
  afterEach(() => {
    ci.permissions = ciPerms;
  });

  it("a plain key: all realms, Full, never ends in footer meta; body sends the same", async () => {
    const d = await openNew();
    await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "sum-plain");
    expect(footer(d)).toContain("All realms · Full · Never");
    const body = await make(d);
    expect(body).toMatchObject({ alias: "sum-plain", allow_no_realm: true, permission_template: "full_access" });
    expect(body.expires_at).toBeUndefined();
    expect(body.ip_whitelist).toBeUndefined();
  }, 30000);

  it("a key made in a realm reads as limited to it (Only …), whatever the realm is named", async () => {
    const d = await openNew({});
    await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "sum-realm");
    expect(footer(d)).toContain("Only Personal");
    const body = await make(d);
    expect(body.realm_ids).toEqual([REALM_A]);
    expect(body.allow_no_realm).toBe(false);
  }, 30000);

  it("limits and Can make keys: 90 days counted from the press, the addresses sent, the make-keys right sent", async () => {
    const d = await openNew();
    await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "sum-limits");
    await userEvent.click(within(d).getByRole("radio", { name: strings["nk.ends90"] }));
    await userEvent.type(within(d).getByLabelText(strings["nk.ips"]), "203.0.113.7, 198.51.100.0/24");
    await userEvent.click(delegateSwitch(d));
    expect(footer(d)).toContain("All realms · Full · 90 days");
    const before = Date.now();
    const body = await make(d);
    const at = Date.parse(body.expires_at as string);
    expect(at).toBeGreaterThanOrEqual(before + 90 * DAY - 60_000);
    expect(at).toBeLessThanOrEqual(Date.now() + 90 * DAY);
    expect(body.ip_whitelist).toEqual(["203.0.113.7", "198.51.100.0/24"]);
    expect(leaves(body.permissions)).toContain("resources.create_tokens");
  }, 30000);

  it("chosen rights: the three rights ticked are the three the body gives, and the footer says 3 of 42 rights", async () => {
    const d = await openNew();
    await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "sum-rights");
    await userEvent.click(within(d).getByRole("radio", { name: new RegExp(strings["nk.choose"]) }));
    expect(footer(d)).toContain("Tick at least one right.");
    await userEvent.click(await box(d, "See computers"));
    await userEvent.click(await box(d, "Read logs"));
    await userEvent.click(await box(d, "SSH keys"));
    // 42: the server lists 44, two of them open nothing and are not offered (logic.ts NO_EFFECT)
    expect(footer(d)).toContain("3 of 42 rights");
    const body = await make(d);
    expect(leaves(body.permissions)).toEqual(["computers.actions.logs", "computers.read", "resources.ssh_keys"]);
    expect(body).toMatchObject({ vault_access: false, event_access: false });
  }, 30000);

  it("a mistyped address marks the field and nothing is made", async () => {
    const d = await openNew();
    await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "sum-ips");
    await userEvent.type(within(d).getByLabelText(strings["nk.ips"]), "203.0.113.7, 198.51.100.999");
    await userEvent.click(within(d).getByRole("button", { name: strings["nk.go"] }));
    expect(await within(d).findAllByText(strings["e.ips.bad"])).not.toHaveLength(0);
    expect(sent.create).toBe(0);
  }, 30000);

  it("the footer names the missing name until a press marks the field; then only the field says it", async () => {
    const d = await openNew();
    expect(reason(d)).toBe(strings["e.name.required"]);
    await userEvent.click(within(d).getByRole("button", { name: strings["nk.go"] }));
    expect(await within(d).findAllByText(strings["e.name.required"])).toHaveLength(1);
    expect(reason(d)).toBeNull();
    expect(sent.create).toBe(0);
    await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "x1");
    expect(reason(d)).toBeNull();
    expect(within(d).queryByText(strings["e.name.required"])).toBeNull();
  }, 30000);

  it("New key: after a refusal, changing a field takes the refusal away and the footer names what stops the key", async () => {
    const d = await openNew({ realm: "all", state: "createRefused" });
    const name = within(d).getByLabelText(strings["nk.name"]);
    await userEvent.type(name, "sum-refused");
    await userEvent.click(within(d).getByRole("button", { name: strings["nk.go"] }));
    await waitFor(() => expect(footer(d)).toContain(FAILED), { timeout: 8000 });
    await userEvent.clear(name);
    expect(footer(d)).not.toContain(FAILED);
    expect(reason(d)).toBe(strings["e.name.required"]);
  }, 30000);

  it("Edit: save bar stays hidden while clean; editing reveals unsaved count, Discard and Save, and Save sends only what changed", async () => {
    const d = await openEdit();
    expect(within(d).queryByRole("button", { name: strings["ed.go"] })).toBeNull();
    expect(within(d.querySelector("footer")!).getByRole("button", { name: strings["action.close"] })).toBeInTheDocument();
    const f = within(d).getByLabelText(strings["nk.name"]);
    await userEvent.clear(f);
    expect(within(d).getByText("1 unsaved change")).toBeInTheDocument();
    await userEvent.click(save(d));
    expect(await within(d).findByText(strings["e.name.required"])).toBeInTheDocument();
    expect(sent.edit).toBe(0);
    await userEvent.type(f, "ci-deploy-2");
    await userEvent.click(save(d));
    await waitFor(() => expect(sent.edit).toBe(1));
    expect(editBodies[0]).toEqual({ alias: "ci-deploy-2" });
  }, 30000);

  it("Edit: a right swapped for another reveals Save and sends the updated tree", async () => {
    const d = await openEdit();
    await userEvent.click(await box(d, "See computers"));
    await userEvent.click(await box(d, "Create computers"));
    expect(within(d).getByText("1 unsaved change")).toBeInTheDocument();
    await userEvent.click(save(d));
    await waitFor(() => expect(sent.edit).toBe(1));
    const b = editBodies[0] as Body;
    expect(leaves(b.permissions)).toContain("computers.create");
    expect(leaves(b.permissions)).not.toContain("computers.read");
  }, 40000);

  it("Edit: taking away Can make other keys sends the tree without create_tokens", async () => {
    ci.permissions = { ...(ciPerms as Tree), resources: { ...((ciPerms as Tree).resources as Tree), create_tokens: true } } as RawToken["permissions"];
    const d = await openEdit();
    expect(delegateSwitch(d)).toBeChecked();
    await userEvent.click(delegateSwitch(d));
    expect(within(d).getByText("1 unsaved change")).toBeInTheDocument();
    await userEvent.click(save(d));
    await waitFor(() => expect(sent.edit).toBe(1));
    expect(leaves((editBodies[0] as Body).permissions)).not.toContain("resources.create_tokens");
  }, 40000);

  it("Edit: giving Can make other keys marks the drawer dirty and sends create_tokens", async () => {
    const d = await openEdit();
    expect(delegateSwitch(d)).not.toBeChecked();
    await userEvent.click(delegateSwitch(d));
    expect(within(d).getByText("1 unsaved change")).toBeInTheDocument();
    await userEvent.click(save(d));
    await waitFor(() => expect(sent.edit).toBe(1));
    expect(leaves((editBodies[0] as Body).permissions)).toContain("resources.create_tokens");
  }, 40000);

  it("Edit: a mistyped address marks the field and sends nothing; an emptied list sends *", async () => {
    const d = await openEdit();
    const f = within(d).getByLabelText(strings["nk.ips"]);
    await userEvent.clear(f);
    await userEvent.type(f, "203.0.113.999");
    await userEvent.click(save(d));
    expect(await within(d).findByText(strings["e.ips.bad"])).toBeInTheDocument();
    expect(sent.edit).toBe(0);
    await userEvent.clear(f);
    await userEvent.click(save(d));
    await waitFor(() => expect(sent.edit).toBe(1));
    expect(editBodies[0]).toEqual({ ip_whitelist: ["*"] });
  }, 40000);

  it("Edit: after a refusal, putting the name back clears the refusal and hides the save bar", async () => {
    const d = await openEdit("editRefused");
    const f = within(d).getByLabelText(strings["nk.name"]);
    await userEvent.clear(f);
    await userEvent.type(f, "ci-x");
    await userEvent.click(save(d));
    await waitFor(() => expect(sent.edit).toBe(1));
    await waitFor(() => expect(footer(d)).toContain(FAILED), { timeout: 8000 });
    await waitFor(() => expect(within(d).getByLabelText(strings["nk.name"])).not.toBeDisabled(), { timeout: 8000 });
    const f2 = within(d).getByLabelText(strings["nk.name"]);
    await userEvent.clear(f2);
    await userEvent.type(f2, "ci-deploy");
    await waitFor(() => expect(within(d).queryByRole("button", { name: strings["ed.go"] })).toBeNull());
    expect(footer(d)).not.toContain(FAILED);
    expect(within(d.querySelector("footer")!).getByRole("button", { name: strings["action.close"] })).toBeInTheDocument();
  }, 40000);
});
