// A key that can move domains (domains.transfer) is made only with the account
// holder's proof. The key editor warns and asks for the account password when the right is ticked; the
// password goes in that one request only, and a wrong one is said at its field, never as a sign-in problem.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderPage, screen, waitFor, within } from "@app/testing";
import userEvent from "@testing-library/user-event";
import { reply, type FixtureAnswer } from "@core";
import { resetChanges } from "@core/changes";
import { createBodies, editBodies, keys, templates } from "./fixtures";
import page from "./page";
import { routes } from "./routes";
import strings from "./strings.en.json";
import type { RawTemplate, Tree } from "./types";

const withDomains: RawTemplate[] = templates.map((t, i) =>
  i === 0 ? { ...t, permissions: { ...(t.permissions as Tree), domains: { read: true, dns: true, purchase: true, transfer: false } } } : t,
);
const tmplRule = reply(routes.templates, (): FixtureAnswer => ({ status: 200, body: { data: withDomains } }));

beforeEach(() => {
  createBodies.length = 0;
  editBodies.length = 0;
  resetChanges();
});
afterEach(() => {
  createBodies.length = 0;
  editBodies.length = 0;
});

/** The right's checkbox carries its name in words, not the API's path (domains.transfer). */
const TRANSFER = new RegExp(strings["right.domains.transfer"]);

async function findRight(d: HTMLElement, name: RegExp): Promise<HTMLElement> {
  let b = within(d).queryByRole("checkbox", { name });
  if (!b)
    for (const btn of within(d).queryAllByRole("button", { expanded: false }).filter((x) => !x.hasAttribute("aria-haspopup"))) {
      await userEvent.click(btn);
      b = within(d).queryByRole("checkbox", { name });
      if (b) break;
    }
  if (!b) throw new Error(`no checkbox ${name}`);
  return b;
}

async function openNewWithTransfer(rules: unknown[] = []) {
  await renderPage(page, { realm: "all", rules: [tmplRule, ...rules] as never });
  await userEvent.click(await screen.findByRole("button", { name: strings["action.new"] }, { timeout: 10000 }));
  const d = await screen.findByRole("dialog", { name: strings["nk.title"] });
  await userEvent.type(within(d).getByLabelText(strings["nk.name"]), "mover");
  await userEvent.click(within(d).getByRole("radio", { name: new RegExp(strings["nk.choose"]) }));
  await userEvent.click(await findRight(d, TRANSFER));
  return d;
}

describe("a key that can move domains asks for the account password", () => {
  it("ticking domains.transfer shows the warning and the password; Make key sends it in the body", async () => {
    const d = await openNewWithTransfer();
    expect(within(d).getByText(strings["tp.warn"])).toBeInTheDocument();
    const pw = within(d).getByLabelText(strings["tp.password"]);
    await userEvent.type(pw, "my-account-pw");
    await userEvent.click(within(d).getByRole("button", { name: strings["nk.go"] }));
    await waitFor(() => expect(createBodies.length).toBe(1), { timeout: 8000 });
    expect(createBodies[0]).toMatchObject({ current_password: "my-account-pw" });
  }, 40000);

  it("no password typed: nothing is sent and the field says to type it", async () => {
    const d = await openNewWithTransfer();
    await userEvent.click(within(d).getByRole("button", { name: strings["nk.go"] }));
    expect(await within(d).findByText(strings["tp.required"])).toBeInTheDocument();
    expect(createBodies).toHaveLength(0);
  }, 40000);

  it("a wrong password (401 CURRENT_PASSWORD_INCORRECT) is said at the field; the form stays", async () => {
    const wrong = reply(routes.create, (): FixtureAnswer => ({ status: 401, body: { statusCode: 401, error: "CURRENT_PASSWORD_INCORRECT", message: "The current password is not correct" } }));
    const d = await openNewWithTransfer([wrong]);
    await userEvent.type(within(d).getByLabelText(strings["tp.password"]), "typo");
    await userEvent.click(within(d).getByRole("button", { name: strings["nk.go"] }));
    expect(await within(d).findByText(strings["tp.incorrect"], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(within(d).getByLabelText(strings["tp.password"])).toBeInTheDocument();
  }, 40000);
});

describe("an edit that gives a key the right to move domains asks for the password", () => {
  it("Edit, tick domains.transfer, type the password: the PUT body carries it", async () => {
    await renderPage(page, { rules: [tmplRule] as never });
    await waitFor(async () => {
      const row = screen.getByRole("row", { name: /ci-deploy/ });
      if (row.getAttribute("aria-selected") !== "true") await userEvent.click(row);
      expect(screen.getByRole("row", { name: /ci-deploy/ })).toHaveAttribute("aria-selected", "true");
    }, { timeout: 10000, interval: 300 });
    await userEvent.click(await screen.findByRole("button", { name: strings["act.editKey"] }));
    const d = await screen.findByRole("dialog", { name: /^Edit / });
    const b = await findRight(d, TRANSFER);
    await userEvent.click(b);
    await userEvent.type(within(d).getByLabelText(strings["tp.password"]), "my-account-pw");
    await userEvent.click(within(d).getByRole("button", { name: strings["ed.go"] }));
    await waitFor(() => expect(editBodies.length).toBe(1), { timeout: 8000 });
    expect(editBodies[0]).toMatchObject({ current_password: "my-account-pw" });
  }, 40000);
});

describe("taking the right away needs no password", () => {
  it("a key that can move domains: unticking domains.transfer shows no password field, and Save sends none", async () => {
    const withTransfer = keys.map((k, i) => (i === 0 ? { ...k, permissions: { ...(k.permissions as Tree), domains: { transfer: true } } } : k));
    const listRule = reply(routes.list, (): FixtureAnswer => ({ status: 200, body: { data: withTransfer, truncated: false } }));
    await renderPage(page, { rules: [tmplRule, listRule] as never });
    await waitFor(async () => {
      const row = screen.getByRole("row", { name: /ci-deploy/ });
      if (row.getAttribute("aria-selected") !== "true") await userEvent.click(row);
      expect(screen.getByRole("row", { name: /ci-deploy/ })).toHaveAttribute("aria-selected", "true");
    }, { timeout: 10000, interval: 300 });
    await userEvent.click(await screen.findByRole("button", { name: strings["act.editKey"] }));
    const d = await screen.findByRole("dialog", { name: /^Edit / });
    const b = await findRight(d, TRANSFER);
    expect((b as HTMLInputElement).checked).toBe(true);
    await userEvent.click(b);
    expect(within(d).queryByLabelText(strings["tp.password"])).toBeNull();
    await userEvent.click(within(d).getByRole("button", { name: strings["ed.go"] }));
    await waitFor(() => expect(editBodies.length).toBe(1), { timeout: 8000 });
    expect(editBodies[0]).not.toHaveProperty("current_password");
  }, 40000);
});

describe("Resume of a key that can move domains asks for the password (a Pause needs none)", () => {
  it("Resume opens the password dialog; the PUT carries it with is_enabled", async () => {
    const bodies: unknown[] = [];
    const paused = keys.map((k, i) => (i === 0 ? { ...k, is_enabled: false, permissions: { ...(k.permissions as Tree), domains: { transfer: true } } } : k));
    const listRule = reply(routes.list, (): FixtureAnswer => ({ status: 200, body: { data: paused, truncated: false } }));
    const setRule = reply(routes.setEnabled, (req): FixtureAnswer => { bodies.push(req.body); return { status: 200, body: { data: {} } }; });
    // Paused keys show under the Paused filter.
    await renderPage(page, { path: "/keys?state=paused", rules: [tmplRule, listRule, setRule] as never });
    await waitFor(async () => {
      const row = screen.getByRole("row", { name: /ci-deploy/ });
      if (row.getAttribute("aria-selected") !== "true") await userEvent.click(row);
      expect(screen.getByRole("row", { name: /ci-deploy/ })).toHaveAttribute("aria-selected", "true");
    }, { timeout: 10000, interval: 300 });
    await userEvent.click(await screen.findByRole("button", { name: new RegExp(`^${strings["act.resume"]}$`) }));
    const dialog = await screen.findByRole("alertdialog", { name: strings["tp.resumeTitle"].replace("{{name}}", "ci-deploy") }).catch(() => screen.findByRole("dialog", { name: strings["tp.resumeTitle"].replace("{{name}}", "ci-deploy") }));
    expect(bodies).toEqual([]);
    await userEvent.type(within(dialog).getByLabelText(strings["tp.password"]), "my-account-pw");
    await userEvent.click(within(dialog).getByRole("button", { name: strings["tp.resumeGo"] }));
    await waitFor(() => expect(bodies).toEqual([{ is_enabled: true, current_password: "my-account-pw" }]), { timeout: 8000 });
  }, 40000);
});
