// Phone navigation shares the sidebar's counts. AI shows activity or a waiting dot.
// More signals unread items on pages outside the visible tabs. The tabs, their marks and whether More is drawn come
// from the nav (navDoc.ts; FULL's by default).
import { Button as AriaButton, Link as AriaLink } from 'react-aria-components';
import { useMemo } from 'react';
import { PixelSign } from '@kit';
import { pageSign } from './nav';
import { useAskDock } from '@kit/ask';
import { useAskActivityLabel, useAskWaiting } from '../ask';
import { cx } from '@kit/controls/Button';
import { Icon, type IconName } from '@kit/icons';
import { hubLanguage } from '@kit/lang';
import { usePathname } from '@kit/nav';
import type { PageManifest } from '@kit/page';
import { makeT, useStrings } from '@kit/strings';
import { askButtonName } from './askName';
import { warmAsk } from './askWarm';
import { countText, useShellData } from './context';
import { CountMark } from './CountMark';
import { unreadCounted, useSharedNavTotals } from './navCount';
import { fullShellNav, labelText, type ShellNav } from './navDoc';
import { useBarTabs } from './tabCut';
import { preloadPage } from './preload';
import strings from './strings.en.json';
import s from './BottomNav.module.css';

/** Full's tabs. The page manifest supplies each visible tab's translated label and path. */
export const BOTTOM_TABS: readonly { id: string; icon: IconName }[] = [
  { id: 'home', icon: 'hoody-bots' },
  { id: 'bots', icon: 'hoody-bots' },
  { id: 'ai', icon: 'hoody-ai' },
  { id: 'computers', icon: 'hoody-virtual-server' },
];

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`) || (base === '/overview' && (path === '/' || path === ''));

/** `inert`: behind the open phone More drawer (its scrim covers the bar): out of Tab order and of the accessibility tree. */
export function BottomNav({ pages, nav = fullShellNav(), onMore, moreOpen, className, inert = false }: { pages: readonly PageManifest[]; nav?: ShellNav; onMore: () => void; moreOpen: boolean; className?: string; inert?: boolean }) {
  const t = useStrings(strings);
  const path = usePathname();
  const ask = useAskDock();
  const full = nav === fullShellNav();
  const { botsWaiting, botsWaitingAtLeast, waitingChats } = useShellData();
  const askWaiting = useAskWaiting() || (full && !!waitingChats?.length);
  const act = useAskActivityLabel();
  const askRunning = !ask.isOpen && act.label ? act.activity?.running ?? 0 : 0;
  // As the top bar's (askButtonName): the waiting words name the AI tab themselves ("AI, waiting for you").
  const askName = askButtonName({ ask: t('top.ask'), waiting: t('top.askWaiting') }, askWaiting, askRunning ? act.label : '', !!act.activity?.waiting);
  const waiting = botsWaiting ?? 0;
  const atLeast = !!botsWaitingAtLeast;
  const lang = hubLanguage();
  // The tabs that fit now (tabCut.ts); the ones cut are in the drawer.
  const bar = useBarTabs(nav, pages);
  const tabs = useMemo(
    () => bar.map(({ page: p, label, icon }) => ({ id: p.id, icon, page: p, path: p.path, text: labelText(label, lang) ?? makeT(p.strings)(p.nav?.label ?? p.title) })),
    [bar, lang],
  );
  const onTab = tabs.some((tab) => under(path, tab.path));
  // marks: "none" draws no count; Bots "none" no waiting count on its tab; counts "dot" the dot in place of the number.
  const counts = nav.marks.counts;
  const botsCount = nav.marks.bots !== 'none' && counts !== 'none';
  // The pages behind More that count unread items: any such count above 0 lights More's dot.
  const behindMore = useMemo(() => unreadCounted(pages).filter((p) => !tabs.some((tab) => tab.id === p.id)), [pages, tabs]);
  const { totals, probes } = useSharedNavTotals(behindMore);
  const moreCounts = counts !== 'none' && behindMore.some((p) => (totals[p.id] ?? 0) > 0);
  return (
    <nav className={cx(s.bar, full && s.full, className)} data-hub-tabbar="" aria-label={t('bottom.label')} hidden={ask.isOpen} inert={inert}>
      {tabs.map((tab) => {
        const sign = full && pageSign[tab.id];
        const current = !ask.isOpen && !moreOpen && under(path, tab.path);
        const needs = botsCount && tab.id === 'bots' && waiting > 0;
        const needsDot = needs && (full || counts === 'dot');
        const count = countText(waiting, atLeast);
        // Full keeps a pending request visible even while another chat runs.
        const ai = tab.id === 'ai';
        const aiRunning = ai ? askRunning : 0;
        const aiWaiting = ai && (full || !aiRunning) && askWaiting;
        return (
          <AriaLink
            key={tab.id}
            href={tab.path}
            className={cx(s.tab, current && s.current)}
            aria-current={current ? 'page' : undefined}
            // WCAG 2.5.3: the name starts with the words drawn, in their order (the count badge, then the label), as
            // the sidebar's badged links do; the badge is aria-hidden, so the name carries it.
            aria-label={
              needs
                ? full ? t('nav.badge.aiWaiting', { name: tab.text }) : atLeast
                  ? t('bottom.botsWaitingAtLeast', { shown: count, name: tab.text, count: Math.min(waiting, 99) })
                  : t('bottom.botsWaiting', { count, name: tab.text })
                : aiRunning
                  ? t('bottom.aiRunning', { count: countText(aiRunning), name: askName })
                  : aiWaiting
                    ? askName
                    : undefined
            }
            onPress={ask.close}
            // A tap loads the page's view from the moment the finger goes down.
            onPressStart={() => {
              preloadPage(tab.page);
              // The AI tab also warms the Agent dock's panel chunk (the conversation UI the AI page shares).
              if (ai) warmAsk();
            }}
          >
            <span className={s.icon}>
              {sign ? <PixelSign name={sign} /> : <Icon name={tab.icon} />}
              {needs && !needsDot && <CountMark n={waiting} capped={atLeast} tone="accent" className={s.count} />}
              {needsDot && <span className={s.dot} aria-hidden="true" />}
              {aiRunning > 0 && <CountMark n={aiRunning} tone="accent" className={s.count} />}
              {aiWaiting && <span className={s.dot} aria-hidden="true" />}
            </span>
            {/* reason: a space between the badge and the label, so the text tools read is "2 Bots", not "2Bots" */}
            {((needs && !needsDot) || aiRunning > 0) && ' '}
            <span className={s.label}>{tab.text}</span>
          </AriaLink>
        );
      })}
      {probes}
      {nav.more !== 'none' && (
        <AriaButton className={cx(s.tab, (moreOpen || (!onTab && !ask.isOpen)) && s.current)} aria-expanded={moreOpen} aria-label={moreCounts ? t('bottom.moreUnread') : undefined} onPress={onMore}>
          <span className={s.icon}>
            {full ? <PixelSign name="hub" /> : <Icon name="menu" />}
            {moreCounts && <span className={cx(s.dot, s.dotCount)} aria-hidden="true" />}
          </span>
          <span className={s.label}>{t('bottom.more')}</span>
        </AriaButton>
      )}
    </nav>
  );
}
