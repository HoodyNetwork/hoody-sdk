// myThemes.ts: the person's own themes (core/hubThemes.ts) as the shell draws them. Only with __HUB_DESIGNER__ on; its
// callers ask for the flag first, so a Hub without it has none of this.
//
// Which theme is on (withKept):
// 1. the API says nothing about a theme: the word in the vault's list;
// 2. it does, but nobody ever chose there (rev 0): still the vault's word, and the next pick goes to the API;
// 3. otherwise the API's word; the vault's is no longer read.
// `own:<id>` draws only what is there, in place of Home, no draft and not deleted. Anything else draws Full, and ownTheme()
// says why.
import type { HubThemesState } from '@core/hubThemes';
import { hubThemes, onHubThemes, openTheme } from '@core/hubThemes';
import { themeValue, type ReadyThemeEvent } from '@core/hubReadyTheme';
import type { OwnConnections } from '@kit/theme/v3/connections';
import type { KeptEntry } from '@kit/theme/v3/kept';
import type { Normalized } from '@kit/theme/v3/read';
import { shellThemeOf, type ShellTheme } from './shellTheme';

const known = (k: HubThemesState): boolean => k.s === 'none' || k.list !== null;

/** The account's value with the vault's word where it counts (rules above). */
export function withKept(api: ReadyThemeEvent | null, k: HubThemesState): ReadyThemeEvent | null {
  if (!api || !known(k)) return api;
  if (api.read.kind === 'value' && api.read.rev > 0) return api;
  return { account: api.account, read: { ...themeValue(k.list?.active ?? 'full', 0), kept: api.read.kind === 'value' ? 'first' : 'only' } };
}

/** Why an own theme that is on is not drawn. `newer`: made by a newer Hoody. `broken`: it does not read. `failed`: the
 *  vault was not reached; asked again when the list is read next. */
export type OwnWhy = 'missing' | 'gone' | 'draft' | 'place' | 'newer' | 'broken' | 'failed';
export type OwnTheme = { readonly s: 'reading' } | { readonly s: 'ready'; readonly theme: ShellTheme } | { readonly s: 'no'; readonly why: OwnWhy };

const READING: OwnTheme = Object.freeze({ s: 'reading' });
/** What was read, by id: the theme of this page only and the account's are asked for side by side, so neither may take the
 *  other's place. An id goes with its entry in the list (followKept), so there are never more than the list has. */
const slots = new Map<string, { readonly at: number; theme: OwnTheme; from?: HomeDocument }>();
/** The document behind an own theme that was read to be drawn: its dashboard needs no second read (myDashboards.ts). */
export interface HomeDocument { readonly value: Normalized; readonly connections: OwnConnections; readonly everConnected: readonly string[] }
export const homeDocument = (id: string, at: number): HomeDocument | null => {
  const had = slots.get(id);
  return had?.at === at ? had.from ?? null : null;
};
const listeners = new Set<() => void>();
const tell = (): void => { for (const l of [...listeners]) l(); };
/** Told when the own theme that is on was read, or can no longer be drawn. */
export function onOwnTheme(l: () => void): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

const whyNot = (e: KeptEntry | undefined): OwnWhy | null => (!e ? 'missing' : e.gone !== null ? 'gone' : e.draft ? 'draft' : e.place !== 'home' ? 'place' : null);

/** The own theme `id` as it can be drawn now; asks for its document when it was not read yet, or changed since. While a
 *  newer version is read, the one before it is still the answer. */
export function ownTheme(id: string): OwnTheme {
  const k = hubThemes();
  if (!known(k)) return k.s === 'idle' ? READING : { s: 'no', why: 'failed' };
  const e = k.list?.entries.find((x) => x.id === id);
  const no = whyNot(e);
  if (no) return { s: 'no', why: no };
  const had = slots.get(id);
  if (had?.at === e!.at) return had.theme;
  const mine: NonNullable<typeof had> = { at: e!.at, theme: had?.theme.s === 'ready' ? had.theme : READING };
  slots.set(id, mine);
  void read(id).then(({ theme, from }) => {
    if (slots.get(id) !== mine) return;
    mine.theme = theme;
    mine.from = from;
    tell();
  });
  return mine.theme;
}
/** Resolves once `id` can be drawn or cannot, and after OWN_WAIT_MS in any case. */
export const OWN_WAIT_MS = 5000;
export function ownThemeRead(id: string): Promise<void> {
  return new Promise((done) => {
    const look = (): void => {
      if (ownTheme(id).s === 'reading') return;
      off();
      clearTimeout(late);
      done();
    };
    const off = onOwnTheme(look);
    const late = setTimeout(() => { off(); done(); }, OWN_WAIT_MS);
    look();
  });
}
async function read(id: string): Promise<{ theme: OwnTheme; from?: HomeDocument }> {
  const no = (why: OwnWhy): { theme: OwnTheme } => ({ theme: { s: 'no', why } });
  const o = await openTheme(id);
  if (!o.ok) return no(o.why === 'gone' ? 'missing' : o.why === 'broken' ? 'broken' : 'failed');
  try {
    const { documentOf, madeNewer } = await import('@kit/theme/v3/kept');
    if (o.newer || madeNewer(o.theme.document)) return no('newer');
    const r = documentOf(o.theme.document);
    return r.ok ? { theme: { s: 'ready', theme: shellThemeOf(r.value, false) }, from: { value: r.value, connections: o.theme.connections, everConnected: o.theme.everConnected } } : no('broken');
  } catch {
    return no('failed'); // the reader's code did not load
  }
}

/** Follows the vault's list: `changed` runs for each new state of it. A theme that was not reached is asked again. */
export function followKept(changed: () => void): () => void {
  const offs = [
    onHubThemes(() => {
      const { s, list, busy } = hubThemes();
      if (s === 'idle') slots.clear();
      for (const [id, { theme }] of slots) {
        const failed = theme.s === 'no' && theme.why === 'failed';
        if ((failed && !busy) || (list && !list.entries.some((e) => e.id === id))) slots.delete(id);
      }
      changed();
    }),
    onOwnTheme(changed),
  ];
  return () => {
    for (const off of offs) off();
    slots.clear();
  };
}
