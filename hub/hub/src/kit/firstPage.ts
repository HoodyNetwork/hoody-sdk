// The first page: where "/" leads, what the logo and the sign AI & Bots open, and where the addresses of the former page Home go.
// It is the overview of AI & Bots. Its id is still 'home': a person's own dashboards and designs, the menus of themes and the links of
// other pages know it by that id, so all of them lead to the overview without a change to what is stored.
import { useEffect } from 'react';
import { useGo } from './nav';
import type { PageManifest } from './page';
import { PLANS_PATH } from './plansAddress';

export const FIRST_PAGE = 'home';
/** The address it had as Home. */
const OLD = '/home';
/** Where a person without a server goes on to: what one can get. Without an anchor, so that the page opens at its top. */
export const PLANS = PLANS_PATH;

export function firstPage<P extends Pick<PageManifest, 'id' | 'nav'>>(pages: readonly P[]): P | undefined {
  return pages.find((p) => p.id === FIRST_PAGE) ?? pages.find((p) => p.nav) ?? pages[0];
}

/** An address of the former Home, which leads to the first page now. */
export const isOldHome = (pages: readonly Pick<PageManifest, 'path'>[], address: string): boolean => {
  const path = address.split(/[?#]/)[0]!;
  return (path === OLD || path.startsWith(`${OLD}/`)) && !pages.some((p) => p.path === OLD);
};

/** The id of the page an address belongs to: its first part, which is the page's id for every page but the first one. */
export const pageIdOf = (href: string): string => {
  const part = href.split(/[?#]/)[0]!.split('/')[1] ?? '';
  return part === '' || part === 'overview' ? FIRST_PAGE : part;
};

/** The Bots page. In a browser its bare address leads to the first page; `?view=all` is the table of all Bots, `?view=list` a phone's list
 *  of Bots and chats. The terminal shows its table at the bare address. */
export const BOTS = '/bots';
export const isBareBots = (at: { pathname: string; search: unknown; hash: string }): boolean =>
  at.pathname.replace(/\/+$/, '') === BOTS && at.hash === ''
  && Object.values((at.search ?? {}) as Record<string, unknown>).every((v) => v === undefined || v === null || v === '');

/** What such an address may still ask for: the setup of the first computer, the welcome, the arranging of the page, and the realm to show
 *  (shell/realmParam.shared.tsx answers it, a realm the person does not have too). */
const KEPT = ['setup', 'intro', 'customize'] as const;
const REALM = /^(?:all|[0-9a-f]{24})$/i;
export const keptOf = (search: Readonly<Record<string, unknown>>): string => {
  const kept = KEPT.filter((k) => String(search[k] ?? '') === '1').map((k) => `${k}=1`);
  const realm = search.open_realm;
  if (typeof realm === 'string' && REALM.test(realm)) kept.push(`open_realm=${realm}`);
  return kept.length > 0 ? `?${kept.join('&')}` : '';
};

// When "/" or an address of Home led to the first page, not a press on a link to it: only then may that page send the person on, and
// only while they still wait for it. An address that asks for the welcome or for arranging the page is about that page: it stays.
const WAIT_MS = 15_000;
let led = 0;
export const ledToFirst = (search: Readonly<Record<string, unknown>>): void => {
  led = ['intro', 'customize'].some((k) => String(search[k] ?? '') === '1') ? 0 : Date.now();
};

/** On the first page: a person who has no server, and only came to the Hub, goes on to the plans. `noServer` is undefined while that is
 *  not known; whoever pressed AI & Bots stays. Who counts as having none: pages/home/data.ts.
 *  `asked`: the address asks for the free server's claim, code or check (notices, Email, bookmarks), which stand on top of the plans. */
export function useLandOnPlans(noServer: boolean | undefined, asked = false): void {
  const go = useGo();
  useEffect(() => {
    if (noServer === undefined) return;
    const fresh = Date.now() - led < WAIT_MS;
    led = 0;
    if (noServer && (fresh || asked)) go(PLANS, { replace: true });
  }, [go, noServer, asked]);
}
