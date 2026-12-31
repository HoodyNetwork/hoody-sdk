// What opens below a page's own row: its views, and the rows a page hands over itself (pages/<page>/menu.ts). Those are
// loaded, and read, only while that page is open.
import type { ReactNode } from 'react';
import { Link } from 'react-aria-components';
import { PixelSign, type MenuEntry, type PixelSignName } from '@kit';
import { lazyPanel } from '@kit/lazyPanel';
import { usePagesOf } from '@kit/pick/usePagesOf';
import { useStrings } from '@kit/strings';
import type { ThingCardProps } from '@kit/thing/Thing';
import { AI_SETTINGS, AUTOMATIONS, KNOWLEDGE } from './areas';
import { loadsWith } from './areaPreload';
import { Few, PanelHead, RowsWait } from './AreasNew';
import { Group, Part, Quiet, Row, useMenu, useOpenPage, type RowState } from './AreasRow';
import { useShellData } from './context';
import { usePageLink } from './pageLinks';
import { MenuComputer } from './rowActions/MenuComputer';
import own from './areas.strings.en.json';
import s from './AreasMenu.module.css';

/** At most this many places stand below a page; the last line then leads to all of them. */
const PLACES_MAX = 8;

/** One row a page hands to the menu, from `useMenuRows()` in its menu.ts. */
export interface MenuRow {
  readonly key: string;
  readonly name: string;
  readonly href: string;
  readonly current?: boolean;
  readonly state?: RowState | 'waiting';
  readonly count?: number;
  readonly sign?: PixelSignName;
  readonly tip?: string;
  /** The name of the computer it is on, to group by. */
  readonly computer?: string;
  /** What it does now, in words. */
  readonly words?: string;
  /** What one can do with it, as its page has it: the row's three dots. */
  readonly menu?: MenuEntry[];
}
type Read = () => readonly MenuRow[] | null;
interface PageMenu { useBrowserCount?: () => number; useMenuRows?: Read; useBrowserRows?: Read; useNotificationRows?: Read }

interface At { path: string; search: Readonly<Record<string, string>> }
type Word = Exclude<keyof typeof own, `${string}_${'one' | 'other'}`>;
interface View { word: Word; sign: PixelSignName; href: string; on: (at: At) => boolean }

const under = (path: string) => (now: At) => now.path === path || now.path.startsWith(path + '/');

/** Only views the page does not show itself. A page with its own tabs (Domains, Account, Billing, Keys, the Guide) is one row. */
const VIEWS: Readonly<Record<string, readonly View[]>> = {
  programs: [{ word: 'apps', sign: 'hub', href: '/programs?tab=apps', on: ({ path, search }) => path === '/programs' && search.tab === 'apps' }],
  vms: [
    { word: 'vm.images', sign: 'disk', href: '/vms?view=images', on: ({ path, search }) => path === '/vms' && search.view === 'images' },
  ],
  [AUTOMATIONS]: [
    { word: 'auto.runs', sign: 'list', href: '/ai/auto/workflows?view=runs', on: (now) => under('/ai/auto/workflows')(now) && now.search.view === 'runs' },
    { word: 'auto.loops', sign: 'loop', href: '/ai/auto/loops', on: under('/ai/auto/loops') },
  ],
  [KNOWLEDGE]: [
    { word: 'know.skills', sign: 'skills', href: '/ai/knowledge/skills', on: under('/ai/knowledge/skills') },
    { word: 'know.instructions', sign: 'instructions', href: '/ai/knowledge/instructions', on: under('/ai/knowledge/instructions') },
    { word: 'know.memory', sign: 'memory', href: '/ai/knowledge/memory', on: under('/ai/knowledge/memory') },
  ],
  [AI_SETTINGS]: [
    { word: 'ai.models', sign: 'key', href: '/ai/models', on: under('/ai/models') },
    { word: 'ai.connections', sign: 'plug', href: '/ai/connections', on: under('/ai/connections') },
    { word: 'ai.rules', sign: 'shield', href: '/ai/rules', on: under('/ai/rules') },
  ],
};

const handed = new Map(Object.entries(import.meta.glob<PageMenu>('../pages/*/menu.ts')).map(([file, load]) => [file.split('/')[2] ?? '', load] as const));
const drawn = new Map<string, (props: { all: string }) => ReactNode>();
/** The rows a page hands over. One component per page, kept, so an update never starts its reads again. */
function rowsOf(id: string) {
  const known = drawn.get(id);
  if (known) return known;
  const load = handed.get(id);
  if (!load) return undefined;
  const Rows = lazyPanel(async (): Promise<{ Handed: (props: { all: string }) => ReactNode }> => {
    const page = await load();
    const useRows = page.useMenuRows ?? page.useBrowserRows ?? page.useNotificationRows;
    if (!useRows) return { Handed: () => <Views id={id} /> };
    return { Handed: function Handed({ all }: { all: string }): ReactNode {
      const a = useStrings(own);
      const rows = useRows() ?? [];
      return <>
        {firstOf(rows, (r) => !!r.current).map((r) => r.menu ? <Row key={r.key} id={id + '/' + r.key} name={r.name} href={r.href} current={r.current} tip={r.tip} count={r.count} menu={r.menu}
          face={r.sign && <PixelSign name={r.sign} size={16} />} state={r.state === 'waiting' ? 'waits' : r.state} /> : <Part key={r.key} sign={r.sign} name={r.name} href={r.href} current={r.current} tip={r.tip} count={r.count}
          dot={r.state === 'waiting' ? 'waits' : r.state} />)}
        {rows.length > PLACES_MAX && <Quiet icon="dots" name={a('all')} href={all} />}
      </>;
    } };
  }, 'Handed');
  drawn.set(id, Rows);
  return Rows;
}

/** The first few, the open one always among them. */
function firstOf<T>(rows: readonly T[], open: (row: T) => boolean): T[] {
  const few = rows.slice(0, PLACES_MAX);
  const i = rows.findIndex(open);
  if (i >= PLACES_MAX) few[PLACES_MAX - 1] = rows[i] as T;
  return few;
}

/** `apps`: Apps has a page and a row of its own, so it is no view of Programs. */
const viewsOf = (id: string, apps?: boolean): readonly View[] => (VIEWS[id] ?? []).filter((v) => !apps || v.word !== 'apps');

function Views({ id, apps }: { id: string; apps?: boolean }) {
  const a = useStrings(own);
  const { path, search } = useMenu();
  const views = viewsOf(id, apps);
  const now: At = { path, search };
  const open = (v: View) => v.on(now) && path.startsWith(v.href.split(/[?#]/)[0] ?? '');
  return <>
    {firstOf(views, open).map((v) => <Part key={v.href} sign={v.sign} name={a(v.word)} tip={a(`for.${v.word}` as 'for.apps')} href={v.href} current={open(v)} />)}
    {views.length > PLACES_MAX && <Quiet icon="dots" name={a('all')} href={'/' + id} />}
  </>;
}

/** What stands below page `id`, or null: then its row has no arrow. */
export function placesOf(id: string, open: boolean, all: string, apps = false): ReactNode {
  // What Browsers and Domains hand over stands in a list of its own, never below their row.
  const Rows = open && id !== 'browsers' && id !== 'domains' ? rowsOf(id) : undefined;
  if (Rows) return <Rows all={all} />;
  return viewsOf(id, apps).length ? <Views id={id} apps={apps} /> : null;
}

/** The browsers under "All browsers", by computer once they are on more than one. The page hands them over; read only while this panel is open. */
const BrowserRows = (() => {
  const load = handed.get('browsers');
  return load && lazyPanel(async (): Promise<{ Browsers: (props: { current: boolean }) => ReactNode }> => {
    const page = await load();
    const useRows = page.useBrowserRows;
    if (!useRows) return { Browsers: ({ current }) => <Group><AllBrowsers current={current} /></Group> };
    const useCount = page.useBrowserCount ?? (() => undefined);
    return { Browsers: function Browsers({ current }: { current: boolean }): ReactNode {
      const count = useCount();
      const a = useStrings(own);
      const { computers, computerId } = useShellData();
      const rows = useRows();
      const pages = usePagesOf();
      const wordOf = (r: MenuRow) => r.words ?? (r.state && a(r.state === 'waiting' ? 'browserWaits' : r.state === 'stopped' ? 'browserOff' : 'browserRuns'));
      const cardOf = (r: MenuRow): ThingCardProps => {
        const label = wordOf(r);
        return { kind: 'program', name: r.name, word: a('browser'), ...(label ? { state: { tone: r.state === 'waiting' ? 'needs' as const : r.state === 'failed' ? 'failed' as const : r.state === 'running' ? 'working' as const : 'rest' as const, label } } : {}),
          // A stopped one is named by its address already.
          line: r.tip === r.name ? undefined : r.tip, facts: [r.computer ? { label: a('web.computer'), value: r.computer, href: pages.computer({ name: r.computer }) } : null] };
      };
      // One sign on every row says nothing: only a row with a sign of its own shows one. `at`: the computer, where no head says it.
      const row = (r: MenuRow, at?: string) => <Row key={r.key} id={'browser/' + r.key} name={r.name} sub={at} href={r.href} menu={r.menu} current={r.current} card={cardOf(r)}
        face={r.sign && <PixelSign name={r.sign} size={20} />} state={r.state === 'waiting' ? 'waits' : r.state} word={wordOf(r)} />;
      const title = <AllBrowsers current={current} count={count} />;
      if (!rows?.length) return <Group none={rows && a('noBrowsers')}>{title}</Group>;
      const names = [...new Set(rows.map((r) => r.computer))];
      const on = names.flatMap((name) => { const c = computers.find((x) => x.name === name); return c ? [c] : []; });
      if (on.length < 2 || rows.some((r) => !on.some((c) => c.name === r.computer))) {
        return <Group>{title}<Few rows={rows} open={(r) => !!r.current}>{(r) => row(r, names.length > 1 && r.state !== 'stopped' /* its name says the computer */ ? r.computer : undefined)}</Few></Group>;
      }
      // The chosen computer stands open, the others wait folded; what the person folds or opens stays so.
      const chosen = on.some((c) => c.id === computerId) ? computerId : on[0]?.id;
      return <><Group beside>{title}</Group><div className={s.tree} data-places="">{on.map((c) => {
        const mine = rows.filter((r) => r.computer === c.name);
        return <MenuComputer key={c.id} page="menu.browsers" computer={c} first={c.id === chosen} count={String(mine.filter((r) => r.state !== 'stopped').length) /* as in "All browsers": those that run */} holds={mine.find((r) => r.current)?.key} asList>{mine.map((r) => row(r))}</MenuComputer>;
      })}</div></>;
    } };
  }, 'Browsers', { fallback: <BrowsersWait /> });
})();
if (BrowserRows) loadsWith('browsers', BrowserRows.preload);
function BrowsersWait() {
  const { path, search } = useMenu();
  return <><Group><AllBrowsers current={path === '/browsers' && !search.sel} /></Group><RowsWait /></>;
}
function AllBrowsers({ current, count }: { current: boolean; count?: number }) {
  const a = useStrings(own);
  return <Row id="browsers" name={a('allBrowsers')} tip={a('for.browsers')} href="/browsers" face={<PixelSign name="window" size={20} />} count={count} current={current} pin />;
}
export function BrowserThings({ current }: { current: boolean }) {
  const a = useStrings(own);
  const menu = useMenu();
  const vault = usePageLink('vault');
  return <>
    <PanelHead items={[{ id: 'browser', label: a('newBrowser'), href: '/browsers?win=start' }]} />
    {BrowserRows ? <BrowserRows current={current} /> : <Group><AllBrowsers current={current} /></Group>}
    {vault && <p className={s.elsewhere}>{a('savedPassword')} <Link href={vault.href} data-row="" onPress={(e) => menu.go(vault.href, e)}>{a('passwords')}</Link></p>}
  </>;
}

/** Opens the row of the page that is open. */
export function OpensHere({ id }: { id: string | undefined }) {
  useOpenPage(id);
  return null;
}
