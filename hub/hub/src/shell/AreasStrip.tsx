// The areas as signs with their names: the menu's strip, and the phone's lower bar. What waits shows on the sign of its area.
import { useEffect, useLayoutEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { Button, Link, type PressEvent } from 'react-aria-components';
import { useCan } from '@core';
import { Lamp } from '@kit/chat/Lamp';
import { askOn, useAskDock } from '@kit/ask';
import { PixelSign } from '@kit';
import { NewDot } from '@kit/data/Marks';
import { PointSign } from '@kit/PointSign';
import { cx } from '@kit/controls/Button';
import { Tooltip } from '@kit/overlays/Popover';
import { usePathname } from '@kit/nav';
import type { PageManifest } from '@kit/page';
import { useStrings } from '@kit/strings';
import { pickArea, setMenuOpener } from './areaHere';
import { useAreaLinks } from './areaLinks';
import { reachArea } from './areaPreload';
import { focusChatBox, useIsHere } from './lastChat';
import { pressedIn, useComputerProgram } from './openedFrom';
import { useAskWaiting } from '../ask';
import { AREAS, areaOf, type Area, type AreaId } from './areas';
import { useNow } from './bar/now/useNow';
import { isFailed } from './AreasComputers';
import { countText, useShellData } from './context';
import type { HomeNeeds } from './homeNeeds';
import { usePanelWaiting } from './menuWork';
import { useSharedNavTotals } from './navCount';
import { useNewsCount } from './news';
import { preloadPage } from './preload';
import { usePressedLink } from './pressedLink';
import { useWayBack } from './way/way';
import plus from './plans-plus.webp';
import strings from './areas.strings.en.json';
import shell from './strings.en.json';
import s from './AreasMenu.module.css';
import bar from './BottomNav.module.css';

export interface Mark {
  /** 0: it is known that something waits, not how much. */
  readonly n: number;
  readonly tone: 'waits' | 'failed' | 'unread';
  readonly capped?: boolean;
  /** A plain number, no lamp: the same things light up at their own area. */
  readonly quiet?: boolean;
  /** A Bot or a chat in this area has something new: the dot, beside what waits or alone (`n` 0 and `none`). */
  readonly fresh?: boolean;
  /** Nothing waits: the dot is all there is. */
  readonly none?: boolean;
  /** What the number is made of, for the tip. */
  readonly made?: Partial<HomeNeeds>;
}

/** What waits in each area, and the number each page adds to it. */
export function useAreaMarks(pages: readonly PageManifest[]) {
  const data = useShellData();
  const askWaiting = useAskWaiting();
  const panel = usePanelWaiting(askWaiting);
  const { totals, notes, probes } = useSharedNavTotals(pages);
  const news = useNewsCount() > 0;
  const chats = (data.waitingChats?.length ?? 0) + Number(askOn() && panel);
  const bots = data.botsWaiting ?? 0;
  const failed = data.computers.filter(isFailed).length;
  const page: Record<string, Mark | undefined> = {};
  // Until every computer has answered, no number: a first small one would grow before one's eyes.
  const said = (n: number) => (data.counting ? 0 : n);
  if (chats || askWaiting) page.ai = { n: said(chats), tone: 'waits', capped: data.chatsAtLeast };
  if (bots) page.bots = { n: said(bots), tone: 'waits', capped: data.botsWaitingAtLeast };
  if (failed) page.computers = { n: failed, tone: 'failed' };
  for (const p of pages) if (p.navCount?.unread && totals[p.id]) page[p.id] = { n: totals[p.id] ?? 0, tone: 'unread' };
  const area: Partial<Record<AreaId, Mark>> = {};
  // Chats and Bots. Its tip says what the number counts: not the to-dos, which carry their own on their row. "At least 4" has no exact
  // line. Money and notices are the bell's. Nor what a Feed asks: that is known only once the overview has read it, and a number in the
  // menu is the same on every page.
  const workCapped = data.botsWaitingAtLeast || data.chatsAtLeast;
  const asks = said(chats + bots);
  if (page.ai || page.bots) area.work = { n: asks, tone: 'waits', capped: workCapped, ...(workCapped || !asks ? {} : { made: { chats: asks } }), ...(news ? { fresh: true } : {}) };
  else if (news) area.work = { n: 0, tone: 'unread', fresh: true, none: true };
  if (page.computers) area.computers = page.computers;
  if (page.mail) area.mail = page.mail;
  if (page.support) area.account = page.support;
  return { page, area, totals, notes, probes };
}

export function useAreaName() {
  const t = useStrings(strings);
  return (id: AreaId, mark?: Mark) => {
    const name = mark?.fresh ? t('freshIn', { name: t(id) }) : t(id);
    if (!mark || mark.none) return name;
    if (mark.tone === 'unread') return t('unread', { name, count: mark.n });
    if (!mark.n) return t('waitsSome', { name });
    if (mark.capped && mark.tone === 'waits') return t('waitsAtLeast', { name, n: mark.n });
    return t(mark.tone === 'failed' ? 'failed.area' : 'waits', { name, count: mark.n });
  };
}

/** What waits in an area, at the corner of its sign. */
function Badge({ mark }: { mark: Mark | undefined }) {
  if (!mark) return null;
  if (mark.fresh) return <><NewDot at="sign" /><Badge mark={mark.none ? undefined : { ...mark, fresh: false }} /></>;
  const n = mark.n ? countText(mark.n, mark.capped) : undefined;
  if (mark.tone === 'unread' || mark.quiet) return n ? <span className={s.unread} aria-hidden="true">{n}</span> : null;
  return <Lamp soft size={12} className={s.lamp} state="needs" count={n} />;
}

/** Where a link leads does not change while the pointer rests on it, until another page is open. */
function useHeldHref(to: string) {
  const path = usePathname();
  const [held, setHeld] = useState<{ to: string; path: string } | null>(null);
  return {
    href: held?.path === path ? held.to : to,
    hold: () => setHeld((h) => (h?.path === path ? h : { to, path })),
    loose: () => setHeld(null),
  };
}

/** A press on the link of what is open already opens nothing. With a key held it still opens a new tab. */
const staysHere = (e: MouseEvent) => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) e.preventDefault(); };

/** One area of the strip: a link to its page, whose menu comes with it. `shown`: the panel shows this area; folded, that can be
 *  another one than the open page's while the pointer rests on it (`onPeek`). `onPick`: on the phone the menu lies over the page,
 *  so a press shows the area's places there and opens nothing; a place then opens its page. */
export function AreaLink({ area, page, href: to, mark, shown, here, tip, onPress, onPeek, onPick }: {
  area: Area; /** The page `href` leads to: its view is fetched as soon as the sign is reached, as a row's is. */ page?: PageManifest | undefined; href: string; mark?: Mark; shown: boolean; here: boolean; tip: boolean; onPress: (href: string, event: PressEvent) => void; onPeek?: () => void; onPick?: () => void;
}) {
  const t = useStrings(strings);
  const name = useAreaName()(area.id, mark);
  const { href, hold, loose } = useHeldHref(to);
  // The overview is open: a press stays there, without a step of its own to go back over.
  const open = useIsHere(href) && area.id === 'work';
  const reach = () => {
    reachArea(area.id);
    if (page) preloadPage(page);
  };
  const made = mark?.made && (['chats', 'computers', 'disks', 'payments', 'notices'] as const).flatMap((k) => (mark.made![k] ? [t(`made.${k}`, { count: mark.made![k] })] : []));
  const look = cx(s.area, shown && s.shown, here && s.here);
  const inside = <>
    <PointSign><PixelSign name={area.sign} size={24} /><Badge mark={mark} /></PointSign>
    <span className={s.areaName}>{t(area.id)}</span>
  </>;
  if (onPick) return <Button className={look} aria-label={name} aria-pressed={shown} aria-current={here ? 'true' : undefined} data-row="" data-area={area.id} data-shown={shown ? '' : undefined}
    onPressStart={() => reachArea(area.id)} onPress={onPick}>{inside}</Button>;
  return (
    // Folded, a panel opens where the tip would be.
    <Tooltip name={t(area.id)} sign={area.sign} content={t(area.id === 'board' ? 'board.tip' : `${area.id}.ask`)} lines={made} placement="end" isDisabled={!tip}>
      <Link className={look} href={href} aria-label={name} aria-current={here ? 'true' : undefined} data-row="" data-area={area.id}
        data-shown={shown ? '' : undefined} onPress={(event) => {
          onPress(href, event);
          // Pressed again on the overview: ready to write. Not by touch, where the keyboard would cover the page.
          if (open && event.pointerType !== 'touch') requestAnimationFrame(focusChatBox);
        }} onClick={open ? staysHere : undefined}
        onHoverStart={() => { hold(); reach(); onPeek?.(); }} onHoverEnd={loose}
        onFocus={reach} onPressStart={() => { hold(); reach(); }}>{inside}</Link>
    </Tooltip>
  );
}

/** The way to the servers one can get, right above Account & help. `filled`: a tile no area has, for somebody who pays for no server
 *  (plansPaid.tsx); for the others an entry like the areas. It is no area and never carries a number. On the phone the tile is a row (`wide`),
 *  and the entry one of the menu's own rows (AreasMenu.tsx). */
export function PlansTile({ href, open, filled, wide, onPress }: { href: string; open: boolean; filled: boolean; wide?: boolean; onPress: (href: string, event: PressEvent) => void }) {
  const t = useStrings(strings);
  // A sign-in with a limited key can buy nothing.
  const can = useCan('account');
  if (!can) return null;
  return (
    <Tooltip name={t('plans')} sign="plans" content={t('plans.tip')} placement="end" isDisabled={!!wide}>
      <Link className={filled ? cx(s.plans, wide && s.plansWide) : cx(s.area, open && s.here)} href={href} data-row="" data-plans="" data-open={open || undefined} aria-current={open ? 'page' : undefined} onPress={(event) => onPress(href, event)}>
        {filled ? <><img src={plus} alt="" width={44} height={32} draggable={false} /><PointSign onDark>{t('plans')}</PointSign></>
          : <><PointSign><PixelSign name="plans" size={24} /></PointSign><span className={s.areaName}>{t('plans')}</span></>}
      </Link>
    </Tooltip>
  );
}

/** The Board, right of the logo: it shows programs from every area, so it stands in none. On the Board itself a press leads
 *  back to the page one came from. `strip`: the menu is folded, and it stands last in the strip. */
export function BoardLink({ page, current, count, strip, tip, onPress }: { page: PageManifest; current: boolean; count?: string; strip?: boolean; tip: boolean; onPress: (href: string, event: PressEvent) => void }) {
  const t = useStrings(strings);
  const { back } = useWayBack();
  const from = current ? back.find((p) => p.to && !p.gone && p.path !== page.path) : undefined;
  const href = from?.to ?? (current ? '/' : page.path);
  const says = current ? (from ? t('board.back', { name: from.name }) : t('board.leave')) : t('board.tip');
  return (
    <Tooltip content={says} lines={count && !current ? [count] : undefined} placement={strip ? 'end' : 'bottom'} isDisabled={!tip}>
      <Link className={cx(strip ? s.area : s.board, current && (strip ? s.here : s.on))} href={href} aria-label={current ? t('board') + ', ' + says : says} aria-current={current ? 'page' : undefined}
        data-row={strip ? '' : undefined} data-board="" onPress={(event) => onPress(href, event)} onHoverStart={() => preloadPage(page)} onFocus={() => preloadPage(page)}>
        {strip ? <PointSign><PixelSign name="board" size={24} /></PointSign> : <span className={s.boardSign}><PixelSign name="board" size={24} /></span>}
        <span className={strip ? s.areaName : undefined}>{t('board')}</span>
      </Link>
    </Tooltip>
  );
}

/** The page's area: the program links are a view of a page that stands elsewhere. */
export function useHereArea(pages: readonly PageManifest[]): AreaId {
  const path = usePathname();
  const program = useComputerProgram(path) !== null;
  return useMemo(() => program ? 'computers' : areaOf(pages.find((p) => path === p.path || path.startsWith(p.path + '/'))), [pages, path, program]);
}

const BAR: readonly AreaId[] = ['work', 'computers', 'files'];

/** The phone's lower bar: links to the areas used most, as in the strip. More opens the menu at the open page's area. */
export function AreasBar({ pages, open, onOpen, inert, className }: {
  pages: readonly PageManifest[]; open: boolean; onOpen: () => void; inert?: boolean; className?: string;
}): ReactNode {
  const t = useStrings(shell);
  const a = useStrings(strings);
  const ask = useAskDock();
  const { area: marks, probes } = useAreaMarks(pages);
  const name = useAreaName();
  // What works, chats and Bots together. What waits goes first on the sign; the name says both.
  const { working: atWork, worksCapped, counting } = useNow();
  const working = counting ? 0 : atWork;
  const here = useHereArea(pages);
  const hrefOf = useAreaLinks(pages, here);
  const { pressed, press } = usePressedLink(usePathname(), false);
  const isHere = (id: AreaId) => (pressed ? pressed === hrefOf(id) : here === id);
  const chatOpen = useIsHere(hrefOf('work') ?? '');
  const rest = marks.account ?? marks.mail;
  useEffect(() => setMenuOpener(onOpen), [onOpen]);
  // Each time it opens, however, it shows the open page's area first.
  useLayoutEffect(() => { if (open) pickArea(null); }, [open]);
  return (
    <nav className={cx(bar.bar, bar.full, s.bar, className)} data-hub-tabbar="" aria-label={t('bottom.label')} hidden={ask.isOpen} inert={inert}>
      {probes}
      {AREAS.filter((x) => BAR.includes(x.id)).map((x) => {
        const runs = x.id === 'work' ? working : 0;
        const says = name(x.id, marks[x.id]);
        const inside = <><span className={bar.icon}><PixelSign name={x.sign} size={24} /><Badge mark={marks[x.id]} />
          {runs > 0 && (!marks.work || marks.work.none) && <Lamp soft size={12} className={s.lamp} state="working" count={countText(runs, worksCapped)} />}</span><span className={bar.label}>{a(x.id)}</span></>;
        const href = hrefOf(x.id);
        return href && <Link key={x.id} className={cx(bar.tab, isHere(x.id) && bar.current)} href={href} aria-label={runs ? a(worksCapped ? 'worksAtLeast' : 'works', { name: says, n: runs }) : says} data-area={x.id}
          aria-current={isHere(x.id) ? 'page' : undefined} onPress={(event) => { pressedIn(x.id); press(href, event); }} onClick={x.id === 'work' && chatOpen ? staysHere : undefined}>{inside}</Link>;
      })}
      <Button className={cx(bar.tab, !pressed && !BAR.includes(here) && bar.current)} aria-label={rest ? name(marks.account ? 'account' : 'mail', rest) : a('menu')} aria-expanded={open} data-area="menu"
        onPress={onOpen}>
        <span className={bar.icon}><PixelSign name="hub" size={24} /><Badge mark={rest} /></span><span className={bar.label}>{a('menu')}</span>
      </Button>
    </nav>
  );
}
