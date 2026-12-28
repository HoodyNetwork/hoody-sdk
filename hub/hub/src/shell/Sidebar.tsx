// The desktop menu and icon rail use the same ordered groups: the nav's (navDoc.ts; FULL's by default). On a phone the
// destinations on the tab bar stay there. More shows every other link in the same order.
import { Button as AriaButton, Link as AriaLink, type PressEvent } from 'react-aria-components';
import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { IconButton, cx } from '@kit/controls/Button';
import { SR_ONLY } from '@kit/controls/SrOnly';
import { BrandMark } from '@kit/data/BrandMark';
import { Tag } from '@kit/data/Display';
import { Icon, type IconName } from '@kit/icons';
import { Tooltip } from '@kit/overlays/Popover';
import { useKeyshortcuts } from '@kit/keyshortcuts';
import { askOn, useAskDock } from '@kit/ask';
import { hubLanguage } from '@kit/lang';
import { useHiddenNow, useLiveRoute, useLocationHash, usePathname, useSearch } from '@kit/nav';
import type { PageManifest } from '@kit/page';
import { makeT, useStrings } from '@kit/strings';
import { useAskWaiting } from '../ask';
import words from './navigation/strings.en.json';
import { countText, shownStateOf, useShellData } from './context';
import { CountMark } from './CountMark';
import { useWithDashboards } from './myMenu';
import { PLANS_TAIL } from './nav';
import { drawnGroups, fullShellNav, labelText, moreTools, type CountsMark, type DrawnEntry, type DrawnGroup, type NavLabel, type ShellNav } from './navDoc';
import { useRailPanel } from './railPanel';
import { useBarTabs } from './tabCut';
import { useSharedNavTotals } from './navCount';
import { usePageLink } from './pageLinks';
import { preloadPage } from './preload';
import strings from './strings.en.json';
import { openComputerSwitcher, useComputerSwitcherReady } from './Switchers';
import s from './Sidebar.module.css';

// The link height depends on the space left by this heading. Its own height depends only
// on the label and the available width, so wrapping cannot cause a resize cycle.
function measureHeading(label: HTMLSpanElement | null) {
  const heading = label?.parentElement;
  const sidebar = heading?.closest<HTMLElement>('[data-hub-sidebar]');
  if (!heading || !sidebar || typeof ResizeObserver === 'undefined') return;
  const observer = new ResizeObserver(([entry]) => {
    const size = entry?.borderBoxSize?.[0]?.blockSize;
    if (size) sidebar.style.setProperty('--nav-switch-height', `${size}px`);
  });
  observer.observe(heading, { box: 'border-box' });
  return () => {
    observer.disconnect();
    sidebar.style.removeProperty('--nav-switch-height');
  };
}

const NONE: readonly string[] = [];

/** A label key's words: a page's own strings ("<page>:<key>"), the shell's ("shell:") or the nav words
 *  ("shell-navigation:"); null for a key none of them holds. */
function keyText(key: string, pages: readonly PageManifest[], t: (k: string) => string, n: (k: string) => string): string | null {
  const at = key.indexOf(':');
  const ns = key.slice(0, at);
  const k = key.slice(at + 1);
  if (ns === 'shell') return k in strings ? t(k) : null;
  if (ns === 'shell-navigation') return k in words ? n(k) : null;
  const page = pages.find((p) => p.id === ns);
  return page && k in page.strings ? makeT(page.strings)(k) : null;
}

export interface SidebarProps {
  pages: readonly PageManifest[];
  /** The nav to draw (navDoc.ts). Absent: FULL's. */
  nav?: ShellNav;
  /** The destinations the phone tab bar draws, left out of the drawer. Absent: the bar's tabs after its cut. */
  tabbed?: readonly string[];
  collapsed: boolean;
  /** The tier always draws the rail (nav mode "rail"): no fold toggle. */
  railOnly?: boolean;
  onToggleCollapsed: () => void;
  onNavigate: () => void;
  onDismiss?: () => void;
  drawer?: boolean;
  offerUpgrade?: boolean;
  /** The resize handle on the sidebar's end edge (the shell's PaneSeparator); none in the drawer. */
  handle?: ReactNode;
  className?: string;
}

function isCurrent(path: string, page: PageManifest): boolean {
  return path === page.path || path.startsWith(`${page.path}/`) || (page.id === 'home' && (path === '' || path === '/'));
}

type PressLink = (href: string, event: PressEvent) => void;

/** React Aria runs onPress before it asks the router to follow the link. Paint just the
 *  selection here, leaving the link, browser modifiers and navigation guards in charge. */
function usePressedLink(path: string, serverCurrent: boolean, onNavigate: () => void) {
  const liveRoute = useLiveRoute();
  const hidden = useHiddenNow();
  const [pressed, setPressed] = useState<{ href: string } | null>(null);

  // Hand back to the real route before paint, including Billing's same-path tab switches.
  useLayoutEffect(() => { setPressed(null); }, [path, serverCurrent]);

  const press = useCallback<PressLink>((href, event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || hidden()) return;
    const from = liveRoute();
    const intent = { href };
    flushSync(() => setPressed(intent));
    onNavigate();

    // History moves before the new page renders. If it stayed put the navigation was
    // held, cancelled or to the same page. A later press owns its own selection.
    requestAnimationFrame(() => {
      if (liveRoute() === from) setPressed((latest) => latest === intent ? null : latest);
    });
  }, [hidden, liveRoute, onNavigate]);
  return { pressed: pressed?.href, press };
}

/** A count beside an item: accent for "needs you", neutral for unread and for a page's own count. */
interface NavBadge {
  count: number;
  tone: 'needs' | 'unread' | 'count';
  text: string;
  /** The count is a lower bound: the mark shows "N+". */
  capped?: boolean;
  /** Accessible name of the item with its count, e.g. "Bots, 2 waiting for you". */
  label: string;
  /** Shown on hover and focus (a page's own count: "3 programs on this Board"). */
  tip?: string;
  /** A dot with no number (the AI entry while a dock conversation waits: how many is not known to the shell). */
  dot?: boolean;
}

/** A single stable link keeps its keyboard focus when the account reads settle. */
const ServerItem = memo(function ServerItem({ href, label, rail, current, upgrade, onNavigate }: { upgrade: boolean; current: boolean; href: string; label: string; rail: boolean; onNavigate: PressLink }) {
  const link = (
    <AriaLink href={href} className={cx(s.item, upgrade ? s.upgrade : s.rent, current && !upgrade && s.current)} aria-current={current ? 'page' : undefined} aria-label={rail ? label : undefined} onPress={(event) => onNavigate(href, event)}>
      <span className={s.itemIconWrap}>
        <Icon name={upgrade ? 'arrow-up' : 'host'} />
      </span>
      <span className={s.itemLabel}>{label}</span>
      {!rail && <Icon name="arrow-right" className={s.rentArrow} />}
    </AriaLink>
  );
  if (!rail) return link;
  return (
    <Tooltip content={label} placement="end">
      {link}
    </Tooltip>
  );
});

interface NavItemProps {
  page: PageManifest;
  /** The address the row opens (a command entry's `to`); the page's path by default. */
  href?: string;
  /** The row's words where the nav names it itself; the page's nav label by default. */
  text?: string;
  /** The row's icon where the nav picks one; the page's nav icon by default. */
  icon?: IconName;
  current: boolean;
  rail: boolean;
  total?: number;
  /** What `total` counts, one fact per line, under the count's sentence in the tooltip (kit/page NavCount.lines). */
  notes?: string;
  attention?: number;
  dot?: boolean;
  capped?: boolean;
  /** How a count shows (the nav's marks.counts): the number, a dot on the icon, or nothing. */
  counts?: CountsMark;
  onNavigate: PressLink;
}

// Pass only the numbers this row shows. A route change normally updates two links.
const NavItem = memo(function NavItem({ page, href = page.path, text, icon, current, rail, total, notes, attention = 0, dot, capped, counts = 'number', onNavigate }: NavItemProps) {
  const pt = makeT(page.strings);
  const t = useStrings(strings);
  const label = text ?? pt(page.nav?.label ?? page.title);
  // The page's short word ("BETA") is a part of the row's name, wherever the name is spoken or shown. A command row has none.
  const tag = page.nav?.tag && href === page.path ? pt(page.nav.tag) : undefined;
  const name = tag ? `${label} ${tag}` : label;
  // A command row counts nothing: the counts are the page's.
  const nc = href === page.path ? page.navCount : undefined;
  if (href !== page.path) {
    total = undefined;
    attention = 0;
    dot = false;
  }
  if (counts === 'none') {
    total = undefined;
    attention = 0;
  }
  let badge: NavBadge | undefined;
  if (dot) {
    badge = { count: 0, text: t('nav.waiting'), tone: 'needs', dot: true, label: t('nav.badge.aiWaiting', { name }) };
  } else if (attention > 0) {
    const text = countText(attention, capped);
    if (page.id === 'bots') {
      badge = { count: attention, text, capped, tone: 'needs', label: capped ? t('nav.badge.waitingAtLeast', { name, shown: text, count: Math.min(attention, 99) }) : t('nav.badge.waiting', { name, count: text }) };
    } else {
      badge = { count: attention, text, capped, tone: 'unread', label: t('nav.badge.unread', { name, count: text }) };
    }
  } else if (nc && total) {
    badge = { count: total, text: countText(total), tone: nc.unread ? 'unread' : 'count', label: pt(nc.label, { name, count: total }), tip: pt(nc.tip, { count: total }) };
  }
  const waiting = badge?.dot && !rail ? badge : undefined;
  // marks.counts "dot": a count shows as the rail's dot on the icon in the open sidebar too, its number in the name only.
  const asDot = counts === 'dot' && !!badge && !badge.dot;
  const link = (
    <AriaLink
      href={href}
      className={cx(s.item, current && s.current, asDot && s.countDot)}
      data-activity={badge?.tone}
      aria-current={current ? 'page' : undefined}
      aria-label={badge ? badge.label : rail ? name : undefined}
      onPress={(event) => onNavigate(href, event)}
      // The page's view loads while the pointer rests on its link, the link has focus, or a press starts.
      onHoverStart={() => preloadPage(page)}
      onFocus={() => preloadPage(page)}
      onPressStart={() => preloadPage(page)}
    >
      <span className={s.itemIconWrap}>
        <Icon name={icon ?? page.nav?.icon ?? 'apps'} />
        {/* A page's own count is not an alert: the rail shows it in the tooltip, never as a dot. */}
        {badge && (badge.tone !== 'count' || asDot) && <span className={cx(s.railDot, badge.tone === 'needs' && s.needs)} aria-hidden="true" />}
      </span>
      <span className={s.itemLabel}>{label}</span>
      {tag && <> <span className={s.itemTag}><Tag>{tag}</Tag></span></>}
      {waiting?.text && <> <span className={s.attention} aria-hidden="true">{waiting.text}</span></>}
      {/* The name starts with the words the item shows, its count included (Label in Name): a space keeps the label
          and the count apart in the text tools read (a flex box draws none). */}
      {badge && !badge.dot && !asDot && ' '}
      {badge && !badge.dot && !asDot && (
        <CountMark n={badge.count} capped={badge.capped} tone={badge.tone === 'needs' ? 'accent' : 'neutral'} className={s.count} />
      )}
    </AriaLink>
  );
  const tip = badge?.tip;
  // A counted item keeps its tooltip wrapper while its count comes and goes, so the link is never remounted (focus stays).
  // On the rail the tip is the name, then the count sentence on its own line; in the open sidebar the count sentence.
  // What the page's short word means comes last, or alone where nothing is counted.
  const tagTip = tag && page.nav?.tagTip ? pt(page.nav.tagTip) : undefined;
  if (!rail && !tip && !nc && !tagTip) return link;
  const more = [...(tip && notes ? notes.split('\n') : []), ...(tagTip && (rail || tip) ? [tagTip] : [])];
  return (
    <Tooltip content={rail ? (!tip && badge ? badge.label : name) : (tip ?? tagTip ?? '')} lines={rail && tip ? [tip, ...more] : more} placement="end" isDisabled={!rail && !tip && !tagTip}>
      {link}
    </Tooltip>
  );
});

/** Draw the desktop menu, collapsed rail or phone drawer from the served pages. */
export function Sidebar({ pages, nav = fullShellNav(), tabbed, collapsed, railOnly = false, onToggleCollapsed, onNavigate, onDismiss, drawer, offerUpgrade, handle, className }: SidebarProps) {
  const t = useStrings(strings);
  const n = useStrings(words);
  const ask = useAskDock();
  const path = usePathname();
  const { view } = useSearch();
  const hash = useLocationHash();
  const data = useShellData();
  const rail = collapsed && !drawer;
  const collapseKeys = useKeyshortcuts<HTMLButtonElement>('[');
  // The page groups scroll above the fixed foot on a short window: the current page's row is kept
  // in view there, scrolling the groups alone and only as far as needed, on arrival, when the form (rail) changes and
  // when the groups' box or a group in it changes size (the window's height also sets the row height, "Fluid
  // fit"; a group grows when a row or the "On <computer>" switch arrives after the first paint).
  const groupsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const groups = groupsRef.current;
    if (!groups) return;
    const keep = () => {
      const row = groups.querySelector('[aria-current="page"]')?.closest('li');
      if (!row) return;
      const box = row.getBoundingClientRect();
      const view = groups.getBoundingClientRect();
      if (box.top < view.top) groups.scrollTop -= view.top - box.top;
      else if (box.bottom > view.bottom) groups.scrollTop += Math.min(box.bottom - view.bottom, box.top - view.top);
    };
    keep();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(keep);
    ro.observe(groups);
    for (const g of groups.children) ro.observe(g);
    return () => ro.disconnect();
  }, [path, rail, drawer]);
  // The drawer leaves out what the tab bar draws now (after its cut, tabCut.ts).
  const bar = useBarTabs(nav, pages);
  const leaveOut = useMemo(() => (drawer ? (tabbed ?? bar.map((tab) => tab.page.id)) : NONE), [drawer, tabbed, bar]);
  const groups = useWithDashboards(useMemo(() => drawnGroups(nav, pages, leaveOut), [nav, pages, leaveOut]), pages);
  const tools = useMemo(() => moreTools(nav, pages, leaveOut), [nav, pages, leaveOut]);
  const askWaiting = useAskWaiting();
  // The pages' own counts: the shell's shared set (AppShell's NavTotalsProvider, which the phone bar reads too), else
  // this menu's own probes.
  const { totals, notes, probes } = useSharedNavTotals(pages);
  const computer = data.computers.find((c) => c.id === data.computerId);
  const buildLabel = computer ? t('nav.group.buildOn', { name: computer.name }) : t('nav.group.buildNone');
  // A label the nav gives: its own words in the language in use, else its key's words; null: the default words.
  const lang = hubLanguage();
  const named = (label: NavLabel): string | null =>
    labelText(label, lang) ?? (label !== 'default' && 'key' in label ? keyText(label.key, pages, t as (k: string) => string, n as (k: string) => string) : null);
  const groupLabel = (g: DrawnGroup): string | null =>
    g.kind === 'main' ? n('workspace') : g.kind === 'build' ? buildLabel : g.kind === 'account' ? t('nav.group.account') : g.kind === 'help' ? n('help') : named(g.label);
  // "On <computer>" opens the top bar's computer switcher (no second picker), once one is mounted
  // and there is a computer to choose; otherwise it stays plain text. In the phone drawer the drawer closes first so
  // the sheet's switcher it opens is on top.
  const switcherReady = useComputerSwitcherReady();
  const canSwitch = switcherReady && data.computers.length > 0;
  const openSwitcher = () => {
    if (!drawer) return openComputerSwitcher();
    onNavigate();
    requestAnimationFrame(() => openComputerSwitcher());
  };
  const help = groups.filter((g) => g.kind === 'help').flatMap((g) => g.entries);
  const billing = usePageLink('billing');
  const upgrade = offerUpgrade && billing ? billing.href + PLANS_TAIL : null;
  const serverHref = billing && (upgrade ?? billing.href + '?view=servers');
  // Upgrade is a specific Plans anchor. A bare Billing link still selects Plans & Billing.
  const serverCurrent = !!serverHref && (upgrade
    ? path === billing?.href && view === 'plans' && hash === 'plans'
    : path === serverHref || path.startsWith(`${serverHref}/`) || (path === billing?.href && view === 'servers'));
  const { pressed, press } = usePressedLink(path, serverCurrent, onNavigate);
  // A command entry is never the current page: its page's own entry is.
  const current = (e: DrawnEntry) => pressed ? pressed === e.href : e.exact ? path === e.href : !e.command && isCurrent(path, e.page) && !(serverCurrent && e.page.id === 'billing');
  // marks.bots: "row" puts the waiting count on the Bots row, "chip" on the chip above the groups, "none" nowhere.
  const botsMark = nav.marks.bots;
  const item = (e: DrawnEntry, asRail: boolean = rail) => {
    const page = e.page;
    const attention = page.id === 'bots' ? (botsMark === 'row' ? data.botsWaiting : undefined) : page.id === 'notifications' ? data.unread : undefined;
    const capped = page.id === 'bots' ? data.botsWaitingAtLeast : page.id === 'notifications' ? data.unreadCapped : undefined;
    const text = named(e.label) ?? (e.command ? makeT(page.strings)(e.command.label) : undefined);
    return (
      <li key={e.id}>
        <NavItem page={page} href={e.href} text={text} icon={e.icon} current={current(e)} rail={asRail} dot={page.id === 'ai' && askWaiting} attention={attention} capped={capped} total={totals[page.id]} notes={notes[page.id]} counts={nav.marks.counts} onNavigate={press} />
      </li>
    );
  };
  // A row of the rail's More tools panel: drawn with its words (the panel is no rail).
  const panelItem = (e: DrawnEntry) => item(e, false);
  // More tools (the served pages the nav lists nowhere): its rows are mounted only while it is open; it stays open while
  // the current page is in it. In the phone drawer they are always drawn, under a plain label: the drawer is the "more"
  // place already, and a closed group there would put every page in it one more tap away.
  const [moreOpen, setMoreOpen] = useState(false);
  const moreId = useId();
  const moreHasCurrent = tools.some((e) => isCurrent(path, e.page));
  // On the rail More tools is a button that opens its rows in a panel beside the rail (the next sibling of the button,
  // fixed, not a dialog); the rows are drawn only there, so they are no rows of the rail. (FULL has no More tools.)
  const moreShown = !rail && (!!drawer || moreOpen || moreHasCurrent);
  // The drawer's "AI panel" row (a phone's top bar has no button for it): in the computer's group, else in the first one.
  const askGroup = drawer && askOn() ? (groups.find((g) => g.kind === 'build') ?? groups.find((g) => g.kind !== 'help')) : undefined;
  const panel = useRailPanel(rail && tools.length > 0, path, groupsRef);
  // --nav-rows: the li rows drawn (the chip and the More tools header are not rows; their heights are in --nav-space).
  const rows = Math.max(1, groups.reduce((sum, g) => sum + g.entries.length, 0) + (moreShown ? tools.length : 0) + (billing ? 1 : 0));
  // The Bots chip: the waiting count above the groups, a link to Bots; its name is the words it shows.
  const botsPage = pages.find((p) => p.id === 'bots');
  const waitingBots = data.botsWaiting ?? 0;
  const chipCount = countText(waitingBots, !!data.botsWaitingAtLeast);
  const chipName = botsPage && botsMark === 'chip' && waitingBots > 0
    ? data.botsWaitingAtLeast
      ? t('bottom.botsWaitingAtLeast', { shown: chipCount, name: makeT(botsPage.strings)(botsPage.nav?.label ?? botsPage.title), count: Math.min(waitingBots, 99) })
      : t('bottom.botsWaiting', { count: chipCount, name: makeT(botsPage.strings)(botsPage.nav?.label ?? botsPage.title) })
    : null;
  // A typical sidebar fits about 40 characters over two lines. Keep longer names
  // on one line with the full label available on hover and keyboard focus.
  const compactHeading = buildLabel.length > 40;
  const machine = (
    <>
      <span className={s.machineIcon}>
        <Icon name="computer" />
        {shownStateOf(computer) === 'running' && <span className={s.live} />}
      </span>
      <span ref={measureHeading} className={s.groupSwitchText} data-compact={compactHeading || undefined}>
        <bdi>{buildLabel}</bdi>
      </span>
    </>
  );
  return (
    <nav
      data-hub-sidebar=""
      // The drawer's columns (the nav's drawerCols): 1, 2, or "auto" (two, one under 360 px).
      data-cols={drawer ? nav.drawerCols : undefined}
      className={cx(s.sidebar, rail && s.rail, rail && railOnly && s.railOnly, drawer && s.drawer, className)} style={{ '--nav-rows': rows } as CSSProperties} aria-label={t('nav.label')}>
      {/* Draw nothing: the counts' probes when no shared set reads them. */}
      {probes}
      {/* First, so the foot stays the nav's last block (the lines and fluid fit read it there). */}
      {!drawer && handle}
      <div className={s.brand}>
        {/* The kit's brand: the Hoody Hub lockup. The rail keeps the 24 px mark alone (on a touch
            screen too: Expand takes its own band under this row) and the name, hidden, as the open sidebar has it. */}
        <BrandMark words={!rail} className={s.logo} />
        {rail && (
          <span className={SR_ONLY}>
            {t('brand')}
            {' '}
            {t('hub')}
          </span>
        )}
        {drawer && <IconButton icon="x" label={t('nav.close')} onPress={onDismiss ?? onNavigate} data-hub-drawer-close="" />}
        {!drawer && !railOnly && (
          // The chevron points toward the edge the sidebar folds to: the start edge. The icon itself mirrors in a right-to-left
          // page (kit Icon), so nothing here reads the direction.
          <span className={s.collapse}>
            <IconButton ref={collapseKeys} icon={rail ? 'chevron-right' : 'chevron-left'} label={rail ? t('nav.expand') : t('nav.collapse')} size="xs" variant="secondary" tooltipPlacement="end" onPress={onToggleCollapsed} />
          </span>
        )}
      </div>
      {chipName && botsPage && (
        // A status link, not a nav entry: no aria-current (the Bots entry has it). The rail shows the icon and the count.
        <AriaLink href={botsPage.path} className={cx(s.item, s.chip)} data-hub-bots-chip="" aria-label={rail ? chipName : undefined} onPress={(event) => press(botsPage.path, event)} onPressStart={() => preloadPage(botsPage)}>
          <span className={s.itemIconWrap}>
            <Icon name="hoody-bots" />
            {rail && <CountMark n={waitingBots} capped={!!data.botsWaitingAtLeast} tone="accent" className={s.chipCount} />}
          </span>
          {!rail && <span className={s.itemLabel}>{chipName}</span>}
        </AriaLink>
      )}
      <div ref={groupsRef} className={s.groups}>
        {groups.map((group) => {
          const g = group.kind;
          if (g === 'help') return null;
          const label = groupLabel(group);
          return (
            <div key={group.key} className={cx(s.group, g === 'build' && s.machine, g === 'account' && s.account)} role={label ? 'group' : undefined} aria-label={label ?? undefined}>
              {g === 'build' && !rail && label && (canSwitch ? (
                <Tooltip content={label} placement="end" isDisabled={!compactHeading} data-hub-computer-tip="">
                  <AriaButton className={s.groupSwitch} onPress={openSwitcher}>
                    {machine}
                    <span className={SR_ONLY}>{t('keys.computer')}</span>
                    <Icon name="chevrons-up-down" size="sm" />
                  </AriaButton>
                </Tooltip>
              ) : <div className={s.groupSwitch}>{machine}</div>)}
              {!rail && label && (g === 'account' || g === 'generic' || (drawer && g === 'main')) && (
                <div className={s.groupLabel} aria-hidden="true">{label}</div>
              )}
              <ul className={s.list}>
                {group.entries.map((e) => item(e))}
                {group === askGroup && (
                  <li>
                    <AriaButton className={s.item} onPress={() => { onNavigate(); ask.open(); }}>
                      <Icon name="panel-right" />
                      {/* A label as the rows' own, so a long one wraps inside its cell as theirs do. */}
                      <span className={s.itemLabel}>{n('dock')}</span>
                    </AriaButton>
                  </li>
                )}
              </ul>
            </div>
          );
        })}
        {tools.length > 0 && !rail && (
          <div className={cx(s.group, s.more)} role="group" aria-label={t('nav.moreTools')}>
            {drawer ? (
              <div className={s.groupLabel} aria-hidden="true">{t('nav.moreTools')}</div>
            ) : (
              <AriaButton className={cx(s.item, s.moreHead)} aria-expanded={moreShown} aria-controls={moreId} onPress={() => setMoreOpen(!moreShown)}>
                <span className={s.itemIconWrap}>
                  <Icon name={moreShown ? 'chevron-down' : 'chevron-right'} />
                </span>
                <span className={s.itemLabel}>{t('nav.moreTools')}</span>
              </AriaButton>
            )}
            {moreShown && (
              <ul id={moreId} className={s.list}>
                {tools.map((e) => item(e))}
              </ul>
            )}
          </div>
        )}
        {tools.length > 0 && rail && (
          <div className={cx(s.group, s.more)} role="group" aria-label={t('nav.moreTools')}>
            <Tooltip content={t('nav.moreTools')} placement="end" isDisabled={panel.open}>
              <AriaButton
                ref={panel.button}
                className={cx(s.item, s.moreHead, moreHasCurrent && s.current)}
                aria-expanded={panel.open}
                aria-controls={moreId}
                aria-label={t('nav.moreTools')}
                onPress={panel.toggle}
              >
                <span className={s.itemIconWrap}>
                  <Icon name="apps" />
                </span>
              </AriaButton>
            </Tooltip>
            {panel.open && (
              <div id={moreId} ref={panel.panel} className={s.morePanel} data-hub-overlay="nav-more" style={{ insetBlockStart: panel.top }}>
                <ul className={s.list}>{tools.map(panelItem)}</ul>
              </div>
            )}
          </div>
        )}
      </div>
      <div className={s.foot} role="group" aria-label={n('help')}>
        <ul className={s.list}>
          {serverHref && (
            <li>
              <ServerItem current={pressed ? pressed === serverHref : serverCurrent} upgrade={!!upgrade} href={serverHref} label={upgrade ? n('upgrade') : t('nav.rent')} rail={rail} onNavigate={press} />
            </li>
          )}
          {help.map((e) => item(e))}
        </ul>
      </div>
    </nav>
  );
}
