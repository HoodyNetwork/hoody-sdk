// The key list is parsed at the boundary: a malformed answer is a failed read,
// never an empty complete list whose absence would prove a delete or a stopped share.
import { describe, expect, it } from "vitest";
import { answers, bootFixtureCore, reply } from "@core";
import { listOf, useFreshKey, useFreshList } from "./data";
import { routes } from "./routes";
import type { RawToken } from "./types";

const K = { id: "0123456789abcdef01234567", name: "ci" };

describe("listOf", () => {
  it("a well-formed list, truncated left out (the API's false) or a boolean", () => {
    expect(listOf({ data: [] })).toEqual({ rows: [], truncated: false });
    expect(listOf({ data: [K], truncated: true })).toEqual({ rows: [K], truncated: true });
    expect(listOf({ data: [K], truncated: false })).toEqual({ rows: [K], truncated: false });
  });
  it.each([
    ["empty object", {}],
    ["null", null],
    ["data not a list", { data: {} }],
    ["data null", { data: null }],
    ["truncated not a boolean", { data: [], truncated: "no" }],
    ["a row without an id", { data: [{ name: "x" }] }],
    ["a row with an empty id", { data: [{ id: "" }] }],
    ["a row that is not an object", { data: ["k1"] }],
    // A key id is 24 lowercase hex (the API's token schema): a row with any other id cannot be told from the key it
    // stands for, so its list proves no absence.
    ["a row whose id is blank", { data: [K, { id: " " }] }],
    ["a row whose id is not a key id", { data: [K, { id: "k1" }] }],
    ["a row whose id is upper-case hex", { data: [{ id: "0123456789ABCDEF01234567" }] }],
    // One id twice: an inconsistent list, so it proves no absence of any other key.
    ["one key id twice", { data: [K, { id: "fedcba9876543210fedcba98" }, { ...K, name: "copy" }] }],
  ])("%s is not a list", (_n, r) => {
    expect(() => listOf(r)).toThrow();
  });
});

describe("a fresh read of a malformed list", () => {
  it("is an error, never an empty list", async () => {
    bootFixtureCore({ rules: [reply(routes.list, answers.ok({}))] });
    expect(await useFreshList()()).toEqual({ data: undefined, error: true });
    bootFixtureCore({ rules: [reply(routes.list, answers.ok({ data: [] }))] });
    expect(await useFreshList()()).toEqual({ data: { rows: [], truncated: false }, error: false });
    // One unusable id makes the whole read a failure: a delete or a Stop sharing held on it stays held (readFresh null).
    bootFixtureCore({ rules: [reply(routes.list, answers.ok({ data: [K, { id: "   ", name: "x" }] }))] });
    expect(await useFreshList()()).toEqual({ data: undefined, error: true });
    // The same for an id listed twice: every Delete and Stop sharing Check again reads through useFreshList
    // (KeysTab, SharedTab, ShareDrawer), so each keeps its hold.
    bootFixtureCore({ rules: [reply(routes.list, answers.ok({ data: [K, K] }))] });
    expect(await useFreshList()()).toEqual({ data: undefined, error: true });
  });
});

describe("a fresh read of one key, for an edit's Check again", () => {
  it("is that key's own answer, or a failed read", async () => {
    const id = K.id;
    bootFixtureCore({ rules: [reply(routes.read, answers.ok({ data: { ...K, alias: "n" } }))] });
    expect(await useFreshKey()(id)).toEqual({ data: { ...K, alias: "n" }, error: false });
    // An answer about another key, even with the wanted alias, is no read of this one.
    bootFixtureCore({ rules: [reply(routes.read, answers.ok({ data: { ...K, id: "b".repeat(24), alias: "n" } }))] });
    expect(await useFreshKey()(id)).toEqual({ data: undefined, error: true });
    bootFixtureCore({ rules: [reply(routes.read, answers.ok({ data: { alias: "n" } as RawToken }))] });
    expect(await useFreshKey()(id)).toEqual({ data: undefined, error: true });
  });
});
