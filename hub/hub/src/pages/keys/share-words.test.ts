// One share, one word for its rights: Keys says what Shared access says ("Start and stop"), in its rows and in its filter. A
// share that holds anything beside its starting point is counted, never named less than it is.
import { describe, expect, it } from "vitest";
import { accessChoices, accessLabel, accessValues } from "./logic";
import { accessChoice, accessText } from "./parts/words.pure";
import strings from "./strings.en.json";

const t = ((key: keyof typeof strings, vars?: Record<string, unknown>) =>
  strings[key].replace(/\{\{(\w+)\}\}/g, (_, v: string) => String(vars?.[v]))) as never;
const access = { full: false, n: 5, of: 45, tmpl: null } as never;
const act = { computers: { read: true, actions: { start: true, stop: true, restart: true } }, projects: { read: true } };
const share = (perms: unknown, more: object = {}) => ({ name: "hoody share abcdefghijkl Alex", access, perms, vault: false, events: false, ...more }) as never;

describe("the rights of a share on Keys", () => {
  it("are named as on Shared access, in the row and in the Access filter", () => {
    expect(accessText(t, share(act))).toBe("Start and stop");
    expect(accessChoice(t, accessLabel(share(act)))).toBe("Start and stop");
    expect(accessText(t, share({ computers: { read: true }, projects: { read: true } }))).toBe("See only");
  });

  it.each([
    ["a right no share offers", share({ ...act, wallet: { read: true } })],
    ["the vault beside it", share(act, { vault: true })],
    ["the events beside it", share(act, { events: true })],
    ["the base missing", share({ computers: act.computers })],
    ["rights picked one by one", share({ ...act, computers: { ...act.computers, delete: true } })],
    ["permissions that can't be read", share({ computers: "all" })],
    ["a key that is no share", share(act, { name: "ci-deploy" })],
  ])("are counted in the row and stand under Custom in the filter: %s", (_, k) => {
    expect(accessText(t, k)).toBe("5 of 45 rights");
    expect(accessChoice(t, accessLabel(k))).toBe("Custom");
  });

  it("give the filter one Custom, however many different counts there are", () => {
    const two = { ...share({ computers: "all" }) as object, access: { full: false, n: 12, of: 45, tmpl: null } } as never;
    expect(accessChoices([share({ computers: "all" }), two])).toEqual(["custom"]);
  });

  it("are still found by an older link, which names a key by its count", () => {
    expect(accessValues(share({ computers: "all" }))).toEqual(["custom", "5/45"]);
    expect(accessValues(share(act))).toEqual(["share:act", "5/45"]);
    const full = { ...share(act, { name: "ci-deploy" }) as object, access: { full: true, n: 45, of: 45, tmpl: null } } as never;
    expect(accessValues(full)).toEqual(["full"]);
    // A share whose rights are also a template's stands under its own name alone.
    const named = { ...share(act) as object, access: { full: false, n: 5, of: 45, tmpl: "operator" } } as never;
    expect(accessValues(named)).toEqual(["share:act"]);
  });
});
