// The menu's area "Web addresses": every address once, in three groups. What needs a look stands first with its reason, then the own
// domains, then the free ones; each says the computer behind it, and its card the rest. The page hands the rows over
// (pages/domains/menuRows.ts), so the menu and the page say the same.
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { computerHref, computerSel } from '@core';
import { openOutside, PixelSign } from '@kit';
import { lazyPanel } from '@kit/lazyPanel';
import { useMedia } from '@kit/media';
import { quick } from '@kit/quick/ask';
import { useStrings } from '@kit/strings';
import type { ThingCardProps } from '@kit/thing/Thing';
import { loadsWith } from './areaPreload';
import { Square } from './AreasComputers';
import { useMake } from './AreasMake';
import { Few, PanelHead, RowsWait } from './AreasNew';
import type { MenuRow } from './AreasPlaces';
import { Group, Row, useMenu } from './AreasRow';
import { shownStateOf, useShellData, type ShellComputer } from './context';
import own from './areas.strings.en.json';
import s from './AreasMenu.module.css';

const ALL = '/domains';
const FREE = '/domains/addresses';
/** From this many addresses on there is a search. */
const MANY = 8;
/** So many of a group stand at first, the open one always among them; more in a high window. */
const FIRST = 3;
const FIRST_HIGH = 5;
const HIGH = '(min-height: 68.75em)'; // 1100 at the usual text size
const GROUPS = ['look', 'own', 'free'] as const;
/** What a group's title opens: the free addresses' own page, or the list with only these. */
const PAGE_OF = { look: ALL + '?answer=look', own: ALL + '?kind=own', free: FREE } as const;

/** What the page hands over. `says`: the row's second line. `reason`: why it needs a look, where its state does not say it. */
interface AddressRow extends Omit<MenuRow, 'computer'> {
  group: (typeof GROUPS)[number];
  /** The whole address, where `name` is its first word. */
  whole: string;
  /** The domain left out of `name`, which all free addresses share; '' where nothing is left out. */
  domain: string;
  says: string;
  /** Its state in the page's own word. */
  word: string;
  reason: string;
  kind: string;
  /** Until when an own domain is paid, and whether it renews. */
  paid: { label: string; value: string }[];
  /** It needs a look because its computer does not run. */
  asleep: boolean;
  computer: string | null;
  computerName: string;
  /** What opens there: "App on port 3000". */
  opens: string;
  /** Only while it can be opened. */
  url: string | null;
  visit: string;
  fix?: { label: string; href: string };
}

const TONE = { running: 'working', waiting: 'needs', failed: 'failed' } as const;

function useAddressCard() {
  const a = useStrings(own);
  return (r: AddressRow, on: ShellComputer | undefined): ThingCardProps => {
    const { url } = r;
    return {
      kind: 'address', name: r.whole, word: r.kind, line: r.reason || undefined, also: r.paid,
      state: { tone: r.state === 'running' || r.state === 'waiting' || r.state === 'failed' ? TONE[r.state] : 'rest', label: r.word },
      facts: [
        r.computerName ? { label: a('web.computer'), say: r.computerName, href: on && computerHref(computerSel(on)), value: <span className={s.cardComputer}>{on && <Square color={on.color} off={shownStateOf(on) !== 'running'} />}{r.computerName}</span> } : null,
        r.opens ? { label: a('web.opens'), value: r.opens } : null,
      ],
      actions: [
        ...(r.asleep && on && quick.has() ? [{ label: a(shownStateOf(on) === 'paused' ? 'web.resume' : 'web.start', { name: on.name }), sign: 'bolt' as const, onPress: () => quick.ask('start', [on.id]) }] : r.fix ? [{ label: r.fix.label, sign: 'sign' as const, href: r.fix.href }] : url ? [{ label: r.visit, sign: 'window' as const, onPress: () => { openOutside(url); } }] : []),
        ...(on ? [{ label: a('web.computer'), sign: 'computer' as const, href: computerHref(computerSel(on)) }] : []),
      ],
    };
  };
}

function Address({ row: r }: { row: AddressRow }) {
  const { computers } = useShellData();
  const card = useAddressCard();
  const on = computers.find((c) => c.id === r.computer);
  // The free addresses share their domain, which their title says; among those that need a look nothing says it, so the whole name stands.
  // A lamp only where it works or failed: the group's title has the one of those that need a look, and the line below the name says the rest.
  const state = r.state === 'running' || r.state === 'failed' ? r.state : undefined;
  return <Row id={'link/' + r.key} name={r.group === 'look' ? r.whole : r.name} sub={r.says} href={r.href} current={r.current} menu={r.menu} card={card(r, on)} state={state}
    face={on ? <Square color={on.color} off={shownStateOf(on) !== 'running'} /> : <PixelSign name="web" size={20} />} />;
}

function List({ rows, make }: { rows: readonly AddressRow[] | null; make: ReturnType<typeof useMake> }) {
  const a = useStrings(own);
  const { path, search } = useMenu();
  const high = useMedia(HIGH);
  const [query, setQuery] = useState('');
  const typed = query.trim().toLowerCase();
  const found = typed ? rows?.filter((r) => [r.whole, r.computerName, r.says].some((x) => x.toLowerCase().includes(typed))) : rows;
  // Where one is: an open address, else the group whose page it is, else the whole list. A group without rows has no title to mark,
  // so the whole list has the mark then; while the list is read, nobody can say which of them it will be.
  const at = path === FREE ? 'free' : path !== ALL ? undefined : search.answer === 'look' ? 'look' : search.kind === 'own' ? 'own' : undefined;
  const open = !!rows?.some((r) => r.current);
  const titled = !open && at && found?.some((r) => r.group === at) ? at : undefined;
  const onList = !open && !titled && (rows !== null || !at) && (path === ALL || path === FREE);
  return <>
    <PanelHead items={make} find={!!rows && rows.length >= MANY && { label: a('web.search'), value: query, onChange: setQuery }} />
    <Group none={rows && !rows.length ? a('noLinks') : typed && !found?.length ? a('web.none') : undefined}>
      <Row id="addresses" name={a('allAddresses')} tip={a('web.all.for')} href={ALL} face={<PixelSign name="web" size={20} />} count={rows?.length || undefined} current={onList} />
    </Group>
    {GROUPS.map((g) => {
      const mine = found?.filter((r) => r.group === g) ?? [];
      // A short name has no domain left out, and it can stand first.
      const domain = g === 'free' ? mine.find((r) => r.domain)?.domain : undefined;
      return mine.length > 0 && <Group key={g} title={a(`web.${g}`)} to={{ href: PAGE_OF[g], current: titled === g }} lamp={g === 'look'} note={domain ? '.' + domain : undefined}>
        <Few rows={mine} few={typed ? mine.length : g === 'look' || !high ? FIRST : FIRST_HIGH} open={(r) => !!r.current}>{(r) => <Address key={r.key} row={r} />}</Few>
      </Group>;
    })}
  </>;
}

const load = Object.values(import.meta.glob<{ useMenuRows(): readonly AddressRow[] | null }>('../pages/domains/menuRows.ts'))[0];
const Addresses = load && lazyPanel(async (): Promise<{ Addresses: (props: { make: ReturnType<typeof useMake> }) => ReactNode }> => {
  const { useMenuRows } = await load();
  return { Addresses: function Every({ make }) { return <List rows={useMenuRows()} make={make} />; } };
}, 'Addresses', { fallback: <RowsWait /> });
if (Addresses) loadsWith('web', Addresses.preload);

/** Domains can be bought here: the lowest price, or '' where none is known, and whether it is that of the first year only. */
export interface Buying { price: string; firstOnly: boolean }
const loadBuying = Object.values(import.meta.glob<{ useBuying(): Buying | null }>('../pages/domains/buying.ts'))[0];
const Read = loadBuying && lazy(async () => {
  const page = await loadBuying().catch(() => null);
  const useBuying = page?.useBuying ?? (() => null);
  return {
    default: function BuyingRead({ onBuying }: { onBuying: (buying: Buying | null) => void }) {
      const now = useBuying();
      const price = now?.price, firstOnly = !!now?.firstOnly;
      useEffect(() => { onBuying(price === undefined ? null : { price, firstOnly }); }, [price, firstOnly, onBuying]);
      return null;
    },
  };
});

/** Says whether domains can be bought here; draws nothing. Null: they cannot, or nobody knows yet. */
export const BuyingProbe = (p: { onBuying: (buying: Buying | null) => void }) => Read ? <Suspense fallback={null}><Read {...p} /></Suspense> : null;

export function WebThings() {
  const make = useMake('web');
  return Addresses ? <Addresses make={make} /> : <PanelHead items={make} />;
}
