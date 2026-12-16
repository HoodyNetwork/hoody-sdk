// The desktop menu and icon rail use the same ordered groups. On a phone the four
// destinations on the tab bar stay there. More shows every other link in the same order.
import { Button as AriaButton, Link as AriaLink, type PressEvent } from 'react-aria-components';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { IconButton, cx } from '@kit/controls/Button';
import { SR_ONLY } from '@kit/controls/SrOnly';
import { BrandMark } from '@kit/data/BrandMark';
import { Icon } from '@kit/icons';
import { Tooltip } from '@kit/overlays/Popover';
import { useKeyshortcuts } from '@kit/keyshortcuts';
import { askOn, useAskDock } from '@kit/ask';
import { useHiddenNow, useLiveRoute, useLocationHash, usePathname, useSearch } from '@kit/nav';
import type { NavGroup, PageManifest } from '@kit/page';
import { makeT, useStrings } from '@kit/strings';
import { useAskWaiting } from '../ask';
import { BOTTOM_TABS } from './BottomNav';
import words from './navigation/strings.en.json';
import { countText, useShellData } from './context';
import { CountMark } from './CountMark';
import { navEntries, PLANS_TAIL } from './nav';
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

const GROUPS: readonly NavGroup[] = ['main', 'build', 'account'];

export interface SidebarProps {
  pages: readonly PageManifest[];
  collapsed: boolean;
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
  current: boolean;
  rail: boolean;
  total?: number;
  attention?: number;
  dot?: boolean;
  capped?: boolean;
  onNavigate: PressLink;
}

// Pass only the numbers this row shows. A route change normally updates two links.
const NavItem = memo(function NavItem({ page, current, rail, total, attention = 0, dot, capped, onNavigate }: NavItemProps) {
  const pt = makeT(page.strings);
  const t = useStrings(strings);
  const label = pt(page.nav?.label ?? page.title);
  const nc = page.navCount;
  let badge: NavBadge | undefined;
  if (dot) {
    badge = { count: 0, text: t('nav.waiting'), tone: 'needs', dot: true, label: t('nav.badge.aiWaiting', { name: label }) };
  } else if (attention > 0) {
    const name = label;
    const text = countText(attention, capped);
    if (page.id === 'bots') {
      badge = { count: attention, text, capped, tone: 'needs', label: capped ? t('nav.badge.waitingAtLeast', { name, shown: text, count: Math.min(attention, 99) }) : t('nav.badge.waiting', { name, count: text }) };
    } else {
      badge = { count: attention, text, capped, tone: 'unread', label: t('nav.badge.unread', { name, count: text }) };
    }
  } else if (nc && total) {
    badge = { count: total, text: countText(total), tone: nc.unread ? 'unread' : 'count', label: pt(nc.label, { name: label, count: total }), tip: pt(nc.tip, { count: total }) };
  }
  const waiting = badge?.dot && !rail ? badge : undefined;
  const link = (
    <AriaLink
      href={page.path}
      className={cx(s.item, current && s.current)}
      data-activity={badge?.tone}
      aria-current={current ? 'page' : undefined}
      aria-label={badge ? badge.label : rail ? label : undefined}
      onPress={(event) => onNavigate(page.path, event)}
      // The page's view loads while the pointer rests on its link, the link has focus, or a press starts.
      onHoverStart={() => preloadPage(page)}
      onFocus={() => preloadPage(page)}
      onPressStart={() => preloadPage(page)}
    >
      <span className={s.itemIconWrap}>
        <Icon name={page.nav?.icon ?? 'apps'} />
        {/* A page's own count is not an alert: the rail shows it in the tooltip, never as a dot. */}
        {badge && badge.tone !== 'count' && <span className={cx(s.railDot, badge.tone === 'needs' && s.needs)} aria-hidden="true" />}
      </span>
      <span className={s.itemLabel}>{label}</span>
      {waiting?.text && <> <span className={s.attention} aria-hidden="true">{waiting.text}</span></>}
      {/* The name starts with the words the item shows, its count included (Label in Name): a space keeps the label
          and the count apart in the text tools read (a flex box draws none). */}
      {badge && !badge.dot && ' '}
      {badge && !badge.dot && (
        <CountMark n={badge.count} capped={badge.capped} tone={badge.tone === 'needs' ? 'accent' : 'neutral'} className={s.count} />
      )}
    </AriaLink>
  );
  const tip = badge?.tip;
  // A counted item keeps its tooltip wrapper while its count comes and goes, so the link is never remounted (focus stays).
  // On the rail the tip is the name, then the count sentence on its own line; in the open sidebar the count sentence.
  if (!rail && !tip && !page.navCount) return link;
  return (
    <Tooltip content={rail ? (!tip && badge ? badge.label : label) : (tip ?? '')} lines={rail && tip ? [tip] : undefined} placement="end" isDisabled={!rail && !tip}>
      {link}
    </Tooltip>
  );
});

/** Draw the desktop menu, collapsed rail or phone drawer from the served pages. */
export function Sidebar({ pages, collapsed, onToggleCollapsed, onNavigate, onDismiss, drawer, offerUpgrade, handle, className }: SidebarProps) {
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
  const entries = useMemo(() => navEntries(pages).filter(({ page }) =>
    page.id !== 'market' && !(drawer && BOTTOM_TABS.some((tab) => tab.id === page.id)),
  ), [pages, drawer]);
  const inGroup = (g: NavGroup) => entries.filter((e) => e.group === g).map((e) => e.page);
  const askWaiting = useAskWaiting();
  // The pages' own counts: the shell's shared set (AppShell's NavTotalsProvider, which the phone bar reads too), else
  // this menu's own probes.
  const { totals, probes } = useSharedNavTotals(pages);
  const computer = data.computers.find((c) => c.id === data.computerId);
  const buildLabel = computer ? t('nav.group.buildOn', { name: computer.name }) : t('nav.group.buildNone');
  const groupLabel = (g: NavGroup): string =>
    g === 'main' ? n('workspace') : g === 'build' ? buildLabel : t('nav.group.account');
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
  const help = inGroup('help');
  const rentLink = usePageLink('market');
  const billing = usePageLink('billing');
  const upgrade = offerUpgrade && billing ? billing.href + PLANS_TAIL : null;
  const serverHref = rentLink && (upgrade ?? rentLink.href);
  // Upgrade is a specific Plans anchor. A bare Billing link still selects Plans & Billing.
  const serverCurrent = !!serverHref && (upgrade
    ? path === billing?.href && view === 'plans' && hash === 'plans'
    : path === serverHref || path.startsWith(`${serverHref}/`) || (path === billing?.href && view === 'servers'));
  const { pressed, press } = usePressedLink(path, serverCurrent, onNavigate);
  const current = (page: PageManifest) => pressed ? pressed === page.path : isCurrent(path, page) && !(serverCurrent && page.id === 'billing');
  const item = (page: PageManifest) => {
    const attention = page.id === 'bots' ? data.botsWaiting : page.id === 'notifications' ? data.unread : undefined;
    const capped = page.id === 'bots' ? data.botsWaitingAtLeast : page.id === 'notifications' ? data.unreadCapped : undefined;
    return (
      <li key={page.id}>
        <NavItem page={page} current={current(page)} rail={rail} dot={page.id === 'ai' && askWaiting} attention={attention} capped={capped} total={totals[page.id]} onNavigate={press} />
      </li>
    );
  };
  const rows = Math.max(1, entries.length + (rentLink ? 1 : 0));
  // A typical sidebar fits about 40 characters over two lines. Keep longer names
  // on one line with the full label available on hover and keyboard focus.
  const compactHeading = buildLabel.length > 40;
  const machine = (
    <>
      <span className={s.machineIcon}>
        <Icon name="display" />
        {computer?.running && <span className={s.live} />}
      </span>
      <span ref={measureHeading} className={s.groupSwitchText} data-compact={compactHeading || undefined}>
        <bdi>{buildLabel}</bdi>
      </span>
    </>
  );
  return (
    <nav data-hub-sidebar="" className={cx(s.sidebar, rail && s.rail, drawer && s.drawer, className)} style={{ '--nav-rows': rows } as CSSProperties} aria-label={t('nav.label')}>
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
        {drawer && <IconButton icon="x" label={t('nav.close')} onPress={onDismiss ?? onNavigate} />}
        {!drawer && (
          // The chevron points toward the edge the sidebar folds to: the start edge. The icon itself mirrors in a right-to-left
          // page (kit Icon), so nothing here reads the direction.
          <span className={s.collapse}>
            <IconButton ref={collapseKeys} icon={rail ? 'chevron-right' : 'chevron-left'} label={rail ? t('nav.expand') : t('nav.collapse')} size="xs" variant="secondary" tooltipPlacement="end" onPress={onToggleCollapsed} />
          </span>
        )}
      </div>
      <div ref={groupsRef} className={s.groups}>
        {GROUPS.map((g) => {
          const group = inGroup(g);
          if (group.length === 0) return null;
          const label = groupLabel(g);
          return (
            <div key={g} className={cx(s.group, g === 'build' && s.machine, g === 'account' && s.account)} role="group" aria-label={label}>
              {g === 'build' && !rail && (canSwitch ? (
                <Tooltip content={label} placement="end" isDisabled={!compactHeading} data-hub-computer-tip="">
                  <AriaButton className={s.groupSwitch} onPress={openSwitcher}>
                    {machine}
                    <span className={SR_ONLY}>{t('keys.computer')}</span>
                    <Icon name="chevrons-up-down" size="sm" />
                  </AriaButton>
                </Tooltip>
              ) : <div className={s.groupSwitch}>{machine}</div>)}
              {!rail && (g === 'account' || (drawer && g === 'main')) && (
                <div className={s.groupLabel} aria-hidden="true">{label}</div>
              )}
              <ul className={s.list}>
                {group.map(item)}
                {g === 'build' && drawer && askOn() && (
                  <li>
                    <AriaButton className={s.item} onPress={() => { onNavigate(); ask.open(); }}>
                      <Icon name="panel-right" />
                      {n('dock')}
                    </AriaButton>
                  </li>
                )}
              </ul>
            </div>
          );
        })}
      </div>
      <div className={s.foot} role="group" aria-label={n('help')}>
        <ul className={s.list}>
          {serverHref && (
            <li>
              <ServerItem current={pressed ? pressed === serverHref : serverCurrent} upgrade={!!upgrade} href={serverHref} label={upgrade ? n('upgrade') : t('nav.rent')} rail={rail} onNavigate={press} />
            </li>
          )}
          {help.map(item)}
        </ul>
      </div>
    </nav>
  );
}
