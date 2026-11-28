// Keys page: one Full builder, one reading of the "*" allowlist, and
// proofs that need every field they compare, explicitly present and typed.
import { describe, expect, it } from "vitest";
import { answers, bootFixtureCore, reply } from "@core";
import { templates } from "./fixtures";
import { catalogue, editBody, editForm, editProven, enabledProven, fullPermissions, newForm, normToken, toBody } from "./logic";
import { addressSet, effectiveIps, replaceStart, shareFieldEditBody } from "./share-logic";
import { applied } from "./ssh-logic";
import { useFreshComputer } from "./data";
import { routes } from "./routes";
import type { RawToken, Tree } from "./types";

const NOW = Date.UTC(2026, 9, 24, 12);
const cat = catalogue(templates);
const ID = "a".repeat(24);

describe("Full access never carries admin", () => {
  it("the catalogue's Full template holds admin (fixture), the builder drops it", () => {
    expect((cat.full as Tree).admin).toBeTruthy();
    expect(fullPermissions(cat.full as Tree, true).admin).toBeUndefined();
  });
  it("create with delegation and the equivalent edit send no admin", () => {
    const made = toBody({ ...newForm(undefined), name: "ci", delegate: true }, cat, NOW);
    expect(made.body?.permissions).toBeDefined();
    expect((made.body?.permissions as Tree).admin).toBeUndefined();
    expect(((made.body?.permissions as Tree).resources as Tree).create_tokens).toBe(true);
    const k = normToken({ id: ID, alias: "ci", permission_template: "full_access", permissions: cat.full, realm_ids: [], allow_no_realm: true } as unknown as RawToken, cat, NOW);
    const f = editForm(k, cat);
    const e = editBody(f, { ...f, delegate: !f.delegate }, cat, NOW);
    if (e.body?.permissions) expect((e.body.permissions as Tree).admin).toBeUndefined();
  });
});

describe("a list holding * lets every address in", () => {
  it("reads as anywhere in the inspector, the share forms and the proof", () => {
    expect(effectiveIps(["*", "203.0.113.7"])).toEqual([]);
    expect(effectiveIps(["203.0.113.7", 5, ""])).toEqual(["203.0.113.7"]);
    expect(normToken({ id: ID, alias: "k", ip_whitelist: ["203.0.113.7", "*"] } as unknown as RawToken, cat, NOW).ips).toEqual([]);
    expect(replaceStart({ id: ID, ip_whitelist: ["*", "203.0.113.7"] } as unknown as RawToken, NOW).ips).toBe("");
    expect(editProven({ ip_whitelist: ["*"] }, { id: ID, ip_whitelist: ["203.0.113.7", "*"] } as RawToken, ID)).toBe(true);
  });
  it("a padded \" * \" is not the wildcard for the inspector, the share editors or the proofs, as for the server", () => {
    expect(effectiveIps([" * "])).toEqual([" * "]);
    expect(normToken({ id: ID, alias: "k", ip_whitelist: [" * "] } as unknown as RawToken, cat, NOW).ips).toEqual([" * "]);
    expect(replaceStart({ id: ID, ip_whitelist: [" * ", "203.0.113.7"] } as unknown as RawToken, NOW).ips).toBe(" * , 203.0.113.7");
    // The proof: a list the server reads as one odd entry is not "anywhere", nor is "anywhere" that list.
    expect(editProven({ ip_whitelist: ["*"] }, { id: ID, ip_whitelist: [" * "] } as unknown as RawToken, ID)).toBe(false);
    // Mixed lists: the exact "*" wins whatever else is listed; a bare address is its /32.
    expect(editProven({ ip_whitelist: ["203.0.113.7"] }, { id: ID, ip_whitelist: ["203.0.113.7/32"] } as RawToken, ID)).toBe(true);
    // A malformed entry makes the read unknown, never the entries that parse.
    expect(editProven({ ip_whitelist: ["203.0.113.7"] }, { id: ID, ip_whitelist: ["203.0.113.7", 5] } as unknown as RawToken, ID)).toBe(false);
    // The share editor's change check reads the list the same way: " * " is not "anywhere", so Anywhere is a change.
    expect(shareFieldEditBody("ips", { id: ID, ip_whitelist: [" * "] } as unknown as RawToken, { ips: "" }, NOW)).toEqual({ ip_whitelist: ["*"] });
    expect(shareFieldEditBody("ips", { id: ID, ip_whitelist: ["*"] } as unknown as RawToken, { ips: "" }, NOW)).toBeNull();
    expect(addressSet(["203.0.113.7", "203.0.113.7/32", "*"])).toEqual([]);
  });
  it("a blank entry is kept: [\" \"] lets no address in, so it is never anywhere", () => {
    expect(addressSet([" "])).toEqual([" "]);
    expect(addressSet(["203.0.113.7", 5])).toBeNull();
    // The proof: a blank-only list neither proves anywhere nor is proved by it.
    expect(editProven({ ip_whitelist: ["*"] }, { id: ID, ip_whitelist: [" "] } as RawToken, ID)).toBe(false);
    expect(editProven({ ip_whitelist: ["*"] }, { id: ID, ip_whitelist: [""] } as RawToken, ID)).toBe(false);
    expect(editProven({ ip_whitelist: ["*"] }, { id: ID, ip_whitelist: [] } as RawToken, ID)).toBe(true);
    // The share editor: Anywhere over a blank-only list is a change, and is sent.
    expect(shareFieldEditBody("ips", { id: ID, ip_whitelist: [" "] } as unknown as RawToken, { ips: "" }, NOW)).toEqual({ ip_whitelist: ["*"] });
    // A stored list with an entry that is not text never suppresses a change.
    expect(shareFieldEditBody("ips", { id: ID, ip_whitelist: ["203.0.113.7", 5] } as unknown as RawToken, { ips: "203.0.113.7" }, NOW)).toEqual({ ip_whitelist: ["203.0.113.7"] });
  });
});

describe("an edit's rights are proved only by a readable tree", () => {
  const sent = { permissions: { computers: { read: true, delete: false } } } as unknown as Parameters<typeof editProven>[0];
  it("a valid tree with explicit false leaves proves it", () => {
    expect(editProven(sent, { id: ID, permissions: { computers: { read: true, delete: false } } } as unknown as RawToken, ID)).toBe(true);
  });
  it("a malformed leaf or container beside the wanted true leaves proves nothing", () => {
    for (const bad of [
      { computers: { read: true, delete: "true" } },
      { computers: { read: true, delete: 1 } },
      { computers: { read: true, delete: null } },
      { computers: { read: true }, vault: [true] },
      [{ computers: { read: true } }],
    ])
      expect(editProven(sent, { id: ID, permissions: bad } as unknown as RawToken, ID)).toBe(false);
  });
});

describe("a proof needs the field it compares", () => {
  it("an omitted expiry never proves Never; an explicit null does", () => {
    expect(editProven({ expires_at: null }, { id: ID } as RawToken, ID)).toBe(false);
    expect(editProven({ expires_at: null }, { id: ID, expires_at: null } as RawToken, ID)).toBe(true);
    expect(editProven({ expires_at: null }, { id: ID, expires_at: 7 } as unknown as RawToken, ID)).toBe(false);
  });
  it("omitted flags and lists prove nothing", () => {
    expect(editProven({ vault_access: false }, { id: ID } as RawToken, ID)).toBe(false);
    expect(editProven({ vault_access: false }, { id: ID, vault_access: false } as RawToken, ID)).toBe(true);
    expect(editProven({ event_access: false }, { id: ID } as RawToken, ID)).toBe(false);
    expect(editProven({ allow_no_realm: false }, { id: ID } as RawToken, ID)).toBe(false);
    expect(editProven({ ip_whitelist: ["*"] }, { id: ID } as RawToken, ID)).toBe(false);
    expect(editProven({ realm_ids: [] }, { id: ID } as RawToken, ID)).toBe(false);
  });
  it("a pause is proved only by an explicit is_enabled", () => {
    expect(enabledProven({ id: ID } as RawToken, false)).toBe(false);
    expect(enabledProven({ id: ID, is_enabled: false } as RawToken, false)).toBe(true);
    expect(enabledProven({ id: ID, is_enabled: true } as RawToken, false)).toBe(false);
  });
  it("an unread SSH slot never proves a removal; a known-empty one does", async () => {
    expect(applied(undefined, null)).toBe(false);
    expect(applied("", null)).toBe(true);
    bootFixtureCore({ rules: [reply(routes.computer, answers.ok({ data: { id: "c1", name: "atlas" } }))] });
    const r = await useFreshComputer()("c1");
    expect(r.data && "ssh_public_key" in r.data).toBe(false);
    expect(applied(r.data?.ssh_public_key, null)).toBe(false);
    bootFixtureCore({ rules: [reply(routes.computer, answers.ok({ data: { id: "c1", name: "atlas", ssh_public_key: null } }))] });
    const e = await useFreshComputer()("c1");
    expect(applied(e.data?.ssh_public_key, null)).toBe(true);
  });
});
