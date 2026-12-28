// The Email page: a rail (Compose and the sections Mail, Addresses, Domains, Forwarding, Webhooks, Senders, Usage) beside
// the shown screen. Narrow, one at a time: the section strip above the screen. Each screen is one part; the compose
// drawer and the held-send bands live here so a send that may have gone through stays in reach from every screen.
import {
  ContentRegion, DetailPage, ListDetailPage, PaneSeparator, RailFrame, RailNav, RailPane, Select, TablePage, matchScreen, useContainerNarrow, useElementWidth,
  useDrawerParam, useGo, usePaneWidth, useSearchParam, useSubPath, useStrings, Button, type PaneRange, type RailNavItem,
} from '@kit';
import { use, useEffect, useMemo, useRef, type FulfilledReactPromise, type PendingReactPromise, type RejectedReactPromise } from 'react';
import { hostEnv, useMailSummary } from '@core';
import { heldEverywhere, parseSummary, sendingMode } from './logic';
import { ONE_PANE_MAX_PX } from './onePane';
import { DomainsFailed, NotYetState, composeWait, domainsDown, mailNotYet, receiveOnlyText, sectionStrip, sharedToSendFrom, useFreeServerWay, useMailCtx } from './parts/common';
import { sendOff } from './parts/access.pure';
import { ComposeHost, ComposeScope } from './parts/Compose';
import { MailboxRail, type MailboxRailProps } from './parts/MailboxRail';
import s from './parts/MailList.module.css';
import { MailList } from './parts/MailList';
import { useRegionHeight } from './regionHeight';
import { SCREENS } from './screens';
import strings from './strings.en.json';
import type * as AddressesPart from './parts/Addresses';
import type * as DomainsPart from './parts/Domains';
import type * as ForwardingPart from './parts/Forwarding';
import type * as HooksPart from './parts/Hooks';
import type * as MailboxPart from './parts/MailboxSettings';
import type * as SendersPart from './parts/Senders';
import type * as UsagePart from './parts/Usage';

// The settings screens (addresses, domains, forwarding, webhooks, senders, usage, a mailbox's settings) are chunks of
// their own: the inbox, the reader and Compose draw without them. They are fetched once the page has drawn; a visit to a
// settings screen before they are here waits for them as a page waits for its own chunk (the page shown stays until it
// can draw at once). The promise carries React's thenable fields, so once loaded a screen draws in the same pass.
type SettingsParts = {
  Addresses: typeof AddressesPart.Addresses;
  MailboxSettings: typeof MailboxPart.MailboxSettings;
  Domains: typeof DomainsPart.Domains;
  DomainDetail: typeof DomainsPart.DomainDetail;
  Forwarding: typeof ForwardingPart.Forwarding;
  Hooks: typeof HooksPart.Hooks;
  HookDetail: typeof HooksPart.HookDetail;
  Senders: typeof SendersPart.Senders;
  UsageScreen: typeof UsagePart.UsageScreen;
};
type SettingsLoad = Promise<SettingsParts> & (PendingReactPromise<SettingsParts> | FulfilledReactPromise<SettingsParts> | RejectedReactPromise<SettingsParts>);
type Tracked = Promise<SettingsParts> & { status: SettingsLoad['status']; value?: SettingsParts; reason?: unknown };
let settingsLoad: SettingsLoad | undefined;
function loadSettings(): SettingsLoad {
  if (settingsLoad) return settingsLoad;
  const p = Promise.all([
    import('./parts/Addresses'), import('./parts/MailboxSettings'), import('./parts/Domains'), import('./parts/Forwarding'),
    import('./parts/Hooks'), import('./parts/Senders'), import('./parts/Usage'),
  ]).then(([a, mb, d, f, h, se, u]) => ({
    Addresses: a.Addresses, MailboxSettings: mb.MailboxSettings, Domains: d.Domains, DomainDetail: d.DomainDetail, Forwarding: f.Forwarding,
    Hooks: h.Hooks, HookDetail: h.HookDetail, Senders: se.Senders, UsageScreen: u.UsageScreen,
  })) as Tracked;
  p.status = 'pending';
  p.then(
    (value) => {
      p.status = 'fulfilled';
      p.value = value;
    },
    (reason: unknown) => {
      p.status = 'rejected';
      p.reason = reason;
      if (settingsLoad === (p as SettingsLoad)) settingsLoad = undefined; // a failed load (a stale chunk after a deploy) may be tried again
    },
  );
  settingsLoad = p as SettingsLoad;
  return settingsLoad;
}

// People can drag the rail's width; a dragged one is kept per person. `def: 0` is "nobody set one": the page then takes
// railStart, which depends on its width.
const RAIL: PaneRange = { min: 200, max: 360, def: 0 };
const PAGE_MIN = 560;
/** The width at which an ordinary address (26 characters) and its unread number stand on one line. */
const RAIL_ROOMY = 264;

/** The rail's width while nobody has set one: roomy, except where that would take the place of an open email. On a page
 *  too narrow for the list and the email side by side the rail stays beside the email, at its narrowest; on one where the
 *  narrowest rail just leaves room for both it takes only what is over. (Between the two the rail gives way to the email
 *  whatever its width: railGivesWay.) A terminal keeps the narrowest: its columns are scarce. */
export function railStart(layoutW: number | undefined): number {
  if (hostEnv().browserPage !== true || layoutW === undefined || layoutW <= ONE_PANE_MAX_PX) return RAIL.min;
  if (layoutW - RAIL.min <= ONE_PANE_MAX_PX) return RAIL_ROOMY;
  return Math.max(RAIL.min, Math.min(RAIL_ROOMY, layoutW - ONE_PANE_MAX_PX - 1));
}

type Section = 'mail' | 'addresses' | 'domains' | 'forwarding' | 'hooks' | 'senders' | 'usage';
const SECTIONS: readonly { id: Section; href: string; icon: RailNavItem['icon'] }[] = [
  { id: 'mail', href: '/mail', icon: 'inbox' },
  { id: 'addresses', href: '/mail/addresses', icon: 'at' },
  { id: 'domains', href: '/mail/domains', icon: 'page-domains' },
  { id: 'forwarding', href: '/mail/forwarding', icon: 'forward' },
  { id: 'hooks', href: '/mail/hooks', icon: 'link' },
  // People who write to you (blocked, allowed, unsubscribed); what your plan allows and how much of it is used.
  { id: 'senders', href: '/mail/senders', icon: 'account' },
  { id: 'usage', href: '/mail/usage', icon: 'gauge' },
];
const SUB_OBJECT = new Set(['mailbox', 'domain', 'hook']);

/** Whether the rail gives way to an open email: the page is not narrow already, and with the rail the list and the
 *  reader would not fit side by side, but without it they would (`layoutW`: the page's width, unknown before it is
 *  measured). */
export function railGivesWay(o: { emailOpen: boolean; narrow: boolean; layoutW: number | undefined; railW: number }): boolean {
  return o.emailOpen && !o.narrow && o.layoutW !== undefined && o.layoutW - o.railW <= ONE_PANE_MAX_PX && o.layoutW > ONE_PANE_MAX_PX;
}
const SECTION_OF: Record<string, Section> = { mail: 'mail', addresses: 'addresses', mailbox: 'addresses', domains: 'domains', domain: 'domains', forwarding: 'forwarding', hooks: 'hooks', hook: 'hooks', senders: 'senders', usage: 'usage' };


/** The shown screen; until the account reads answer, the page's own state in its place (loading, or failed with
 *  Try again when both reads failed). */
function Screen({ screen, section, onCompose, railCompose, parts }: { screen: ScreenRef; section: Section; onCompose: () => void; railCompose: boolean; parts: SettingsParts | undefined }) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  // Every screen reads mail: a key without mail.read sees why, never a half-working screen.
  // Account-wide screens a key limited to one realm cannot use: the same words when reached by their address.
  const accountOnly = ctx.realmLimited && (screen.id === 'forwarding' || screen.id === 'hooks' || screen.id === 'hook');
  // The Mail screen's states take the full width its list will, so nothing jumps sideways when it arrives.
  const wide = screen.id === 'mail';
  const title = t(`tab.${section}`);
  if (!ctx.canRead || accountOnly) {
    return wide ? (
      <ListDetailPage header={{ title }} list={null} detail={null} state={{ kind: 'notHere', title: t('tok.noAccessTitle'), body: ctx.canRead ? t('tok.realmScreen') : t('tok.read') }} />
    ) : (
      <DetailPage header={{ title }} state={{ kind: 'notHere', title: t('tok.noAccessTitle'), body: ctx.canRead ? t('tok.realmScreen') : t('tok.read') }} />
    );
  }
  if (ctx.loading) return wide ? <ListDetailPage header={{ title }} list={null} detail={null} state={{ kind: 'loading', variant: 'list', rows: 8 }} /> : <DetailPage header={{ title }} state={{ kind: 'loading', variant: 'rows' }} />;
  // No mailboxes on hand (their read failed): the screen says so with Try again. Drawing the screen anyway would mount
  // new readers of the failed list, each of which reads it again, and the page would flip between loading and failed.
  // (core's `keepFailed` read option holds such a mount back; here the guard stays, since a return to the page should
  // still read the failed list again by itself.)
  if (ctx.mailboxesError && (ctx.mailboxes === undefined || ctx.usageError)) {
    return wide ? (
      <ListDetailPage header={{ title }} list={null} detail={null} state={{ kind: 'failed', error: ctx.mailboxesError, onRetry: ctx.refetch }} />
    ) : (
      <DetailPage header={{ title }} state={{ kind: 'failed', error: ctx.mailboxesError, onRetry: ctx.refetch }} />
    );
  }
  // No mailbox yet and the offered domains did not load: the first step (Create mailbox) would lead to a drawer with no
  // domain to pick, so the Mail screen says what did not load, with Try again.
  if (wide && domainsDown(ctx) && ctx.mailboxes?.length === 0) return <ListDetailPage header={{ title }} list={<DomainsFailed />} detail={null} />;
  // Email not offered to this account yet: every screen says so calmly, with nothing to press (a screen drawn anyway
  // would offer first steps that can only be refused, and Create mailbox would loop back here).
  if (mailNotYet(ctx)) return wide ? <ListDetailPage header={{ title }} list={<NotYetState />} detail={null} /> : <TablePage header={{ title }}><NotYetState /></TablePage>;
  if (wide || !parts) return <MailList onCompose={onCompose} railCompose={railCompose} />;
  return <SettingsScreens screen={screen} parts={parts} />;
}

type ScreenRef = { id: string; params: Record<string, string | undefined> };

function SettingsScreens({ screen, parts }: { screen: ScreenRef; parts: SettingsParts }) {
  const { Addresses, MailboxSettings, Domains, DomainDetail, Forwarding, Hooks, HookDetail, Senders, UsageScreen } = parts;
  switch (screen.id) {
    case 'addresses':
      return <Addresses />;
    case 'mailbox':
      return <MailboxSettings key={screen.params.id} id={screen.params.id ?? ''} />;
    case 'domains':
      return <Domains />;
    case 'domain':
      return <DomainDetail key={screen.params.id} id={screen.params.id ?? ''} />;
    case 'forwarding':
      return <Forwarding />;
    case 'hooks':
      return <Hooks />;
    case 'hook':
      return <HookDetail key={screen.params.id} id={screen.params.id ?? ''} />;
    case 'senders':
      return <Senders />;
    case 'usage':
      return <UsageScreen />;
    default:
      return null;
  }
}

/** The rail's inboxes, their unread numbers from the summary (read again after every change to an email), as the left
 *  menu's count is; a mailbox it does not name keeps its own. */
function RailInboxes({ mailboxes, open }: MailboxRailProps) {
  const summary = useMailSummary().data;
  const counts = new Map((summary === null ? null : parseSummary(summary))?.mailboxes.map((m) => [m.id, m.inbox]));
  return <MailboxRail mailboxes={mailboxes.map((m) => ({ ...m, unread: { ...m.unread, inbox: counts.get(m.id) ?? m.unread.inbox } }))} open={open} />;
}

export default function MailPage() {
  const t = useStrings(strings);
  const sub = useSubPath('/mail');
  const screen = matchScreen(sub, SCREENS) ?? { id: 'mail', params: {} };
  const section = SECTION_OF[screen.id] ?? 'mail';
  // A settings screen waits for the settings code (already here once the page has drawn once, see loadSettings).
  const parts = screen.id === 'mail' ? undefined : use(loadSettings());
  const ctx = useMailCtx();
  // Fetch the settings screens' code once the page has drawn; a failure here is retried when a screen asks.
  useEffect(() => void loadSettings().catch(() => undefined), []);
  const [, openNew] = useDrawerParam('new');
  // The open email of the mail list (its view's ?sel).
  const [selP] = useSearchParam('sel');
  const [mailbox] = useSearchParam('mb');
  const [boxP] = useSearchParam('box');
  const narrow = useContainerNarrow(RAIL.min + PAGE_MIN);
  const height = useRegionHeight();
  const layoutRef = useRef<HTMLDivElement>(null);
  // The rail's own saved width (never the conversation list's, which is 'mail' + 'list'): each pane keeps its own.
  const [railW, setRailW] = usePaneWidth('mail', 'rail', RAIL);
  const layoutW = useElementWidth(layoutRef, !narrow);
  const range = useMemo<PaneRange>(() => {
    if (layoutW === undefined) return { ...RAIL, def: railStart(undefined) };
    const room = Math.max(RAIL.min, Math.min(RAIL.max, layoutW - PAGE_MIN));
    return { min: RAIL.min, max: room, def: Math.min(railStart(layoutW), room) };
  }, [layoutW]);
  const railShown = Math.min(railW || range.def, range.max);

  const fwdShown = ctx.usage === undefined || ctx.usage.forwarding !== 'off';
  // Email not offered yet: only Mail is offered (every other section would say the same), and no rail or strip draws it.
  const notYet = mailNotYet(ctx);
  // Account screens a realm-limited key cannot use are not offered.
  const shown = SECTIONS.filter((s) => (notYet ? s.id === 'mail' : s.id === 'forwarding' ? fwdShown && !ctx.realmLimited : s.id === 'hooks' ? !ctx.realmLimited : true));
  const items: RailNavItem[] = shown.map((s) => ({ id: s.id, href: s.href, icon: s.icon, label: t(`tab.${s.id}`), current: s.id === section }));
  const mode = sendingMode(ctx.usage);
  const noBox = ctx.mailboxesComplete && ctx.mailboxes?.length === 0;
  // Compose waits for the mailboxes: off (and not the accent) while they load or when they did not load.
  const notReady = composeWait(t, ctx);
  // The person's own sending mode and holds count on every mailbox, one shared with them included (the API checks the
  // sender's own plan as well as the owner's): receive only turns Compose off whatever mailbox it would go from.
  const freeGo = useFreeServerWay();
  // The account stopped and the key come before the plan's words (no plan or free server would lift them).
  const composeOff = notReady ?? (noBox ? t('compose.noBoxYet') : sendOff(t, ctx) ?? (mode === 'none' ? receiveOnlyText(t, ctx.usage, freeGo) : mode === 'reply_only' ? t('compose.replyOnly') : heldEverywhere(ctx.usage, sharedToSendFrom(ctx.mailboxes)) ? t('compose.offHeld') : undefined));
  const go = useGo();
  // The rail's inboxes: a mailbox being deleted is no inbox any more (Addresses lists it, with its way back); the one
  // whose mail is open stays, so the rail still says where the person is.
  const inboxes = (ctx.mailboxes ?? []).filter((m) => m.address && (m.state !== 'deleting' || m.id === mailbox));
  const compose = () => (screen.id === 'mail' ? openNew('1') : go('/mail?new=1'));

  // Compose heads the rail on every screen, so the sections never move. One accent per view: the accent on the Inbox
  // list with no email open; a sub-screen's own primary, the reader's Reply, an empty folder's way back to the Inbox or
  // the first mailbox's Create is the accent there.
  const composeLook = screen.id === 'mail' && selP === undefined && !noBox && notReady === undefined && (!boxP || boxP === 'inbox') ? 'primary' : 'secondary';
  // Narrow, the section strip; a mailbox, domain or webhook screen leads back through its breadcrumbs instead, and an
  // open email through its way back to the list (the reader keeps the height).
  // An open email where the rail, the list and the reader do not fit side by side (the list's one-pane width): the rail
  // gives way, as it does at phone width, so the reader opens beside the list instead of taking the whole screen under
  // a rail it cannot use. Only where the page without the rail is wide enough for both: otherwise the reader would
  // still be alone, now under a section strip as well, and the rail stays.
  const readerFirst = railGivesWay({ emailOpen: screen.id === 'mail' && selP !== undefined, narrow: narrow === true, layoutW, railW: railShown });
  // Email not offered yet: no rail and no strip (Mail would be their only section, above the Mail screen's own title).
  const strip = !notYet && sectionStrip({ narrow: narrow === true, readerFirst, subObject: SUB_OBJECT.has(screen.id), emailOpen: screen.id === 'mail' && selP !== undefined });
  const noRail = narrow === true || readerFirst === true || notYet === true;
  const handle = <PaneSeparator value={railShown} range={range} onChange={setRailW} dir={1} label={t('resize')} />;
  const fill = screen.id === 'mail' || screen.id === 'addresses' || screen.id === 'domains' || screen.id === 'hooks' || screen.id === 'senders' || screen.id === 'forwarding';
  return (
    // The page's sends live above the screens: the compose drawer and the reader's inline reply share them.
    <ComposeScope>
      <RailFrame ref={layoutRef} width={railShown} regionHeight={height === null ? null : Number(height)} single={noRail} fill={fill}>
        {!noRail && (
          <RailPane
            label={t('rail')}
            // Email not offered yet: no Compose (the screen says Email isn't available yet; nothing could be sent).
            head={
              notYet ? undefined : (
                <Button variant={composeLook} icon="pen" chip={false} fullWidth onPress={compose} isDisabled={composeOff !== undefined} disabledReason={composeOff}>
                  {t('compose')}
                </Button>
              )
            }
            nav={<RailNav label={t('rail')} items={items} />}
            handle={handle}
          >
            {ctx.canRead && inboxes.length > 0 && <RailInboxes mailboxes={inboxes} open={section === 'mail' && !boxP ? mailbox : undefined} />}
          </RailPane>
        )}
        <ContentRegion>
          {strip && (
            <div className={s.narrowNav}>
              <Select
                aria-label={t('rail')}
                value={section}
                onChange={(id: string) => {
                  const target = shown.find((x) => x.id === id);
                  if (target) go(target.href);
                }}
                options={items.map((i) => ({ value: i.id, label: i.label }))}
              />
            </div>
          )}
          <Screen screen={screen} section={section} onCompose={compose} railCompose={!noRail} parts={parts} />
        </ContentRegion>
      </RailFrame>
      {/* Not offered yet, or a key that can't read email: nothing to write from (the screen says why); no drawer. */}
      {!notYet && ctx.canRead && <ComposeHost onMail={screen.id === 'mail'} />}
    </ComposeScope>
  );
}
