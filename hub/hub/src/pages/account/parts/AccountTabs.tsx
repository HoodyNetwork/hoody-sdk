// The page's views, as tabs in its head at every width: the left menu has one row for the page.
// Keep the settings mounted across a change of view. Their in-flight reads, table pages and pending
// outcomes belong to the whole visit. Only the selected region is visible or in the focus order.
import { CardScope, Faq, scrollSettingsSection, Tabs, useGo, useLocationHash, usePageLink, useSearch, useSearchParam, useStrings, type PixelSignName, type SettingsPageProps } from '@kit';
import { Area, Areas, LookPage, PageLead } from '@kit/look';
import { useEffect, useRef, type ReactNode } from 'react';
import { links as keyLinks } from '../../keys/links';
import strings from '../strings.en.json';
import m from './AccountTabs.module.css';
import { EndOthers } from './SecuritySummary';

const tabs = ['security', 'profile', 'sessions', 'ssh', 'browser'] as const;

const places = {
  security: ['security', 'password', 'two-step', 'passcode', 'faq'],
  // 'elsewhere': old links land on Profile; the places it listed stand in the menu.
  profile: ['profile', 'emails', 'elsewhere', 'delete'],
  sessions: ['sessions', 'history'],
  ssh: ['ssh'],
  // How long an agent stays signed in from this browser is kept in this browser too.
  browser: ['browser', 'agent-sign-in', 'theme', 'app', 'wipe'],
};

/** Each section's sign in the head of its area. */
const SIGNS: Readonly<Record<string, PixelSignName>> = {
  security: 'shield',
  profile: 'account',
  emails: 'mail',
  sessions: 'computer',
  history: 'clock',
  ssh: 'key',
  browser: 'window',
  app: 'screen',
};

/** The sentence under each view's title, and what its first area is called: never the title once more. */
const LEADS = { profile: 'lead.profile', sessions: 's.lead', ssh: 'k.lead', browser: 'w.sectionLead' } as const;
const FIRST = { security: 'access.how', profile: 'area.profile', sessions: 'access.devices', ssh: 'area.ssh', browser: 'area.browser' } as const;

function tabFor(place: string) {
  return tabs.find((tab) => places[tab].includes(place));
}

function destination(search: Readonly<Record<string, string>>, anchor: string, overlayOpen: boolean) {
  // A refused sheet or a stale session id must not pin the reader to one tab.
  if (!overlayOpen) {
    if (tabFor(anchor)) return anchor;
    if (search.section && tabFor(search.section)) return search.section;
  }
  if (search.end) return 'sessions';
  if (search.sheet === 'name' || search.sheet === 'email') return 'profile';
  if (search.sheet === 'wipe') return 'wipe';
  if (search.sheet?.startsWith('lock-')) return 'passcode';
  if (search.sheet === 'password') return 'password';
  if (['setup', 'codes', 'off', 'gate-off'].includes(search.sheet ?? '')) return 'two-step';
  if (__HUB_DESIGNER__ && search.make !== undefined) return 'theme';
  if (search.history || search.histhistory || search.histpage || search.histsort || search.histq) return 'history';
  if (search.keyspage || search.keyssort || search.keysq) return 'ssh';
  if (search.state || search.page || search.sort || search.q) return 'sessions';
  return 'security';
}

export interface AccountTabsProps extends Pick<SettingsPageProps, 'sections' | 'notice' | 'faq'> {
  overlayOpen?: boolean;
  /** Is the account safe, and what to do: it leads the first view. */
  review: ReactNode;
  /** Everyone and everything with access. */
  access: ReactNode;
  onEndOthers: () => void;
}

/** SSH keys have one page, under Keys: an old link to them here goes there. Without that page they keep their view here. */
export function AccountTabs(props: AccountTabsProps) {
  const search = useSearch();
  const anchor = useLocationHash().replace(/^(hub-set-|section[-=])/, '');
  const moved = usePageLink('keys')?.kind === 'hub';
  if (moved && destination(search, anchor, props.overlayOpen ?? false) === 'ssh') return <ToSshKeys />;
  return <Views {...props} withSsh={!moved} />;
}

function ToSshKeys() {
  const go = useGo();
  // A link that names a computer keeps it.
  const { computer } = useSearch();
  const to = computer ? keyLinks.sshOf(computer) : keyLinks.ssh;
  useEffect(() => go(to, { replace: true }), [go, to]);
  return null;
}

function Views({ sections, notice, faq, overlayOpen = false, review, access, onEndOthers, withSsh }: AccountTabsProps & { withSsh: boolean }) {
  const t = useStrings(strings);
  const search = useSearch();
  const hash = useLocationHash();
  const [, select] = useSearchParam('section');
  const anchor = hash.replace(/^(hub-set-|section[-=])/, '');
  // End pressed on the first tab asks over that tab; a link that names a session opens the full list under the question.
  const shown = useRef<string | undefined>(undefined);
  const wanted = destination(search, anchor, overlayOpen);
  const place = search.end && wanted === 'sessions' && shown.current === 'security' ? 'security' : wanted;
  const active = tabFor(place) ?? 'security';
  useEffect(() => {
    shown.current = active;
  }, [active]);
  const root = useRef<HTMLDivElement>(null);
  const section = (id: string) => sections.find((s) => s.id === id);
  const items = tabs.filter((id) => withSsh || id !== 'ssh').map((id) => ({ id, label: id === 'security' ? t('access.tab') : id === 'ssh' ? t('access.ssh') : section(id)!.title }));
  const available = Boolean(section(place) || sections.some((s) => s.also?.includes(place) || s.more?.some((row) => row.id === place)) || place === 'faq');

  // A direct sheet or anchor link needs its parent tab after the sheet closes or a table edits the URL.
  useEffect(() => {
    if (hash.startsWith('faq-') || search.section === place || (hash && !tabFor(anchor))) return;
    if (overlayOpen && search.section && tabFor(search.section) === active) return;
    if (hash || overlayOpen || (!search.section && place !== 'security')) {
      select(place, { replace: true, keepScroll: true });
    }
  }, [place, search.section, active, overlayOpen, hash, anchor, select]);

  useEffect(() => {
    if (!available || hash.startsWith('faq-') || overlayOpen) return;
    const host = root.current;
    if (!host) return;
    const target = Array.from(host.querySelectorAll<HTMLElement>('[data-section], [data-place]'))
      .find((el) => el.dataset.section === place || el.dataset.place === place);
    if (!target) return;
    // A link can hide the tab that held focus. Leave focus at its destination: on its heading, where it has one.
    if (search.section && document.activeElement === document.body) {
      const goal = target.querySelector<HTMLElement>('h2') ?? target;
      if (!goal.hasAttribute('tabindex')) goal.tabIndex = -1;
      goal.focus({ preventScroll: true });
    }
    if (place === active) {
      if (search.section) scrollSettingsSection(host.closest<HTMLElement>('[data-page-body]'), false);
      return;
    }
    const land = () => scrollSettingsSection(target, false);
    land();
    // The lists above Agent sign-in and History can grow after the first landing.
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(land);
    observer.observe(host);
    const stop = () => observer.disconnect();
    const timer = window.setTimeout(stop, 4000);
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    for (const event of events) host.addEventListener(event, stop);
    return () => {
      stop();
      window.clearTimeout(timer);
      for (const event of events) host.removeEventListener(event, stop);
    };
  }, [place, active, available, hash, search.section, overlayOpen]);

  const tail = (id: string) => section(id)?.more?.map((row) => <div key={row.id} data-section={row.id} tabIndex={-1}>{row.content}</div>);
  /** One section as an area. Setting rows run to its edges; a list keeps the area's inset and its own toolbar. */
  const part = (id: string, withTail = false, after?: ReactNode) => {
    const s = section(id);
    if (!s) return null;
    return (
      <div className={id === 'security' ? `${m.part} ${m.own}` : m.part} data-section={id} tabIndex={-1}>
        <Area flush sign={id === 'security' ? 'lock' : SIGNS[id]} title={id in FIRST ? t(FIRST[id as keyof typeof FIRST]) : s.title} note={id in FIRST || id === 'app' /* its row says it */ ? undefined : s.description} action={id === 'sessions' ? <EndOthers onPress={onEndOthers} /> : undefined}>
          <div className={s.wide ? m.table : m.rows}>
            {s.wide ? <CardScope>{s.content}</CardScope> : s.content}
            {after}
            {withTail && tail(id)}
          </div>
        </Area>
      </div>
    );
  };
  // The one thing here that takes something away has a card of its own, beside the app.
  const wipe = section('browser')?.more ? (
    <div className={m.part}>
      <Area flush sign="folder" title={t('area.wipe')}>
        <div className={m.rows}>{tail('browser')}</div>
      </Area>
    </div>
  ) : null;
  const panels = {
    security: <>{review}<Areas>{access}{part('security')}</Areas></>,
    profile: <>{part('profile', true)}{part('emails')}</>,
    sessions: <>{part('sessions')}{part('history')}</>,
    ssh: part('ssh'),
    browser: (
      <>
        {part('browser', false, <div data-section="agent-sign-in" tabIndex={-1} className={m.within}>{section('agent-sign-in')?.content}</div>)}
        {part('theme')}
        {section('app') ? <Areas split="1-1">{part('app')}{wipe}</Areas> : wipe}
      </>
    ),
  };
  return (
    <LookPage>
      <PageLead
        tabs={<Tabs label={t('lead.views')} items={items} value={active} onChange={(id) => { if (id !== active) select(id); }} shown={items.length} />}
        title={items.find((x) => x.id === active)!.label}
        why={active === 'security' ? t('access.lead') : t(LEADS[active])}
        scene="account"
        sign={SIGNS[active]}
      />
      <div ref={root} className={m.stack}>
        <div className={m.notice}>{notice}</div>
        {items.map(({ id, label }) => (
          <div key={id} role="tabpanel" aria-label={label} hidden={active !== id} className={m.stack}>{panels[id]}</div>
        ))}
        {faq && <div data-section="faq"><Faq faq={faq} asked={place === 'faq' ? 1 : 0} /></div>}
      </div>
    </LookPage>
  );
}
