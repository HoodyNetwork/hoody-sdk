// New key's choices and Edit's unsaved-change bar, in the page: what is shown before the press matches
// what the press sends (the body caught at the send), with literal values, never values worked out by the page's own
// logic. A field that stops the press says so at the field, and a refusal clears as soon as a field changes.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isOff, renderPage, screen, waitFor, within } from "@app/testing";
import userEvent from "@testing-library/user-event";
import { resetChanges } from "@core/changes";
import { createBodies, editBodies, keys, REALM_A, sent } from "./fixtures";
import type { Body } from "./logic";
import page from "./page";
import strings from "./strings.en.json";
import { findRight } from "./testForm";
import { openKey } from "./testInsp";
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
  await openKey(/ci-deploy/);
  await userEvent.click(await screen.findByRole("button", { name: strings["act.editKey"] }));
  return screen.findByRole("dialog", { name: /^Edit / });
};
const save = (d: HTMLElement) => within(d).getByRole("button", { name: strings["ed.go"] });
const box = findRight;
/** A press on the fold of the limits. */
const openLimits = (d: HTMLElement) => userEvent.click(within(d).getByRole("button", { name: new RegExp(`^${strings["nk.limitsTitle"]}`) }));
const delegateSwitch = (d: HTMLElement) => within(d).getByRole("switch", { name: new RegExp(`^${strings["nk.delegate"]}`) });

const ci = keys[0] as RawToken;
const ciPerms = ci.permissions;

describe("keys: what New key and Edit show matches the body the press sends", () => {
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

  it("a plain key: all realms and Full are picked, the folded limits say no end date, the foot repeats none of it; body sends the same", async () => {
    const d = await openNew();
    await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "sum-plain");
    expect(within(d).getByRole("radio", { name: new RegExp(`^${strings["nk.all"]}`) })).toBeChecked();
    expect(within(d).getByRole("radio", { name: new RegExp(`^${strings["access.full"]}`) })).toBeChecked();
    expect(within(d).getByText(strings["sh.endsNever"])).toBeInTheDocument();
    expect(footer(d)).not.toContain(strings["nk.all"]);
    const body = await make(d);
    expect(body).toMatchObject({ alias: "sum-plain", allow_no_realm: true, permission_template: "full_access" });
    expect(body.expires_at).toBeUndefined();
    expect(body.ip_whitelist).toBeUndefined();
  }, 30000);

  it("without a name the button waits, a press sends nothing, and the foot says what is missing", async () => {
    const d = await openNew();
    await openLimits(d);
    await userEvent.click(within(d).getByRole("button", { name: strings["nk.go"] }));
    expect(within(d).getByRole("button", { name: strings["nk.go"] })).toHaveAttribute("aria-disabled", "true");
    expect(reason(d)).toContain(strings["e.name.required"]);
    expect(createBodies.length).toBe(0);
  }, 30000);

  it("a key made in a realm reads as limited to it (Only …), whatever the realm is named", async () => {
    const d = await openNew({});
    await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "sum-realm");
    expect(within(d).getByText("Only Personal")).toBeInTheDocument();
    const body = await make(d);
    expect(body.realm_ids).toEqual([REALM_A]);
    expect(body.allow_no_realm).toBe(false);
  }, 30000);

  it("limits and Can make keys: 90 days counted from the press, the addresses sent, the make-keys right sent", async () => {
    const d = await openNew();
    await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "sum-limits");
    await openLimits(d);
    await userEvent.click(within(d).getByRole("radio", { name: strings["nk.ends90"] }));
    await userEvent.type(within(d).getByLabelText(strings["nk.ips"]), "203.0.113.7, 198.51.100.0/24");
    await userEvent.click(delegateSwitch(d));
    // Folded, the line of the limits says what is set.
    await openLimits(d);
    expect(within(d).getByText(`90 days · 203.0.113.7, 198.51.100.0/24 · ${strings["nk.delegate"]}`)).toBeInTheDocument();
    const before = Date.now();
    const body = await make(d);
    const at = Date.parse(body.expires_at as string);
    expect(at).toBeGreaterThanOrEqual(before + 90 * DAY - 60_000);
    expect(at).toBeLessThanOrEqual(Date.now() + 90 * DAY);
    expect(body.ip_whitelist).toEqual(["203.0.113.7", "198.51.100.0/24"]);
    expect(leaves(body.permissions)).toContain("resources.create_tokens");
  }, 30000);

  it("chosen rights: the three rights ticked are the three the body gives, and the list says 3 of 45", async () => {
    const d = await openNew();
    await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "sum-rights");
    await userEvent.click(within(d).getByRole("radio", { name: new RegExp(strings["nk.choose"]) }));
    expect(footer(d)).toContain("Tick at least one right.");
    await userEvent.click(await box(d, "See computers"));
    await userEvent.click(await box(d, "Read logs"));
    await userEvent.click(await box(d, "SSH keys"));
    // 45: the server lists 47, two of them open nothing and are not offered (logic.ts NO_EFFECT)
    expect(within(d).getByText("3 of 45 ticked")).toBeInTheDocument();
    const body = await make(d);
    expect(leaves(body.permissions)).toEqual(["computers.actions.logs", "computers.read", "resources.ssh_keys"]);
    expect(body).toMatchObject({ vault_access: false, event_access: false });
  }, 30000);

  it("a mistyped address marks the field and nothing is made", async () => {
    const d = await openNew();
    await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "sum-ips");
    await openLimits(d);
    await userEvent.type(within(d).getByLabelText(strings["nk.ips"]), "203.0.113.7, 198.51.100.999");
    // Folded again: the field that stops the key opens it.
    await openLimits(d);
    await userEvent.click(within(d).getByRole("button", { name: strings["nk.go"] }));
    expect(await within(d).findAllByText(strings["e.ips.bad"])).not.toHaveLength(0);
    expect(sent.create).toBe(0);
  }, 30000);

  it("the footer names the missing name, also after a press marked the field, until there is one", async () => {
    const d = await openNew();
    expect(reason(d)).toBe(strings["e.name.required"]);
    await userEvent.click(within(d).getByRole("button", { name: strings["nk.go"] }));
    expect(await within(d).findAllByText(strings["e.name.required"])).toHaveLength(2);
    expect(reason(d)).toBe(strings["e.name.required"]);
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

  it("Edit: Save is off while clean; a change shows the unsaved count and Discard, turns Save on, and Save sends only what changed", async () => {
    const d = await openEdit();
    expect(isOff(save(d))).toBe(true);
    expect(within(d.querySelector("footer")!).getByRole("button", { name: strings["action.cancel"] })).toBeInTheDocument();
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
    // What the key can do changes: the foot says that a code may be asked for.
    expect(reason(d)).toBe(strings["ed.guard"]);
    await userEvent.click(save(d));
    await waitFor(() => expect(sent.edit).toBe(1));
    const b = editBodies[0] as Body;
    expect(leaves(b.permissions)).toContain("computers.create");
    expect(leaves(b.permissions)).not.toContain("computers.read");
  }, 40000);

  it("Edit: taking away Can make other keys sends the tree without create_tokens", async () => {
    ci.permissions = { ...(ciPerms as Tree), resources: { ...((ciPerms as Tree).resources as Tree), create_tokens: true } } as RawToken["permissions"];
    const d = await openEdit();
    await openLimits(d);
    expect(delegateSwitch(d)).toBeChecked();
    await userEvent.click(delegateSwitch(d));
    expect(reason(d)).toBe(strings["ed.guard"]);
    await userEvent.click(save(d));
    await waitFor(() => expect(sent.edit).toBe(1));
    expect(leaves((editBodies[0] as Body).permissions)).not.toContain("resources.create_tokens");
  }, 40000);

  it("Edit: giving Can make other keys marks the drawer dirty and sends create_tokens", async () => {
    const d = await openEdit();
    await openLimits(d);
    expect(delegateSwitch(d)).not.toBeChecked();
    await userEvent.click(delegateSwitch(d));
    expect(reason(d)).toBe(strings["ed.guard"]);
    await userEvent.click(save(d));
    await waitFor(() => expect(sent.edit).toBe(1));
    expect(leaves((editBodies[0] as Body).permissions)).toContain("resources.create_tokens");
  }, 40000);

  it("Edit: a mistyped address marks the field and sends nothing; an emptied list sends *", async () => {
    const d = await openEdit();
    await openLimits(d);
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

  it("Edit: after a refusal, putting the name back clears the refusal and turns Save off", async () => {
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
    await waitFor(() => expect(isOff(save(d))).toBe(true));
    expect(footer(d)).not.toContain(FAILED);
    expect(within(d.querySelector("footer")!).getByRole("button", { name: strings["action.cancel"] })).toBeInTheDocument();
  }, 40000);
});
