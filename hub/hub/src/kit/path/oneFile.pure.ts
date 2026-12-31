// A link to one file: an alias of the kind `file-link`. It shows that one file, read only and
// always as it is now, for at most a week; nothing else of the computer can be reached by it. Who may open it follows the computer's
// access rules, as with every link.
//
// Contract, in plain words:
//   - oneFileList(raw, computer) reads the alias list of `computer`: `can` (the API makes such links here: only then is one offered; an
//     older API has no such word), the links to one file, and the id of EVERY alias. null when the answer is not the computer's whole
//     list (core aliasListWhole): then nothing is offered and nothing is proved.
//   - makeProves / takeProves are the read-backs of a change whose answer got lost, on fresh lists of that computer only. A link with
//     this path and this very end (to the millisecond, and it is ours) proves the create; its end passed without one proves it was not made.
import { aliasListWhole, recordOrUndefined as rec, stringOrEmpty as str } from '@core';

export const ONE_FILE = 'file-link';
const HOUR_MS = 60 * 60 * 1000;
/** How long a link may last. The API allows seven days by its own clock; an hour less, so a device whose clock is a little ahead is not refused. */
export const LASTS = { hour: HOUR_MS, day: 24 * HOUR_MS, week: 7 * 24 * HOUR_MS - HOUR_MS } as const;
export type Lasts = keyof typeof LASTS;
const SETTLE_MS = 60 * 1000;

export interface OneFileLink {
  readonly id: string;
  readonly path: string;
  readonly url: string;
  /** ISO, always there: a row without a readable end is dropped. */
  readonly until: string;
  /** Not switched off. */
  readonly on: boolean;
}
export interface OneFileList { readonly computer: string; readonly can: boolean; readonly links: readonly OneFileLink[]; readonly ids: readonly string[] }

/** One link to one file as the API answers it, or null for any other alias. */
export function oneFileOf(raw: unknown): OneFileLink | null {
  const a = rec(raw);
  const id = str(a?.id), path = str(a?.file_path), url = str(a?.url), until = str(a?.expires_at);
  if (!a || a.program !== ONE_FILE || !id || !path.startsWith('/') || Number.isNaN(Date.parse(until))) return null;
  // The address alone, as the proxy serves it: nothing after the host, so nothing can hide in it.
  return { id, path, url: /^https:\/\/[^/?#@]+\/?$/u.test(url) ? url : '', until, on: a.enabled !== false };
}

export function oneFileList(raw: unknown, computer: string): OneFileList | null {
  const all = aliasListWhole(raw, computer);
  if (all === null) return null;
  return {
    computer, can: rec(rec(raw)?.data)?.file_links === true,
    links: all.map(oneFileOf).filter((a): a is OneFileLink => a !== null), ids: all.map((a) => str(rec(a)?.id)).filter(Boolean),
  };
}

/** Whether the computer's Files can show one file by a link: an older one doesn't name it among its features. */
export const filesCan = (version: unknown): boolean => {
  const has = rec(version)?.features;
  return Array.isArray(has) && has.includes('file_link');
};

/** Whether a link still shows its file:it is on, has an address, and its end is ahead. */
export const opens = (l: OneFileLink, now: number): boolean => l.on && l.url !== '' && Date.parse(l.until) > now;

/** The links that still open, the ones of `path` alone when it is given; the one that lasts longest first. */
export const openLinks = (list: OneFileList | null | undefined, now: number, path?: string): readonly OneFileLink[] =>
  (list?.links ?? []).filter((l) => opens(l, now) && (path === undefined || l.path === path)).sort((a, b) => Date.parse(b.until) - Date.parse(a.until));

export interface MakeVars { readonly computer: string; readonly path: string; readonly file: string; readonly until: string }
/** `path`: the file the link shows, so that a take-back whose answer got lost can still be named. */
export interface TakeVars { readonly computer: string; readonly id: string; readonly path: string }

/** A held send of this window as its identity says it: the file, and the link a take-back names. Null for another computer's. */
export function heldHere(identity: unknown, computer: string): { readonly path: string; readonly id: string } | null {
  const i = rec(identity);
  return i?.computer === computer ? { path: str(i.path), id: str(i.alias) } : null;
}

export const makeBody = (v: MakeVars) => ({ computer_id: v.computer, program: ONE_FILE, file_path: v.path, file_id: v.file, expires_at: v.until });

type Answers = readonly (readonly unknown[])[];
const lists = (answers: Answers, computer: unknown): OneFileList[] =>
  typeof computer !== 'string' || !computer ? [] : (answers[0] ?? []).filter((a): a is OneFileList => !!a && (a as OneFileList).computer === computer && Array.isArray((a as OneFileList).ids));

export function makeProves(identity: unknown, answers: Answers, now: number = Date.now()): 'applied' | 'not_applied' | undefined {
  const i = rec(identity), until = Date.parse(str(i?.until)), ls = lists(answers, i?.computer);
  if (Number.isNaN(until) || !str(i?.path) || ls.length === 0) return undefined;
  if (ls.some((l) => l.links.some((x) => x.path === i?.path && Date.parse(x.until) === until))) return 'applied';
  return now >= until + SETTLE_MS ? 'not_applied' : undefined;
}

export function takeProves(identity: unknown, answers: Answers): 'applied' | undefined {
  const i = rec(identity), id = str(i?.alias), ls = lists(answers, i?.computer);
  return id && ls.length > 0 && !ls.some((l) => l.ids.includes(id)) ? 'applied' : undefined;
}
