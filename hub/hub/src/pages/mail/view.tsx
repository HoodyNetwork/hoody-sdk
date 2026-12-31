// Email contributes its inboxes to the frame. The terminal carries its own section switch. The compose
// drawer and the held-send bands live here so a send that may have gone through stays in reach from every screen.
import {
  ContentRegion, ListDetailPage, PaneSeparator, StateBody, RailFrame, RailNav, RailPane, Disclosure, Select, matchScreen, useContainerNarrow, useElementWidth,
  useDrawerParam, useGo, usePaneWidth, useSearchParam, useSubPath, useStrings, Button, Faq, type PaneRange, type RailNavItem,
} from '@kit';
import { type ComponentProps, use, useEffect, useMemo, useRef, type FulfilledReactPromise, type PendingReactPromise, type RejectedReactPromise } from 'react';
import { hostEnv, useMailSummary } from '@core';
import { pageFaq } from './faq';
import { heldEverywhere,parseSummary, sendingMode } from './logic';
import { ONE_PANE_MAX_PX } from './onePane';
import { DomainsFailed, NotYetState, composeWait, domainsDown, mailNotYet, receiveOnlyText, sectionStrip, sharedToSendFrom, useFreeServerWay, useMailCtx } from './parts/common';
import { sendOff } from './parts/access.pure';
import { ComposeHost, ComposeScope } from './parts/Compose';
import { MailboxRail, type MailboxRailProps } from './parts/MailboxRail';
import s from './parts/MailList.module.css';
import desk from './parts/MailDesk.module.css';
import { SectionStrip, useSectionSlot } from './parts/SectionStrip';
import { LeadPage, headOf, type MailHeader } from './parts/MailLead';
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
/** Default rail width. Longer addresses have a tooltip. */
const RAIL_ROOMY = 232;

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
/** The sign each place has in the column. */
const SIGN: Record<Section, MailHeader['sign']> = { mail: 'mail', addresses: 'mail', domains: 'web', forwarding: 'plug', hooks: 'bolt', senders: 'shield', usage: 'pulse' };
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
  const context = useSectionSlot();
  // Every screen reads mail: a key without mail.read sees why, never a half-working screen.
  // Account-wide screens a key limited to one realm cannot use: the same words when reached by their address.
  const accountOnly = ctx.realmLimited && (screen.id === 'forwarding' || screen.id === 'hooks' || screen.id === 'hook');
  // The Mail screen's states take the full width its list will, so nothing jumps sideways when it arrives.
  const wide = screen.id === 'mail';
  const title = t(`tab.${section}`);
  const head = headOf({ title, context, sign: SIGN[section] });
  // Not a ListDetailPage: it takes ?list= for its own fold and would clear the list Senders was opened on.
  const settings = (state: ComponentProps<typeof StateBody>['state']) => (
    <LeadPage header={{ title, context, sign: SIGN[section] }}><StateBody state={state}>{null}</StateBody></LeadPage>
  );
  if (!ctx.canRead || accountOnly) {
    return wide ? (
      <ListDetailPage {...head} list={null} detail={null} state={{ kind: 'notHere', title: t('tok.noAccessTitle'), body: ctx.canRead ? t('tok.realmScreen') : t('tok.read') }} />
    ) : settings({ kind: 'notHere', title: t('tok.noAccessTitle'), body: ctx.canRead ? t('tok.realmScreen') : t('tok.read') });
  }
  if (ctx.loading) return wide ? <ListDetailPage {...head} list={null} detail={null} state={{ kind: 'loading', variant: 'list', rows: 8 }} /> : settings({ kind: 'loading', variant: 'rows' });
  // No mailboxes on hand (their read failed): the screen says so with Try again. Drawing the screen anyway would mount
  // new readers of the failed list, each of which reads it again, and the page would flip between loading and failed.
  // (core's `keepFailed` read option holds such a mount back; here the guard stays, since a return to the page should
  // still read the failed list again by itself.)
  if (ctx.mailboxesError && (ctx.mailboxes === undefined || ctx.usageError)) {
    return wide ? (
      <ListDetailPage {...head} list={null} detail={null} state={{ kind: 'failed', error: ctx.mailboxesError, onRetry: ctx.refetch }} />
    ) : settings({ kind: 'failed', error: ctx.mailboxesError, onRetry: ctx.refetch });
  }
  // No mailbox yet and the offered domains did not load: the first step (Create mailbox) would lead to a drawer with no
  // domain to pick, so the Mail screen says what did not load, with Try again.
  if (wide && domainsDown(ctx) && ctx.mailboxes?.length === 0) return <ListDetailPage {...head} list={<DomainsFailed />} detail={null} />;
  // Email not offered to this account yet: every screen says so calmly, with nothing to press (a screen drawn anyway
  // would offer first steps that can only be refused, and Create mailbox would loop back here).
  if (mailNotYet(ctx)) return wide ? <ListDetailPage {...head} list={<NotYetState />} detail={null} /> : <LeadPage header={{ title, context, sign: SIGN[section] }}><NotYetState /></LeadPage>;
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
function RailInboxes({ mailboxes, ...links }: MailboxRailProps) {
  const summary = useMailSummary().data;
  const counts = new Map((summary === null ? null : parseSummary(summary))?.mailboxes.map((m) => [m.id, m.inbox]));
  return <MailboxRail mailboxes={mailboxes.map((m) => ({ ...m, unread: { ...m.unread, inbox: counts.get(m.id) ?? m.unread.inbox } }))} {...links} />;
}

export default function MailPage() {
  const t = useStrings(strings);
  const [place, ...below] = useSubPath('/mail');
  // The menu says Webhooks, the address hooks: both open the page.
  const sub = place === undefined ? [] : [place === 'webhooks' ? 'hooks' : place, ...below];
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
  const web = hostEnv().browserPage === true;
  const narrow = useContainerNarrow(RAIL.min + PAGE_MIN);
  const height = useRegionHeight();
  const layoutRef = useRef<HTMLDivElement>(null);
  // The rail's own saved width (never the conversation list's, which is 'mail' + 'list'): each pane keeps its own.
  const [railW, setRailW] = usePaneWidth(web ? undefined : 'mail', 'rail', RAIL);
  const layoutW = useElementWidth(layoutRef, !web && !narrow);
  const reading = screen.id === 'mail' && selP !== undefined;
  const range = useMemo<PaneRange>(() => {
    if (layoutW === undefined) return { ...RAIL, def: railStart(undefined) };
    const room = Math.max(RAIL.min, Math.min(RAIL.max, layoutW - PAGE_MIN));
    return { min: RAIL.min, max: room, def: Math.min(railStart(layoutW), reading ? 208 : RAIL_ROOMY, room) };
  }, [layoutW, reading]);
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

  // The inbox's head owns Compose (off with its reason while the mailboxes are read); a terminal has it in its rail.
  const railCompose = !web || noBox || !ctx.canRead;
  const composeLook = !web && screen.id === 'mail' && selP === undefined && !noBox && notReady === undefined && (!boxP || boxP === 'inbox') ? 'primary' : 'secondary';
  const activeBox = section === 'mail' && (web || !boxP) ? mailbox : undefined;
  // All inboxes is a place of the frame (the column, a phone's strip): here stand the mailboxes alone.
  const mailboxLinks = ctx.canRead && inboxes.length > 0 && <RailInboxes mailboxes={inboxes} open={activeBox} />
  // The menu lists the mailboxes on a wide screen; a phone has them folded above the mail.
  // The terminal owns its rail and narrow section switch. The web frame supplies the area destinations.
  const readerFirst = railGivesWay({ emailOpen: reading, narrow: narrow === true, layoutW, railW: railShown });
  // Email not offered yet: no rail and no strip (Mail would be their only section, above the Mail screen's own title).
  const strip = !notYet && sectionStrip({ narrow: narrow === true, readerFirst, subObject: SUB_OBJECT.has(screen.id), emailOpen: reading });
  const noRail = web || narrow === true || readerFirst === true || notYet === true;
  const chooser = !web && strip && (
    <Select
      aria-label={t('rail')}
      value={section}
      onChange={(id: string) => {
        const target = items.find((x) => x.id === id);
        if (target) go(target.href);
      }}
      options={items.map((i) => ({ value: i.id, label: i.label }))}
    />
  );
  const handle = <PaneSeparator value={railShown} range={range} onChange={setRailW} dir={1} label={t('resize')} />;
  const fill = screen.id === 'mail' || screen.id === 'addresses' || screen.id === 'domains' || screen.id === 'hooks' || screen.id === 'senders' || screen.id === 'forwarding';
  return (
    // The page's sends live above the screens: the compose drawer and the reader's inline reply share them.
    <ComposeScope>
      <RailFrame ref={layoutRef} width={railShown} regionHeight={height === null ? null : Number(height)} single={noRail} fill={fill}>
        {!noRail && (
          <RailPane
            label={t('rail')}
            head={(
              <Button variant={composeLook} icon="pen" chip={false} fullWidth onPress={compose} isDisabled={composeOff !== undefined} disabledReason={composeOff}>
                {t('compose')}
              </Button>
            )}
            nav={<RailNav label={t('rail')} items={items} />}
            handle={handle}
          >
            {mailboxLinks}
          </RailPane>
        )}
        <ContentRegion>
          <SectionStrip chooser={!web && chooser && <div className={s.narrowNav}>{chooser}</div>}>
            {web
              ? <div className={desk.page} data-screen={screen.id}><Screen screen={screen} section={section} onCompose={compose} railCompose={railCompose} parts={parts} />
                {/* The questions stand in the head's "?". The list draws its own; one mailbox, domain or webhook has none. */}
                {screen.id !== 'mail' && !SUB_OBJECT.has(screen.id) && !notYet && <Faq faq={{ items: pageFaq(t).items }} />}
              </div>
              : <Screen screen={screen} section={section} onCompose={compose} railCompose={!noRail && railCompose} parts={parts} />}
          </SectionStrip>
        </ContentRegion>
      </RailFrame>
      {/* Not offered yet, or a key that can't read email: nothing to write from (the screen says why); no drawer. */}
      {!notYet && ctx.canRead && <ComposeHost onMail={screen.id === 'mail'} />}
    </ComposeScope>
  );
}
