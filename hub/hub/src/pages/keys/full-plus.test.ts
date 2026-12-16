// Full is every right the full_access template grants. A key may hold more (mail.send, which no template grants):
// it still reads as Full, with what it adds counted, and Edit opens it on Choose rights so a save keeps the extra right.
import { describe, expect, it } from "vitest";
import { access, accessLabel, bodyRights, editForm } from "./logic";
import { accessText } from "./parts/words.pure";
import strings from "./strings.en.json";
import type { Catalogue } from "./types";

const cat: Catalogue = {
  rights: ["computers.read", "computers.write", "mail.read", "mail.manage", "mail.send"],
  full: { computers: { read: true, write: true }, mail: { read: true, manage: true, send: false } },
  billing: false,
  templates: [],
};
const fullTree = { computers: { read: true, write: true }, mail: { read: true, manage: true } };
const plusTree = { computers: { read: true, write: true }, mail: { read: true, manage: true, send: true } };
const t = (k: string, o?: Record<string, unknown>): string => {
  const key = o && typeof o.count === "number" ? `${k}_${o.count === 1 ? "one" : "other"}` : k;
  const s = (strings as Record<string, string>)[key] ?? (strings as Record<string, string>)[k] ?? k;
  return s.replace(/\{\{(\w+)\}\}/g, (_m, n: string) => String(o?.[n] ?? ""));
};

describe("Full and more", () => {
  it("a key with exactly Full's rights is Full, with nothing beyond", () => {
    const a = access(fullTree, cat)!;
    expect(a.full).toBe(true);
    expect(a.beyond).toBeUndefined();
    expect(accessText(t as never, { access: a })).toBe("Full");
  });
  it("a key with every right Full gives plus mail.send is Full + 1 more right", () => {
    const a = access(plusTree, cat)!;
    expect(a).toMatchObject({ full: true, beyond: 1, n: 5 });
    expect(accessLabel({ access: a })).toBe("full");
    expect(accessText(t as never, { access: a })).toBe("Full + 1 more right");
  });
  it("a key missing one of Full's rights is not Full, whatever else it holds", () => {
    const a = access({ computers: { read: true }, mail: { read: true, manage: true, send: true } }, cat)!;
    expect(a.full).toBe(false);
  });
  it("a body with Full's rights plus mail.send counts as Full and names what it adds", () => {
    expect(bodyRights({ permissions: plusTree } as never, cat)).toMatchObject({ full: true, beyond: 1 });
    expect(bodyRights({ permissions: fullTree } as never, cat)).toMatchObject({ full: true, beyond: 0 });
  });
  it("Edit opens a Full + more key on Choose rights, keeping mail.send", () => {
    const f = editForm({ name: "k", realms: [], allRealms: true, perms: plusTree, vault: false, events: false, delegates: false, endsAt: null, ips: [] } as never, cat);
    expect(f.access).toBe("choose");
    expect(f.rights).toContain("mail.send");
  });
});

describe("Full, without Email", () => {
  const oldFull = { computers: { read: true, write: true } };
  it("a full key made before Email (every right but mail.read and mail.manage) reads as Full, without Email", () => {
    const a = access(oldFull, cat)!;
    expect(a).toMatchObject({ full: false, withoutMail: true });
    expect(accessLabel({ access: a })).toBe("full-nomail");
    expect(accessText(t as never, { access: a })).toBe("Full, without Email");
  });
  it("the same key with mail.read and mail.manage added is Full", () => {
    const a = access({ ...oldFull, mail: { read: true, manage: true } }, cat)!;
    expect(a.full).toBe(true);
    expect(a.withoutMail).toBeUndefined();
    expect(accessText(t as never, { access: a })).toBe("Full");
  });
  it("a key holding some Email rights but not all is a choice of rights, not Full without Email", () => {
    const a = access({ ...oldFull, mail: { read: true } }, cat)!;
    expect(a.full).toBe(false);
    expect(a.withoutMail).toBeUndefined();
    expect(accessText(t as never, { access: a })).not.toBe("Full, without Email");
  });
  it("a key missing a right outside Email is not called Full", () => {
    expect(access({ computers: { read: true } }, cat)!.withoutMail).toBeUndefined();
  });
  it("Edit opens it on Choose rights, where the Email rights can be added", () => {
    const f = editForm({ name: "k", realms: [], allRealms: true, perms: oldFull, vault: false, events: false, delegates: false, endsAt: null, ips: [] } as never, cat);
    expect(f.access).toBe("choose");
    expect(f.rights).not.toContain("mail.read");
  });
});
