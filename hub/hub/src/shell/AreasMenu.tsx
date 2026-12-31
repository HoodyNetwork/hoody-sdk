// The left menu with areas: a strip of signs with their names, and beside it the panel of one area. A panel begins with
// the person's own things, which open in place, and its pages stand below them. Folded, only the strip stays and a panel
// lies over the page. On a phone the strip and the panel slide in together.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode, type RefObject } from 'react';
import { Button, Link, type PressEvent } from 'react-aria-components';
import { computerHandle, computerHref, computerSel, useCan } from '@core';
import { PixelSign, useCopyEntry, type PixelSignName } from '@kit';
import { PointSign } from '@kit/PointSign';
import { Lamp } from '@kit/chat/Lamp';
import { cx, IconButton } from '@kit/controls/Button';
import { BrandMark } from '@kit/data/BrandMark';
import { firstPage } from '@kit/firstPage';
import { Icon } from '@kit/icons';
import { useKeyshortcuts } from '@kit/keyshortcuts';
import { hubLanguage } from '@kit/lang';
import { usePathname, useSearch } from '@kit/nav';
import { Tooltip } from '@kit/overlays/Popover';
import { openMarks } from '@kit/openMarks';
import type { NavCount, PageManifest } from '@kit/page';
import { RealmSign } from '@kit/RealmSign';
import { makeT, useStrings } from '@kit/strings';
import { ComputerHover } from '@kit/controls/ComputerHover';
import { BotHover, MailboxHover } from '@kit/thing/Hovers';
import { ThingHover } from '@kit/thing/Thing';
import { useRealmThing } from '@kit/thing/realmThing';
import { AGENTS, AI_SETTINGS, ALL_TOOLS, AREAS, AUTOMATIONS, areaOf, BOARD_TOO, inTable, KNOWLEDGE, NOTICE_SETTINGS, ONE_ADDRESS_LIST, PINS_MAX, SERVERS, standsAlone, TODOS, TOUR, type Area, type AreaId } from './areas';
import { pickArea, usePickedArea } from './areaHere';
import { areaOfAddress, useAreaLinks } from './areaLinks';
import { KeptPlace, useKeptPanels } from './keptPanels';
import { AppsArea } from './AreasApps';
import { ComputersArea, Square } from './AreasComputers';
import { useHeldPage } from './computerPlaces/heldPage';
import { EmailArea, useBoxes } from './AreasEmail';
import { FilesArea } from './AreasFiles';
import { NotesArea } from './AreasNotes';
import { BrowserThings, OpensHere, placesOf } from './AreasPlaces';
import { Group, MenuProvider, NamedParts, Quiet, Row, useMenu, useOpenHere, type MenuContext, type MenuPins } from './AreasRow';
import { pressedIn, useComputerProgram } from './openedFrom';
import { HAS_SSH_WINDOW } from './rowActions/RowActions';
import { PaysReader, usePlansFilled } from './plansPaid';
import { OWN_SERVERS, usePlansOpen } from './serversOpen';
import { SshServers } from './SshServers';
import { PanelHead } from './AreasNew';
import { useMake } from './AreasMake';
import { AreaLink, BoardLink, PlansTile, useAreaMarks, useHereArea, type Mark } from './AreasStrip';
import { BuyingProbe, WebThings, type Buying } from './AreasWeb';
import { WorkThings } from './AreasWork';
import { bellAtLeast, bellCount, countText, useShellData } from './context';
import { NavCountProbe } from './navCount';
import { FrameStatus } from './FrameStatus';
import { menuNeeds, useTooLow } from './menuRoom';
import { botHref, useMenuBots } from './menuWork';
import { pageSign } from './nav';
import { labelText, type DrawnGroup } from './navDoc';
import { usePageLink } from './pageLinks';
import { useShellPrefs } from './prefs';
import { openShortcutsSheet } from './shortcutsOpen';
import type { SidebarProps } from './Sidebar';
import { PersonMenu } from './account/PersonMenu';
import { useRealmActions } from './Switchers';
import own from './areas.strings.en.json';
import strings from './strings.en.json';
import '@kit/layouts/menuRows.css';
import s from './AreasMenu.module.css';

const ROW_MARKS = [
  { box: '[data-menu-row]', open: '[aria-expanded="true"][aria-haspopup]', mark: 'data-menu-open' },
  { box: '[data-menu-row]', open: '[data-focus-visible]', mark: 'data-key-within' },
  { box: '[data-menu-row]', open: '[data-pick] [data-focus-visible]', mark: 'data-pick-keys' },
];
const toolWords: Record<string, string> = strings;
const SIGNS: Readonly<Record<string, PixelSignName>> = {
  ...pageSign, ai: 'ai', browsers: 'window', domains: 'sign',
};

/** To-dos is a view of the AI page, so its count has a reader of its own (pages/ai/menu/todoCount.ts), read as a page's is. */
const readTodos = Object.values(import.meta.glob<{ default: () => NavCount | null }>('../pages/ai/menu/todoCount.ts'))[0];
const TODOS_COUNTED = readTodos && ({ id: TODOS, navCount: { load: readTodos } } as unknown as PageManifest);

export interface AreasMenuProps extends SidebarProps {
  groups: readonly DrawnGroup[];
  probes: ReactNode;
  owner: string;
  serverHref: string | undefined;
  isPage: (page: PageManifest) => boolean;
  press: (href: string, event: PressEvent) => void;
  /** The address pressed a moment ago, until its page is the open one. */
  pressed: string | undefined;
}

/** A page of the menu, or a view of one. */
interface Entry {
  id: string;
  name: string;
  href: string;
  sign: PixelSignName;
  page?: PageManifest;
  tip?: string;
  tag?: string;
  current: boolean;
  mark?: Mark;
  /** A plain count of the page's things: said in the tooltip, never an alert. */
  counted?: { n: number; tip: string; lines: string[] };
}

/** What runs, as far as the lists already read say. They cannot say that nothing does, so without a row there is no group. */
/** A pinned mailbox. Its page knows it by its id, so the link waits for the list. */
function MailPin({ address, children }: { address: string; children: (href: string) => ReactNode }) {
  const box = useBoxes()?.find((b) => b.address === address);
  return <MailboxHover box={{ id: box?.id, address, unread: box?.inbox, held: box?.held }}>{children('/mail' + (box ? '?mb=' + encodeURIComponent(box.id) : ''))}</MailboxHover>;
}
/** A pinned computer, Bot or mailbox has its card, a pinned page its name. */
function Pin({ pin: p, plain, tile }: { pin: PinFace; /** The menu lies over the page: no name beside it. */ plain: boolean; tile: (p: PinFace, href: string) => ReactElement }) {
  if (p.mail) return <MailPin address={p.mail}>{(href) => tile(p, href)}</MailPin>;
  const key = p.id.slice(p.id.indexOf('/') + 1);
  const drawn = tile(p, p.href);
  if (p.id.startsWith('computer/')) return <ComputerHover id={key} name={p.name}>{drawn}</ComputerHover>;
  if (p.id.startsWith('bot/')) return <BotHover bot={key}>{drawn}</BotHover>;
  return <Tooltip content={p.name} placement="end" isDisabled={plain}>{drawn}</Tooltip>;
}

/** The person and their realms. */
function AccountNew() {
  return <PanelHead items={useMake('account')} />;
}
function AccountThings() {
  const a = useStrings(own);
  const t = useStrings(strings);
  const data = useShellData();
  const { create, rename, limit } = useRealmActions();
  const { follow, path } = useMenu();
  const thing = useRealmThing();
  const copyEntry = useCopyEntry();
  const making = path === '/realms/new';
  // Open until the person opens another row: what stands under it says best what a realm is.
  useOpenHere(making ? 'realms' : undefined, 'realms');
  const realm = ({ id, name, color }: (typeof data.realms)[number]) => (
    <Row key={id} id={'realm/' + id} name={name} checked={data.realmId === id && !making} face={<RealmSign color={color} size={16} />}
      card={thing(id) ?? { kind: 'realm', name }} menu={[...(rename ? [{ id: 'rename', label: a('renameRealm'), onAction: () => { follow(); rename(id); } }] : []), ...copyEntry([{ kind: 'realmId', value: id, field: 'id' }, { kind: 'realmName', value: name, field: 'name' }])]}
      onPress={() => { data.setRealm?.(id); follow(); }} />
  );
  return <>
    <Group><li className={s.person}><PersonMenu place="foot" onOpenShortcuts={openShortcutsSheet} /></li></Group>
    {data.realms.length > 0 && (
      <Group>
        <Row id="realms" name={a('realms')} tip={a('realms.tip')} face={<PixelSign name="office" size={20} />}>
          {data.setRealm && <Row id="realm/all" name={t('top.realmAll')} checked={data.realmId === 'all' && !making} tip={a('realms.tip')} face={<RealmSign size={16} />} onPress={() => { data.setRealm?.('all'); follow(); }} />}
          {data.realms.map(realm)}
          {create && !limit.reached && <Quiet name={a('newRealm')} href={create} current={making} />}
        </Row>
      </Group>
    )}
  </>;
}

interface PinFace { id: string; name: string; href: string; face: ReactNode; /** The face has colors of its own in every look. */ ownColors?: boolean; mail?: string }
/** The pinned pages and things that are there now, in the order they were pinned. */
function usePinFaces(pinned: readonly string[], entries: ReadonlyMap<string, Entry>): PinFace[] {
  const data = useShellData();
  const bots = useMenuBots();
  const botsPage = usePageLink('bots');
  return pinned.flatMap((id): PinFace[] => {
    const e = entries.get(id);
    if (e) return [{ id, name: e.name, href: e.href, face: <PixelSign name={e.sign} size={24} /> }];
    const [kind, key] = [id.slice(0, id.indexOf('/')), id.slice(id.indexOf('/') + 1)];
    if (kind === 'bot' && botsPage) {
      const b = bots.find((x) => x.key === key);
      return b ? [{ id, name: b.name, href: botHref(botsPage.href, b.key, b.realm, data.realmId), face: <PixelSign name="bot" size={24} /> }] : [];
    }
    if (kind === 'computer') {
      const c = data.computers.find((x) => x.id === key);
      return c ? [{ id, name: c.name, href: computerHref(computerSel(c)), ownColors: true, face: <Square color={c.color} pinned /> }] : [];
    }
    if (kind === 'mail' && entries.has('mail')) return [{ id, name: key, href: '/mail', mail: key, face: <PixelSign name="mail" size={24} /> }];
    return [];
  });
}

/** A page may draw its own list in the panel (Notes): the menu's rows then stand hidden and cannot take the focus. */
const drawn = (el: HTMLElement) => typeof el.checkVisibility !== 'function' || el.checkVisibility();

/** Opens the menu of the row `at` stands in, as its three dots do. False: the row has none. A row whose link has a card of its own
 *  around it (kit/thing) says with `data-line` which element holds both, the link and the dots. */
function openMore(at: Element): boolean {
  const line = at.closest('[data-line]') ?? at.closest('[data-row], [data-arrow], [data-more]')?.parentElement;
  const dots = line?.querySelector<HTMLElement>(':scope > [data-more] button');
  dots?.click();
  return !!dots;
}

/** Up, Down, Home and End go through a column; Right and Left go between the strip and the panel and open or close a row;
 *  "." opens or closes it too, "p" pins it, Enter opens an area, Alt with a number too. `peek`: folded, Right brings the panel. */
function onKeys(nav: HTMLElement, event: KeyboardEvent<HTMLElement> | globalThis.KeyboardEvent, peek?: (id: AreaId) => void) {
  if (event.altKey && !event.ctrlKey && !event.metaKey && /^Digit[1-9]$/.test(event.code)) {
    const area = AREAS[Number(event.code.slice(5)) - 1];
    event.preventDefault();
    if (area) nav.querySelector<HTMLElement>(`[data-column="strip"] [data-area="${area.id}"]`)?.click();
    return;
  }
  const at = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[data-row], [data-arrow]') : null;
  if (at && (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey))) {
    if (openMore(at)) event.preventDefault();
    return;
  }
  if (!at || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  const rtl = getComputedStyle(at).direction === 'rtl';
  const into = rtl ? 'ArrowLeft' : 'ArrowRight';
  const out = rtl ? 'ArrowRight' : 'ArrowLeft';
  const column = at.closest('[data-column]');
  const rows = [...(column?.querySelectorAll<HTMLElement>('[data-row]') ?? [])].filter(drawn);
  const row = at.matches('[data-row]') ? at : at.parentElement?.querySelector<HTMLElement>('[data-row]');
  const i = row ? rows.indexOf(row) : -1;
  const go = (el: HTMLElement | null | undefined) => { event.preventDefault(); el?.focus(); };
  const toStrip = () => go(nav.querySelector<HTMLElement>('[data-column="strip"] [data-shown]'));
  switch (event.key) {
    case 'ArrowDown': return go(rows[i + 1]);
    case 'ArrowUp': return go(rows[i - 1]);
    case 'Home': return go(rows[0]);
    case 'End': return go(rows.at(-1));
  }
  if (column?.getAttribute('data-column') === 'strip') {
    if (event.key !== into || !at.hasAttribute('data-area')) return;
    event.preventDefault();
    peek?.(at.getAttribute('data-area') as AreaId);
    // A panel just opened may still load its rows: focus goes in with the first one, unless it went elsewhere meanwhile.
    // Right after Enter the sign is marked and its list still on the way: the one in sight is about to go, and the focus would go with it.
    let tries = 60;
    const comes = () => at.matches('a[aria-current]:not([data-shown])') && !standsAlone(at.getAttribute('data-area') as AreaId);
    const enter = () => {
      if (document.activeElement !== at) return;
      if (comes() && tries-- > 0) { requestAnimationFrame(enter); return; }
      const there = [...nav.querySelectorAll<HTMLElement>('[data-column="panel"] [data-row]')].filter(drawn);
      const first = there.find((x) => x.getAttribute('aria-current') === 'page') ?? there[0];
      if (first) first.focus();
      else if (tries--) requestAnimationFrame(enter);
    };
    requestAnimationFrame(enter);
    return;
  }
  const line = row?.parentElement;
  const arrow = line?.querySelector<HTMLElement>('[data-arrow]');
  const open = arrow?.getAttribute('aria-expanded') === 'true';
  if (event.key === 'p') {
    const pin = line?.querySelector<HTMLElement>('[data-pin]');
    if (pin) { event.preventDefault(); pin.click(); }
  } else if (arrow && (event.key === '.' || event.key === (open ? out : into))) {
    event.preventDefault();
    arrow.click();
    row?.focus();
  } else if (event.key === out) {
    // From a part to its thing, from there to the head of its group (a server), from there to the strip.
    const parent = row?.closest('ul')?.closest('li, [data-headed]')?.querySelector<HTMLElement>('[data-row]');
    if (parent && parent !== row) go(parent); else toStrip();
  }
}

/** Fades the panel's edges only where more of it lies beyond them. */
function useEdges() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const edges = () => {
      box.toggleAttribute('data-above', box.scrollTop > 1);
      box.toggleAttribute('data-below', box.scrollTop + box.clientHeight < box.scrollHeight - 1);
    };
    box.addEventListener('scroll', edges, { passive: true });
    // The observer calls once by itself, after the browser has laid the page out: to measure here would lay it out at every draw.
    const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(edges);
    if (!size) edges();
    size?.observe(box);
    for (const child of box.children) size?.observe(child);
    return () => {
      box.removeEventListener('scroll', edges);
      size?.disconnect();
    };
  });
  return ref;
}

const SETTLES_MS = 3000;
/** Another row is the open one: it comes into view, however late it is drawn, and stays there while the rows around it load. Whoever
 *  points, scrolls, presses or types in the list after that is left alone. Under a mouse nothing scrolls, or its press would land on
 *  another row: then the open row comes into view once the mouse has left. Another `address` counts as another open row, so whoever
 *  comes back to the one that was open before finds it in view again. */
function useOpenRowInView(ref: RefObject<HTMLDivElement | null>, place: string, address: string, all: string) {
  // The whole address, with every parameter: where the person last pressed counts only while they are still there.
  const whole = useRef(all);
  useLayoutEffect(() => { whole.current = all; }, [all]);
  const again = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    // A touch screen keeps the last tapped thing "hovered", so afterwards only what a mouse does counts.
    let mouse = window.matchMedia?.('(hover: none)')?.matches !== true && box.matches(':hover');
    let open: string | null = null;
    let since = 0; // when it came into view; 0: not yet
    let done = false;
    let at = '';
    const leave = () => { done = true; at = whole.current; };
    const look = () => {
      // A list that stands out of sight has its own open row.
      const row = [...box.querySelectorAll<HTMLElement>('[data-row][aria-current="page"]')].find(drawn);
      if (!row) return;
      const now = row.getAttribute('href') ?? row.textContent;
      // The mark can change its row on the same page (a computer is closed under its marked part): whoever pressed is left alone then.
      if (now !== open) { if (open === null || at !== whole.current) done = false; open = now; since = 0; }
      if (done || mouse || (since && Date.now() - since > SETTLES_MS)) return;
      row.scrollIntoView?.({ block: 'nearest' });
      since ||= Date.now();
    };
    // Just before the next picture, once for all that changed until then: to look has the browser lay the page out, and in the middle
    // of a press, with the new page still to come, that was 0.1 s for nothing.
    let frame = 0;
    const soon = () => { frame ||= requestAnimationFrame(() => { frame = 0; look(); }); };
    const pointer = (e: PointerEvent) => { mouse = e.pointerType === 'mouse'; if (mouse && since) leave(); };
    const left = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; mouse = false; if (!since) soon(); };
    const late = new MutationObserver(soon);
    late.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-current'] });
    box.addEventListener('pointerenter', pointer);
    box.addEventListener('pointermove', pointer, { passive: true });
    box.addEventListener('pointerleave', left);
    const by = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;
    for (const x of by) box.addEventListener(x, leave, { passive: true });
    soon();
    again.current = () => { open = null; soon(); };
    return () => {
      again.current = undefined;
      cancelAnimationFrame(frame);
      late.disconnect();
      box.removeEventListener('pointerenter', pointer);
      box.removeEventListener('pointermove', pointer);
      box.removeEventListener('pointerleave', left);
      for (const x of by) box.removeEventListener(x, leave);
    };
  }, [ref, place]);
  useEffect(() => again.current?.(), [address]);
}

export function AreasMenu({ pages, groups, probes, owner, serverHref, isPage, press, pressed,
  className, drawer, collapsed, railOnly, onToggleCollapsed, handle, onNavigate, onDismiss }: AreasMenuProps) {
  const t = useStrings(strings);
  const a = useStrings(own);
  const data = useShellData();
  const prefs = useShellPrefs();
  const path = usePathname();
  const search = useSearch();
  const { page: marks, area: areaMarks, totals, notes, probes: ownProbes } = useAreaMarks(pages);
  const rail = collapsed && !drawer;
  const open1 = useHereArea(pages);
  const hrefOf = useAreaLinks(pages, open1);
  // A press counts at once on the sign, while its page is still on the way. The panel follows with the address, a moment later: drawing
  // another area's lists takes long, and with them the sign would be marked only when they are there too (pressFirst.ts).
  const aim = useRef<{ href: string; area: AreaId } | null>(null);
  const aimed = (pressed && (aim.current?.href === pressed ? aim.current.area : areaOfAddress(pages, pressed))) || open1;
  const here = open1;
  // Folded, the menu of an area comes over the page while the pointer rests on its sign.
  const [peek, setPeek] = useState<AreaId | null>(null);
  const later = useRef<ReturnType<typeof setTimeout>>(undefined);
  const soon = (id: AreaId | null, ms: number) => { clearTimeout(later.current); later.current = setTimeout(() => setPeek(id), ms); };
  const unpeek = () => { clearTimeout(later.current); setPeek(null); };
  useEffect(() => () => clearTimeout(later.current), []);
  const picked = usePickedArea();
  // The Board's area has no list of its own. Until its page is there the last one stays; a phone's menu opens at AI & Bots then.
  const alone = standsAlone(open1);
  const last = useRef<AreaId | null>(null);
  useEffect(() => { if (!alone) last.current = open1; }, [alone, open1]);
  const listed = !alone ? open1 : (!drawer && last.current) || 'work';
  const shown = (rail && peek) || (drawer && picked) || (here === 'board' ? listed : here);
  const peeks = (id: AreaId) => !standsAlone(id);
  // A list that is about to go stands as it is until then: its open row and the places under it follow the address, not the press.
  const isOpen = (page: PageManifest) => (aimed === shown || page.id === 'board' ? isPage(page)
    : path === page.path || path.startsWith(`${page.path}/`) || (page.id === 'home' && (path === '' || path === '/')));
  const area = AREAS.find((x) => x.id === shown) as Area;
  const panel = !rail || peek !== null;
  const nav = useRef<HTMLElement>(null);
  const edges = useEdges();
  const [toolsAt, setToolsAt] = useState<HTMLElement | null>(null);
  const [rowAt, setRow] = useState<HTMLElement | null>(null);
  const [todosWait, setTodosWait] = useState<number | null>(null);
  useOpenRowInView(edges, `${shown} ${panel}`, `${path} ${search.sel ?? ''}`, path + JSON.stringify(search));
  const kept = useKeptPanels(shown, toolsAt, rowAt);
  const foldKey = useKeyshortcuts<HTMLButtonElement>('[');
  const foldLabel = t(rail ? 'nav.expand' : 'nav.collapse');

  // What a row shows of its tools while its menu is open or the keyboard is in it (AreasMenu.module.css).
  useLayoutEffect(() => (nav.current ? openMarks(nav.current, ROW_MARKS, ['aria-expanded', 'data-focus-visible']) : undefined), []);
  // A list that the page draws in the panel (Notes) is the page's for React: its keys do not come to the nav's own handler.
  useEffect(() => {
    const keys = (event: globalThis.KeyboardEvent) => {
      const menu = nav.current;
      if (menu && !event.defaultPrevented && event.target instanceof Element && menu.querySelector('[data-column="panel"]')?.contains(event.target)) onKeys(menu, event);
    };
    document.addEventListener('keydown', keys);
    return () => document.removeEventListener('keydown', keys);
  }, []);
  useEffect(() => { clearTimeout(later.current); setPeek(null); }, [path, rail]);
  // On a phone an entry of a row's three dots that leads to a page puts the menu away, as the row itself does. Only right after
  // such a press: a page that changes its own address closes nothing.
  const chose = useRef(0);
  useEffect(() => {
    if (!drawer) return;
    const press = (e: Event) => { if (e.target instanceof Element && e.target.closest('[role="menuitem"]')) chose.current = Date.now(); };
    document.addEventListener('pointerdown', press, true);
    document.addEventListener('keydown', press, true);
    return () => {
      chose.current = 0; // at rest (regions.tsx useDrawerRests): opened next, the menu does not take that press for one of now
      document.removeEventListener('pointerdown', press, true);
      document.removeEventListener('keydown', press, true);
    };
  }, [drawer]);
  const where = path + JSON.stringify(search);
  useEffect(() => {
    if (!drawer || Date.now() - chose.current > 2000) return;
    chose.current = 0;
    onNavigate();
  }, [where]); // eslint-disable-line react-hooks/exhaustive-deps -- only when the address changes
  // Folded, the panel lies over the page: a press outside, Escape or the pointer leaving puts it away.
  const over = rail && panel;
  useEffect(() => {
    if (!over) return;
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Element && !nav.current?.contains(e.target) && !e.target.closest('[role="menu"], [role="dialog"], [data-hub-overlay], [data-hover-card]')) setPeek(null);
    };
    const escape = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[role="menu"], [aria-modal="true"]')) return;
      const back = nav.current?.querySelector<HTMLElement>('[data-column="strip"] [data-shown]');
      setPeek(null);
      back?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [over]);

  const follow = () => { pressedIn(shown); unpeek(); onNavigate(); };
  const goTo = (area: AreaId): AreasMenuProps['press'] => (href, event) => {
    // Another tab or window: nothing changes here.
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    aim.current = { href, area };
    pressedIn(area);
    unpeek();
    press(href, event);
  };
  const go = goTo(shown);

  const byId = useMemo(() => new Map(pages.map((p) => [p.id, p])), [pages]);
  const entries = new Map<string, Entry>();
  const [buying, setBuying] = useState<Buying | null>(null);
  const program = useComputerProgram(path);
  const known = program && data.computers.some((c) => computerHandle(c) === program.handle);
  const plansOpen = usePlansOpen();
  const plansFilled = usePlansFilled();
  // A sign-in with a limited key can buy nothing: it has no way to Plans here, and nothing asks who pays.
  const plansHref = useCan('account') ? serverHref : undefined;
  const ownServers = path === OWN_SERVERS;
  const held = useHeldPage();
  for (const p of pages) {
    if (!p.nav || p.id === 'market') continue;
    const pt = makeT(p.strings);
    const n = p.navCount && !p.navCount.unread ? totals[p.id] : undefined;
    const name = p.id === 'bots' ? a('allBots') : p.id === 'computers' ? a('allComputers') : p.id === 'vault' ? a('passwords') : p.id === 'browsers' ? a('allBrowsers') : p.id === 'domains' && ONE_ADDRESS_LIST ? a(buying ? 'web.buy' : 'web.domains') : pt(p.nav.label ?? p.title);
    // A thing that stands in its own row carries the mark itself.
    const thing = ((p.id === 'bots' || p.id === 'computers') && !!search.sel) || (p.id === 'computers' && !!search.win?.startsWith('server-')) || (p.id === 'mail' && !!search.mb) || p.id === held;
    entries.set(p.id, {
      id: p.id, page: p, name, href: p.id === 'domains' && ONE_ADDRESS_LIST ? p.path + '/new' : p.path, sign: SIGNS[p.id] ?? 'hub', tip: toolWords['tools.' + p.id],
      tag: p.nav.tag ? pt(p.nav.tag) : undefined, mark: p.id === 'bots' || p.id === 'computers' ? undefined : marks[p.id],
      counted: n && p.navCount ? { n, tip: pt(p.navCount.tip, { count: n }), lines: notes[p.id]?.split('\n') ?? [] } : undefined,
      current: (p.id === 'computers' && program ? !known : isOpen(p) && !(p.id === 'board' && program) && !(p.id === 'computers' && ownServers)) && !thing && !(p.id === 'browsers' && !!search.sel) && !(p.id === 'domains' && (ONE_ADDRESS_LIST ? !/^\/domains\/(new|tlds|contacts)(\/|$)/.test(path) : path === '/domains/addresses')),
    });
  }
  const bell = bellCount(data);
  const inbox = entries.get('notifications');
  if (inbox && bell) inbox.mark = { n: bell, tone: 'unread', capped: bellAtLeast(data) };
  if (inbox) entries.set(NOTICE_SETTINGS, { id: NOTICE_SETTINGS, name: a('noticeSettings'), href: inbox.href + '/learn', sign: 'bell', current: false });
  if (byId.has('computers')) entries.set(SERVERS, { id: SERVERS, name: t('nav.servers'), href: OWN_SERVERS, sign: 'server', current: ownServers });
  const ai = byId.get('ai');
  if (ai) {
    const under = (tail: string) => path === ai.path + tail || path.startsWith(ai.path + tail + '/');
    entries.set(AGENTS, { id: AGENTS, name: a('aiAgents'), href: ai.path + '/agents', sign: 'ai', current: under('/agents') });
    entries.set(AUTOMATIONS, { id: AUTOMATIONS, name: a('aiAutomations'), href: ai.path + '/auto/workflows', sign: 'steps', current: under('/auto') && !under('/auto/todos') });
    entries.set(TODOS, { id: TODOS, name: a('aiTodos'), href: ai.path + '/auto/todos', sign: 'todo', current: under('/auto/todos'), mark: todosWait ? { n: todosWait, tone: 'waits' } : undefined });
    entries.set(KNOWLEDGE, { id: KNOWLEDGE, name: a('aiKnowledge'), href: ai.path + '/knowledge/skills', sign: 'knowledge', current: under('/knowledge') });
    entries.set(AI_SETTINGS, { id: AI_SETTINGS, name: a('aiSettings'), href: ai.path + '/models', sign: 'settings', current: ['/models', '/connections', '/rules'].some(under) });
  }
  const tour = byId.get('onboarding');
  if (tour) entries.set(TOUR, { id: TOUR, name: makeT(tour.strings)('cmd.open'), href: tour.path, sign: 'steps', page: tour, current: isOpen(tour) });
  const tools = byId.get('tools');
  // Without its page the same list opens as a window over the open page: hidden pages are brought back there.
  entries.set(ALL_TOOLS, { id: ALL_TOOLS, name: t('nav.tools'), href: tools?.path ?? path + '?win=all-tools', sign: 'hub', page: tools, current: !!tools && isOpen(tools) });
  const board = byId.get('board');
  if (board && byId.has('browsers')) entries.set(BOARD_TOO, { id: BOARD_TOO, name: a('boardToo'), href: board.path, sign: SIGNS.board ?? 'computer', page: board, current: false });
  const dashboards = groups.flatMap((g) => g.entries).filter((e) => e.exact).map((e): Entry =>
    ({ id: e.id, name: labelText(e.label, hubLanguage()) ?? '', href: e.href, sign: 'list', current: path === e.href, page: e.page }));
  for (const e of dashboards) entries.set(e.id, e);

  const flags = prefs.branches?.[owner] ?? [];
  // The Board has its place beside the logo: one pinned in an earlier version would stand there twice.
  const pinFaces = usePinFaces(flags.filter((f) => f.startsWith('pin:') && f !== 'pin:board').map((f) => f.slice(4)), entries);
  const pins: MenuPins = { has: (id) => flags.includes('pin:' + id), full: pinFaces.length >= PINS_MAX, toggle: (id) => prefs.toggleBranch(owner, 'pin:' + id) };
  // Hidden by the person (All tools shows it again); the open page still stands in its place, so one sees where one is.
  const hidden = (e: Entry) => flags.includes('hide:' + e.id) && !e.current;

  const below = (e: Entry): ReactNode => {
    const places = placesOf(e.id, e.current, e.href, entries.has('apps'));
    if (places) return places;
    // Only a page that has things now gets an arrow.
    return e.id === 'schedules' && e.page?.navCount && e.counted ? <NamedParts page={e.page} sign={e.sign} /> : null;
  };
  /** What the entry is for, one line on its card. */
  const forOf = (e: Entry) => { if (e.id === 'domains' && ONE_ADDRESS_LIST && !buying) return a('web.domains.for'); const word = `for.${e.id}`; return word in own ? a(word as 'for.domains') : e.tip; };
  const lineOf = (e: Entry) => e.id === 'tunnels' ? a('tunnels.for') : e.id === 'domains' && buying?.price ? a(buying.firstOnly ? 'web.fromFirst' : 'web.from', { price: buying.price }) : undefined;
  const row = (e: Entry) => <Row key={e.id} id={e.id} name={e.name} href={e.href} page={e.page} face={<PixelSign name={e.sign} size={20} />} tag={e.tag} current={e.current} sub={lineOf(e)}
    pin={e.id !== BOARD_TOO && e.id !== NOTICE_SETTINGS && e.id !== ALL_TOOLS} tip={forOf(e)} tipLines={e.counted && [e.counted.tip, ...e.counted.lines]}
    {...(e.mark ? (e.mark.n ? { count: e.mark.n, capped: e.mark.capped, countTone: e.mark.tone === 'unread' ? 'new' as const : e.mark.tone } : { state: 'waits' as const, word: t('nav.waiting') }) : {})}>{below(e)}</Row>;
  const list = (ids: readonly string[]) => ids.flatMap((id) => entries.get(id) ?? []);
  const rest = pages.filter((p) => p.nav && p.id !== 'market' && !inTable(p.id) && areaOf(p) === shown).map((p) => p.id);
  // A page the table does not name stands at the end of the last group.
  const grouped = area.groups.map((g, i) => ({ g, rows: list(i === area.groups.length - 1 ? [...g.ids, ...rest] : g.ids).filter((e) => !hidden(e)) }));
  if (!grouped.length && rest.length) grouped.push({ g: { bare: true, ids: [] }, rows: list(rest).filter((e) => !hidden(e)) });
  // Below a list that can be long, the area's pages stand fixed in view: nobody scrolls past 40 chats to reach them.
  const footed = shown === 'work';
  const feet = footed ? grouped.flatMap((x) => x.rows) : [];
  // Every row stands open. Only a window too low for them all puts the area's `fold` rows under "More in ...". The two rows on top
  // of Account (the person, their realms) count too.
  const tooLow = useTooLow(menuNeeds(grouped.reduce((n, x) => n + x.rows.length, shown === 'account' ? 2 : 0), grouped.length, !!drawer));
  const folds = (e: Entry) => tooLow && !!area.fold?.includes(e.id);
  const more = footed ? [] : grouped.flatMap((x) => x.rows).filter(folds);
  const moreFlag = 'more:' + shown;
  const moreOpen = flags.includes(moreFlag);
  // Closed, it still shows the open page.
  const moreRows = more.filter((e) => moreOpen || e.current);

  const context: MenuContext = { area: shown, follow, go, path, search, pins, touch: !!drawer, slots: kept.slots };
  // "/" in the menu is the search of its list; anywhere else that of the page.
  const slash = (e: KeyboardEvent<HTMLElement>) => {
    const find = e.key === '/' && !(e.target instanceof HTMLInputElement) && e.currentTarget.querySelector<HTMLElement>('[data-menu-find]');
    if (!find) return;
    e.preventDefault();
    e.stopPropagation();
    find.click();
  };
  const open = here === shown ? list(area.groups.flatMap((g) => g.ids)).find((e) => e.current)?.id : undefined;
  const things = {
    board: () => null,
    work: () => <><OpensHere id={open} /><WorkThings /></>,
    apps: () => <AppsArea />,
    files: () => <FilesArea />,
    notes: () => <NotesArea />,
    mail: () => <EmailArea />,
    browsers: () => <BrowserThings current={!!entries.get('browsers')?.current} />,
    computers: () => <ComputersArea current={!!entries.get('computers')?.current} server={plansHref} />,
    web: () => <><BuyingProbe onBuying={setBuying} /><OpensHere id={open} /><WebThings /></>,
    account: () => <><AccountNew /><OpensHere id={open} /><AccountThings /></>,
  }[shown];

  const boardOpen = !!entries.get('board')?.current;
  // An area stands in the strip only where one of its own pages is served.
  const served = (x: Area) => [...(x.own ?? []), ...x.groups.flatMap((g) => g.ids)].some((id) => id !== BOARD_TOO && entries.has(id));
  const button = (x: Area) => {
    const href = hrefOf(x.id);
    const at = href?.split(/[?#]/)[0];
    return href && <AreaLink key={x.id} area={x} page={pages.find((p) => p.path === at)} href={href} mark={areaMarks[x.id]} tip={!drawer && !rail} here={aimed === x.id && !(rail && boardOpen)} shown={panel && shown === x.id}
      onPress={goTo(x.id)} onPick={drawer ? () => pickArea(x.id) : undefined} onPeek={rail ? () => soon(peeks(x.id) ? x.id : null, peek ? 80 : 250) : undefined} />;
  };
  const tile = (p: PinFace, href: string) => <Link className={s.pinTile} href={href} onPress={(event) => go(href, event)} data-row="">
    <PointSign ownColors={p.ownColors}>{p.face}</PointSign><span className={s.pinName}>{p.name}</span></Link>;
  // The logo leads to the first page.
  const first = firstPage(pages)?.path;
  const boardLink = (strip: boolean) => board && entries.has('board') && <BoardLink page={board} current={boardOpen} count={entries.get('board')?.counted?.tip} strip={strip} tip={!drawer}
    onPress={(href, event) => goTo(areaOfAddress(pages, href) ?? 'board')(href, event)} />;

  return (
    <nav ref={nav} className={cx(s.menu, rail && s.rail, over && s.over, drawer && s.sheet, className)} data-hub-sidebar="" data-areas="" data-over={over ? '' : undefined}
      data-cols={drawer ? 1 : undefined} aria-label={t('nav.label')} onKeyDown={(event) => onKeys(event.currentTarget, event, rail ? (id) => { if (peeks(id)) setPeek(id); } : undefined)}
      onContextMenu={(event) => { /* a link keeps the browser's own menu */ if (event.target instanceof Element && !event.target.closest('a') && openMore(event.target)) event.preventDefault(); }}
      onPointerEnter={() => { if (peek) clearTimeout(later.current); }} onPointerLeave={rail ? () => soon(null, 300) : undefined}>
      {probes}{ownProbes}
      {plansHref && <PaysReader />}
      {footed && panel && ai && TODOS_COUNTED && <NavCountProbe page={TODOS_COUNTED} onTotal={setTodosWait} />}
      {!drawer && handle}
      <div className={s.brand} data-hub-brand="">
        {first && !rail && <Link href={first} onPress={follow} className={s.home} aria-label={t('brand') + ' ' + t('hub')}><BrandMark words /></Link>}
        {!rail && boardLink(false)}
        {drawer ? <IconButton icon="x" label={t('nav.close')} onPress={onDismiss ?? onNavigate} data-hub-drawer-close="" />
          : !railOnly ? <Tooltip content={foldLabel} placement="end">
            <Button ref={foldKey} className={cx(s.fold, rail && s.home)} aria-label={foldLabel} onPress={onToggleCollapsed}>{rail ? <BrandMark words={false} /> : <Icon name="sidebar-left" />}</Button>
          </Tooltip> : first && rail && <Link href={first} className={s.home} aria-label={t('brand') + ' ' + t('hub')}><BrandMark words={false} /></Link>}
      </div>
      <div className={s.body}>
        <div className={s.strip} data-column="strip">
          <div className={s.stripTop}>
            {AREAS.filter((x) => x.id !== 'account' && x.id !== 'board' && served(x)).map(button)}
            {pinFaces.length > 0 && <ul className={s.pinned} aria-label={a('pinned')}>
              {pinFaces.slice(0, PINS_MAX).map((p) => <li key={p.id}><Pin pin={p} plain={!!drawer} tile={tile} /></li>)}
            </ul>}
            {/* Last: with a list open it stands beside the logo, and no sign here moves between the two. */}
            {rail && boardLink(true)}
          </div>
          {plansHref && !drawer && <PlansTile href={plansHref} open={plansOpen} filled={plansFilled} onPress={goTo('board')} />}
          {AREAS.filter((x) => x.id === 'account').map(button)}
        </div>
        {/* A card of its rows stands beside the whole panel, never over the next row (kit/thing). */}
        {kept.panels(panel && <div className={s.panel} data-column="panel" data-card-beside="" onKeyDown={slash}>
          <MenuProvider value={context}>
            {/* The same two rows in every area: the title with the search and New, and under it which kinds to show (AreasNew PanelHead). */}
            <div className={s.top}>
              <div className={s.head2}>
                <div role="heading" aria-level={2} className={s.where}>{a(shown)}</div>
                {/* The open page draws its one button here. */}
                {here === shown && <div data-menu-head={shown} />}
                <div className={s.tools} ref={setToolsAt} data-of={shown} />
              </div>
              <div ref={setRow} data-of={shown} />
            </div>
            <div className={s.scroll} ref={edges} data-menu-list="">
              {plansHref && drawer && (plansFilled ? <PlansTile href={plansHref} open={plansOpen} filled wide onPress={goTo('board')} />
                : <Group><Row id="plans" name={a('plans')} tip={a('plans.tip')} href={plansHref} face={<PixelSign name="plans" size={20} />} current={plansOpen} /></Group>)}
              {things()}
              {!footed && grouped.map(({ g, rows: all }, i) => {
                const rows = all.filter((e) => !folds(e));
                return rows.length > 0 && <Group key={i} title={g.bare ? undefined : a(g.title === 'ways' && buying ? 'group.buy' : `group.${g.title ?? 'pages'}`)}>
                  {rows.flatMap((e) => [row(e), ...(e.id === 'account' ? dashboards.map(row) : [])])}
                </Group>;
              })}
              {/* Its connections open in the Board's terminal. */}
              {HAS_SSH_WINDOW && shown === 'computers' && entries.has('board') && <SshServers />}
              {more.length > 0 && <section className={s.more}>
                <Button className={s.moreHead} aria-expanded={moreOpen} data-row="" onPress={() => prefs.toggleBranch(owner, moreFlag)}>
                  <span className={s.lead}><PointSign><Icon name="dots" size="sm" /></PointSign></span><span className={s.name}>{a('more', { name: a(shown) })}</span>
                  <span className={s.turn} aria-hidden="true"><Icon name="chevron-right" size="sm" /></span></Button>
                {moreRows.length > 0 && <ul className={s.rows}>{moreRows.map(row)}</ul>}
              </section>}
              {drawer && shown === 'account' && <div className={s.status}><FrameStatus phone search={null} onFollow={onNavigate} /></div>}
            </div>
            {footed && <section className={s.foot} aria-label={a('group.pages')}>
              {/* The page's own actions for all of the list stand here (pages/ai/menu/Foot.tsx). */}
              <div data-menu-below={shown} />
              {/* The open one stands above with its own places; the others stay where they are. */}
              {feet.filter((e) => e.current && below(e)).map((e) => <ul key={e.id} className={s.rows}>{row(e)}</ul>)}
              <div className={s.feet}>{feet.filter((e) => !(e.current && below(e))).map((e) => (
                <ThingHover key={e.id} thing={{ kind: 'page', name: e.name, face: <PixelSign name={e.sign} size={20} />, line: forOf(e) }}><Link className={cx(s.footLink, e.current && s.current)} href={e.href} aria-label={e.mark?.n ? (e.mark.capped ? a('waitsAtLeast', { name: e.name, n: e.mark.n }) : a('waits', { name: e.name, count: e.mark.n })) : undefined} aria-current={e.current ? 'page' : undefined} data-row="" onPress={(event) => go(e.href, event)}>
                  <span className={s.partSign}><PointSign><PixelSign name={e.sign} size={16} /></PointSign></span><span className={s.name}>{e.name}</span>
                  {e.tag && <span className={s.tag}>{e.tag}</span>}
                  {/* With a number the link's own name says it, as in the strip. */}
                  {e.mark && <Lamp size={12} state={e.mark.tone === 'failed' ? 'failed' : 'needs'} {...(e.mark.n ? { count: countText(e.mark.n, e.mark.capped) } : { label: t('nav.waiting') })} />}
                </Link></ThingHover>))}</div>
            </section>}
            <KeptPlace of={edges} />
          </MenuProvider>
        </div>)}
      </div>
    </nav>
  );
}
