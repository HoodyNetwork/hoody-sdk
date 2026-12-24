// What this load serves the person, as v3's Served (kit/theme/v3/read.ts Served: pages, destinations, blocks), built
// from what the Hub already knows per account. THE ONE SEAM to change when the served set comes from elsewhere:
// the designer reads Served only through servedFor / readServedInput, so swapping is this file alone.
//
// Where the Hub decides what a person sees (there is no other per-account switch in the Hub today):
//   - pages: the pages this load serves (app/pages.ts visiblePages: status ready, preview ones with ?preview=1,
//     hub:dev --page), the list AppShell provides (shell/pageLinks.tsx PagesProvider);
//   - left-menu destinations: a served page with a `nav` entry (shell/nav.ts navEntries);
//   - command destinations ("<page>.<command>"): a served page's manifest command its view does not leave out now. That
//     is the page's searchHide reader (kit/page.ts PageSearchHide; shell/search/hide.tsx), which carries the account's
//     products and plan (Email offered, custom domains), the key's rights, a realm-limited key (Email forwarding and
//     webhooks), a suspended account and a missing computer;
//   - blocks: their page served; a Home widget block ("home.w-<page>-<widget>") also needs the page that contributes it.
// The Hub has no admin or staff pages, and realms hide no page by themselves (a realm-limited key's limits arrive
// through the searchHide readers above).
//
// UNKNOWN COUNTS AS SERVED. conform() answers notes, never refusals; a note on something the person does have is a
// false warning, one left out on something they lack only costs a note. So while the pages are not known (outside
// AppShell, before the first sync) every page counts, and a page whose reader has not answered (or answered null)
// hides no command, as Jump to does (shell/search/hide.tsx: "while it loads … nothing of the page is hidden").
import { CURRENT, type Catalogue } from '../v3/catalogue';
import type { Served } from '../v3/read';

/** What servedFor needs: plain data, so the rule is testable without the shell. */
export interface ServedInput {
  /** The page ids this load serves, or null while not known (every page counts). */
  pages: readonly string[] | null;
  /** Per page: the manifest command ids its searchHide leaves out now. A page absent or null hides nothing. */
  hiddenCommands: Readonly<Record<string, readonly string[] | null>>;
}

/** Nothing known yet: everything is served. */
export const UNKNOWN_INPUT: ServedInput = { pages: null, hiddenCommands: {} };

/** A destination's place in the Hub: a page's left-menu entry, or one of its manifest commands. */
export type DestinationPlace = { page: string; command: null } | { page: string; command: string };

/** The page a catalogue destination belongs to (navs are page ids, commands "<page>.<command>"), or null when the id
 *  names no catalogue page: a catalogue gaining such an id fails served.test.ts (mapping coverage). */
export function destinationOf(id: string, cat: Catalogue = CURRENT): DestinationPlace | null {
  if (cat.pageIds.includes(id)) return { page: id, command: null };
  const dot = id.indexOf('.');
  if (dot <= 0) return null;
  const page = id.slice(0, dot);
  const command = id.slice(dot + 1);
  return cat.pageIds.includes(page) && command ? { page, command } : null;
}

/** The page that contributes a Home widget block ("home.w-<page>-<widget>"), or null for any other block. The longest
 *  page id wins, so a page whose id holds a dash still reads right. */
export function widgetPageOf(blockId: string, cat: Catalogue = CURRENT): string | null {
  const pre = 'home.w-';
  if (!blockId.startsWith(pre)) return null;
  const rest = blockId.slice(pre.length);
  let best: string | null = null;
  for (const p of cat.pageIds) if (rest.startsWith(p + '-') && (best === null || p.length > best.length)) best = p;
  return best;
}

/** The Served set for `input` over catalogue `cat`. Pure. */
export function servedFor(input: ServedInput, cat: Catalogue = CURRENT): Served {
  const known = input.pages === null ? null : new Set(input.pages);
  const pageOn = (id: string): boolean => known === null || known.has(id);
  const pages = new Set(cat.pageIds.filter(pageOn));
  const destinations = new Set(
    cat.destinationIds.filter((id) => {
      const at = destinationOf(id, cat);
      // An id with no place is a catalogue the mapping missed: generous, as unknown is (the coverage test fails on it).
      if (!at) return true;
      if (!pages.has(at.page)) return false;
      return at.command === null || !(input.hiddenCommands[at.page] ?? []).includes(at.command);
    }),
  );
  const blocks = new Set<string>();
  for (const [page, list] of Object.entries(cat.blocksByPage)) {
    for (const b of list) {
      if (!pages.has(b.page || page)) continue;
      const from = widgetPageOf(b.id, cat);
      if (from !== null && !pages.has(from)) continue;
      blocks.add(b.id);
    }
  }
  return { pages, destinations, blocks };
}

// ── The store: the last input the shell sync saw (ServedSync.tsx). Never a fetch. ──

let current: ServedInput = UNKNOWN_INPUT;
const same = (a: ServedInput, b: ServedInput): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The shell sync's write (ServedSync.tsx). */
export function setServedInput(input: ServedInput): void {
  if (!same(current, input)) current = input;
}

/** The last input the shell sync saw, or UNKNOWN_INPUT before it ran (or after reset). */
export function readServedInput(): ServedInput {
  return current;
}

/** Back to unknown (tests; a sign-out). */
export function resetServedInput(): void {
  current = UNKNOWN_INPUT;
}

/** The served set now: servedFor(readServedInput()). */
export function servedNow(cat: Catalogue = CURRENT): Served {
  return servedFor(readServedInput(), cat);
}
