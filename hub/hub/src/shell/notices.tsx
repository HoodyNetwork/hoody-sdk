// Core's notices, shown by the shell.
// - Realm: gone → warn toast; one kept from the last visit that the realm list no longer has (core's
//   `restored: true`) → its own warn toast; switch failed → error toast naming both realms, with Try again (a switch
//   only reads and re-shows, so it may be asked again). A realm-gone sent before CoreNotices mounts (boot) shows
//   when it mounts.
// - A change that may have gone through: one sticky "unknown" toast per context, never a retry,
//   and only when no page shows that outcome itself.
// - Lifecycle: suspended → the suspended screen in place of the page (support, Notifications, sign out);
//   on the Notifications or Account view its links open, the screen gives way to a banner with Sign
//   out, so those views stay usable; purge-failed → a blocking panel (sign-out could not clear this device: close the tab / try again; a token
//   session's Try again ends it again with its own reason, a sign-out's is logout() again; a sign-out's panel also
//   names the live sends that sign-out kept stored, signOut.tsx useSendsKeptAtSignOut);
//   token panels (offline, network) → a banner; token notices → toasts.
// - Maintenance (core/maintenance.ts, the Hoody's status read) → its full screen (MaintenancePanel), first,
//   before every other panel and banner; the rest come back as they were when it goes away. The reason is the Hoody's
//   own public text: one plain text node in a `dir="auto"` paragraph, never markup. No account data on it.
// - A newer Hub build replaced this tab's chunks (shell/staleChunk.ts) → the "Hub was updated" banner with Reload; a
//   part that could not load for another reason → a neutral banner with Reload. Not while a panel above shows (the
//   offline banner has its own Reload; the screens cover the app).
// - The standalone Hub whose Hoody offers a newer file (core/origin.ts hubFileOffer, kept by standalone/appStart.ts) →
//   FileOfferBand, a band in the notice row under the bars, there from the first drawing, so it pushes the shell down and
//   covers nothing: the version, Download (the Hoody's download address, a new tab) and Dismiss, which drops it for this
//   page load. Not in focus mode or under maintenance (like the row's other bands); never on the served Hub (core keeps no
//   offer there).
// - The picked computer asks for a user name and password (ComputerLogin.tsx ComputerLoginBand) → a band in the same row: Sign
//   in opens the Hub's form, Not now hides it until the page is loaded again. Not in focus mode or under maintenance.
// - A line that comes once the row was drawn moves nothing (lateNotes.ts): good news, a notice and the computer's sign-in show as a
//   note, the kit's toast over the page, with the row's own words; good news and a notice have their row from the next load on. An
//   incident and a maintenance take their row at once.
// - The first look: the row's height is kept in this browser with the window's width, so the picture that stands until the app
//   draws leaves the room of a row the app will draw with it (firstLook.css, public/auth/hub-first.js).
// - Announcement bars (NoticeRow, AnnouncementStack, AnnouncementRow): the bars at the top of the shell: platform news the operator posts (an incident, maintenance, good news,
// a notice), one row each, above the top bar and the sidebar. Data: core/announcements.ts (the summary poll's bars,
// closing, views); this file draws them.
//   - Where: NoticeRow is the shell's first grid row (AppShell `notice`). It owns --shell-notice-h on :root (its own height,
//     whatever it holds), so the overlaying Ask dock starts below the top bar. The bars push the app down, never cover it.
//     With no bar up the soft-launch welcome may show, as a toast over the page (SoftLaunchNotice): it takes no room here.
//   - Look: the kit Band in the bar's tone (incident danger, maintenance warn, good news ok, notice neutral) with a label
//     pill (kit StatusPill: the kind's word and icon; a pulsing dot on an incident nobody may close) in place of the icon,
//     the operator's one sentence as plain text (dir="auto", never markup), at most one link (a Hub page this load
//     serves, or an https address the API allows: core's safeAnnouncementLink; anything else is dropped and the words
//     stay), and Close ("Close announcement") unless the bar may not be closed. On a phone (under 640 px) the pill and
//     the end controls share the first line and the sentence runs under them.
//   - Stack: the first bar (the stack's order is core's: incidents first) and up to two incidents nobody may close show;
//     the rest wait behind "+N more" on the first row (aria-expanded, aria-controls), which opens all of them in place and
//     reads "Show fewer" while open.
//   - Closing by itself (auto_close_after_seconds): only the time the bar is in sight counts. It stops while the pointer is
//     over the bar (once it moved there: a bar that appears under a resting cursor holds nothing), while focus is in it,
//     while the tab is hidden, and while the row is not drawn; it starts again with what was left (WCAG 2.2.1). A thin line
//     along the bar's bottom shows the time left; under reduced motion or Performance mode a quiet "Closes in N seconds"
//     instead. The time left is kept per bar for the page's life, so a re-render or a remount does not restart it.
//   - Closing: the row folds up and fades (at once under reduced motion or Performance mode), then core records it. A
//     close with focus inside the bar moves focus first: to the next bar's controls, else the previous one's, else the
//     page (never <body>).
//   - Accessibility: a labelled region ("Announcements"). The bars are not live regions: a bar on screen at load is never
//     read out unasked. One that arrives later (5 s after the row first drew) is said once: an incident assertively, a
//     maintenance politely, good news and notices not at all.
//   - Not drawn: while the Hoody API is under maintenance (its panel is the one message then), and in focus mode, except an
//     incident nobody may close (focus mode keeps it, alone, above the page).
import { type FocusEvent, type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Button, LinkButton, cx } from '@kit/controls/Button';
import { Link, TextButton } from '@kit/controls/Link';
import { SR_ONLY } from '@kit/controls/SrOnly';
import { BrandMark } from '@kit/data/BrandMark';
import { StatusPill, type Tone } from '@kit/data/Display';
import type { IconName } from '@kit/icons';
import { motionOff } from '@kit/perf';
import { HGrid } from '@app/HGrid';
import { Widget } from '@kit/layouts/Layouts';
import { Band, Notice, type BandTone } from '@kit/states/Band';
import { openOutside } from '@kit/states/openOutside';
import { closeToast, showToast } from '@kit/states/Toast';
import { useGo } from '@kit/nav';
import { makeT, type Translate, useStrings } from '@kit/strings';
import permStrings from '@kit/states/strings.en.json';
import { officialPageSite, useCore, words } from '@core';
import {
  announcementShown, announcementsSettled, bootLive, changeOwner, isKeyOpen, subscribeChanges, checkMaintenance, closeAnnouncement, endTokenSession, hubFileOffer, logout, offerHubFile, onAnnouncements, onLifecycle, useAnnouncements, useMaintenance, onPending, onRealmNotice, onTeardown, realmName,
  type Announcement, type BarKind, type CloseReason, type LifecycleEvent, type RealmNotice, type TokenPanel,
} from '@core/shell';
import { focusPage } from './focusPage';
import { MaintenanceArt } from './MaintenanceArt';
import { type PageLink, placeUnder, segment, usePageLink, useServingPage } from './pageLinks';
import { ComputerLoginBand } from './ComputerLogin';
import { NOTE_MS, keepRow, openingOver, resetLateNotesForTests, takesRow, useLateNotes, useTabInSight } from './lateNotes';
import { SoftLaunchNotice } from './SoftLaunchNotice';
import { requestSignOut, useSendsKeptAtSignOut } from './signOut';
import strings from './strings.en.json';
import { useStaleChunkNotice } from './staleChunk';
import { startSwitch } from './switchOp';
import s from './notices.module.css';
import m from './Maintenance.module.css';

type T = Translate<typeof strings>;

// A permission leaf's words (perm.<leaf>.do / .right): the kit's, so a page's error line and this toast say the same.
const kt = makeT(permStrings);

function nameOf(t: T, id: string): string {
  const n = realmName(id);
  return n.kind === 'alias' || n.kind === 'short' ? n.text : n.kind === 'all' ? t('top.realmAll') : t('notice.noRealm');
}

type RealmGone = Extract<RealmNotice, { kind: 'realm-gone' }>;

function realmGoneToast(t: T, n: RealmGone): void {
  // `restored`: the realm kept from the last visit is not on the realm list now (core opened All realms).
  if (n.restored === true)
    showToast({ tone: 'warn', title: t('notice.realmNotRestored'), body: t('notice.realmNotRestoredBody') });
  else showToast({ tone: 'warn', title: t('notice.realmGone'), body: t('notice.realmGoneBody') });
}

// At boot core's realm list can answer while saved preferences open (core-boot waits up to 2 s for them before the
// first render), and core keeps no notice for a later listener. This module loads with core-boot, before boot starts,
// so it keeps the latest realm-gone sent while no CoreNotices is mounted and the next one to mount shows it.
let earlyGone: RealmGone | null = null;
let noticesMounted = 0;
onRealmNotice((n) => {
  if (noticesMounted === 0 && n.kind === 'realm-gone') earlyGone = n;
});
// A teardown (the account ends, sign-out, suspension, a committed switch) makes a kept warning stale. Core's
// fallbacks send realm-gone without one, so a fresh warning is never dropped by its own fallback.
onTeardown(() => {
  earlyGone = null;
});

/** How long a page has to render its own outcome for a change before the shell toasts it. */
export const PENDING_SETTLE_MS = 600;

/**
 * A page (not a toast) shows the "may have gone through" outcome of the change `key` names (kit outcomes carry
 * data-outcome="pending"). A mark inside a data-outcome-key scope is one held send's (a Board tile showing a change
 * this or another page sent): it stands for that send only, so another change's lost answer still gets its toast. A
 * mark with no scope is the page's own line at the action, as always.
 */
function pageShowsPending(key: string | null): boolean {
  return Array.from(document.querySelectorAll('[data-outcome="pending"]')).some((el) => {
    if (el.getAttribute('role') === 'alertdialog' && el.closest('[role="region"]')) return false;
    const scope = el.closest('[data-outcome-key]');
    return !scope || (key !== null && scope.getAttribute('data-outcome-key') === key);
  });
}

/** How a failed token-session purge started: its Try again ends the session again the same way. */
type TokenAgain = Extract<TokenPanel, { panel: 'purgeFailed' }>['again'];
// purge-failed: `again` set when a token session's end failed to purge (retry with that reason); unset when a
// sign-out's purge failed (retry is logout() again).
// `ended`: the account's session ended by itself. A token session's end is one too unless the person pressed Leave
// (`again: 'leave'`). Then the panel says so: nobody signed out.
// `boot`: the panel a live boot ended in (no sign-out of this page led to it, so it names no kept sends).
// boot-failed: the account's identity read failed (not a 401) before anything else started (`error`: that failure);
// Try again runs the boot again in place (retryBoot), never a reload: a Hub opened as a file keeps its session only in
// memory, so a reload would sign it out.
type Panel = { kind: 'suspended' } | { kind: 'purge-failed'; again?: TokenAgain; boot?: true; ended?: true } | { kind: 'offline'; network: boolean } | { kind: 'boot-failed'; error?: unknown; busy?: true } | null;

// A panel from boot (app/core-boot.ts hands bootLive()'s offline / purge-failed result here before
// the shell mounts, so it is kept until CoreNotices reads it).
let bootPanel: Panel = null;
const bootListeners = new Set<() => void>();

/** For app/core-boot.ts: show the panel a live boot ended in ('offline', 'purge-failed', or 'failed': the identity read). */
export function showBootPanel(result: { state: string; again?: TokenAgain; ended?: true; error?: unknown }): void {
  if (result.state === 'offline') bootPanel = { kind: 'offline', network: false };
  else if (result.state === 'failed') bootPanel = { kind: 'boot-failed', error: result.error };
  else if (result.state === 'purge-failed') bootPanel = { kind: 'purge-failed', boot: true, ...(result.again ? { again: result.again } : {}), ...(result.ended ? { ended: true } : {}) };
  else return;
  for (const l of [...bootListeners]) l();
}

// The boot's own record of what a retry reached (app/core-boot.ts onBootRetried): a retry that read the identity counts
// for that boot as its first read would (its maintenance lift then no longer reloads the page).
let bootRetried: ((result: { state: string }) => void) | null = null;
/** For app/core-boot.ts: told every in-place retry's result. */
export function onBootRetried(fn: ((result: { state: string }) => void) | null): void { bootRetried = fn; }

/** The boot-failed panel's Try again: the live boot again, in this page (bootLive reads the identity, then starts the
 *  account: realms, watchers). Ready (or banned: the suspended screen takes over) clears the panel; another failure shows
 *  its own error; a boot leaving the page (a 401: sign-in) leaves it to that. One retry at a time. */
export async function retryBoot(): Promise<void> {
  if (bootPanel?.kind !== 'boot-failed' || bootPanel.busy) return;
  bootPanel = { ...bootPanel, busy: true };
  for (const l of [...bootListeners]) l();
  const result = await bootLive();
  bootRetried?.(result);
  if (bootPanel?.kind === 'boot-failed') bootPanel = null;
  if (result.state !== 'ready' && result.state !== 'banned' && result.state !== 'leaving') showBootPanel(result);
  for (const l of [...bootListeners]) l();
}

/** Kit Link, nav look (blue: it goes somewhere), routed through the router. */
function PageAnchor({ link, text }: { link: PageLink; text: string }) {
  return (
    <Link href={link.href} variant="nav">
      {text}
    </Link>
  );
}

/** A notice laid over the top of the page (a newer Hub, a failed chunk, offline, a suspended account on the views it
 *  links to): the kit Band in a fixed strip. The strip is the one polite status region (the Band itself stays silent),
 *  and its card fill sits under the Band's see-through warning fill. */
function TopBanner({ tone, actionKey, onAction, children }: { tone: 'neutral' | 'warn'; actionKey: 'account.signOut' | 'notice.reload'; onAction: () => void; children: ReactNode }) {
  const t = useStrings(strings);
  return (
    <div className={s.banner} role="status">
      <Band
        size="page"
        tone={tone}
        live="off"
        actions={
          <Button variant="ghost" size="sm" onPress={onAction}>
            {t(actionKey)}
          </Button>
        }
      >
        {children}
      </Band>
    </div>
  );
}

/** Subscribes to core's notices; renders the blocking panel or banner they call for. `path`: the
 *  current route (AppShell passes it), for the views the suspended screen gives way to. */
export function CoreNotices({ path }: { path?: string } = {}) {
  const t = useStrings(strings);
  const [panel, setPanel] = useState<Panel>(bootPanel);
  // Live sends a sign-out kept stored: its purge-failed panel (the page stayed) says so, as the warning did.
  const kept = useSendsKeptAtSignOut();

  useEffect(() => {
    // The boot's own panel, or none once it is gone; a panel a lifecycle event set meanwhile (a sign-out's purge-failed)
    // is left alone when the boot has none to show.
    const l = () => setPanel((p) => bootPanel ?? (p?.kind === 'boot-failed' ? null : p));
    bootListeners.add(l);
    if (bootPanel) l();
    return () => {
      bootListeners.delete(l);
    };
  }, []);

  useEffect(() => {
    noticesMounted += 1;
    const early = earlyGone;
    earlyGone = null;
    if (early) realmGoneToast(t, early);
    const offTooLong = words.onWordsTooLong(() => { showToast({ id: 'words-too-long', tone: 'warn', title: t('notice.textNotKept') }); });
    const offRealm = onRealmNotice((n) => {
      if (n.kind === 'realm-gone') realmGoneToast(t, n);
      else if (n.kind === 'switch-failed')
        showToast({
          tone: 'error',
          title: t('notice.switchFailed', { realm: nameOf(t, n.target) }),
          body: t('notice.stillShowing', { realm: nameOf(t, n.current) }),
          action: { label: t('notice.tryAgain'), onAction: () => void startSwitch(n.target).done },
        });
    });
    // Only when no page shows that outcome itself (the person moved on): a page's own "may have gone
    // through" line at the action is the message; the toast would repeat it.
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const watches = new Set<() => void>();
    const offPending = onPending((n) => {
      if (n.signingOut) return;
      const key = n.key;
      let shown: string | undefined, settled = false;
      if (key !== null) {
        // Settled meanwhile (a read showed how it ended, or the person dismissed it): the notice is not shown, or goes.
        // Only for a change core held open here before; one it never held keeps its notice.
        const who = changeOwner();
        let open = false;
        const look = () => {
          if (changeOwner() !== who) return stop();
          if (isKeyOpen(key)) open = true;
          else if (open) {
            settled = true;
            stop();
            if (shown !== undefined) closeToast(shown);
          }
        };
        const off = subscribeChanges(look);
        const stop = () => { off(); watches.delete(stop); };
        watches.add(stop);
        look();
      }
      const id = setTimeout(() => {
        timers.delete(id);
        if (settled || pageShowsPending(key)) return;
        shown = showToast({ tone: 'unknown', title: t('notice.pending', { realm: nameOf(t, n.realm) }), body: t('notice.pendingBody') });
      }, PENDING_SETTLE_MS);
      timers.add(id);
    });
    const offLife = onLifecycle((e: LifecycleEvent) => {
      if (e.kind === 'suspended') setPanel({ kind: 'suspended' });
      else if (e.kind === 'purge-failed') setPanel(e.ended ? { kind: 'purge-failed', ended: true } : { kind: 'purge-failed' });
      else if (e.kind === 'token-panel') {
        if (e.panel === 'purgeFailed') setPanel({ kind: 'purge-failed', again: e.again });
        else setPanel({ kind: 'offline', network: e.panel === 'network' });
      } else if (e.kind === 'token-notice') {
        if (e.notice === 'ending') showToast({ tone: 'warn', title: t('notice.tokenEnding', { minutes: Math.max(1, Math.round(e.leftMs / 60000)) }) });
        else if (e.notice === 'changed') showToast({ tone: 'info', title: t('notice.tokenChanged') });
        // One toast per permission: what this shared link can't do and the right to ask for; a repeat
        // while it shows counts on it (kit showToast id).
        // Shown: true tells core (lifecycle emit) the page's own toast may step aside (tokenSaid).
        else if (e.notice === 'notAllowed') {
          showToast({ id: 'token-lacks:' + e.perm, tone: 'warn', title: t('notice.tokenLacks', { do: kt(`perm.${e.perm}.do` as never) }), body: t('notice.tokenLacksBody', { realm: nameOf(t, e.realm), right: kt(`perm.${e.perm}.right` as never) }) });
          return true;
        }
        else showToast({ tone: 'warn', title: t('notice.offline') });
      }
    });
    return () => {
      for (const id of timers) clearTimeout(id);
      for (const stop of [...watches]) stop();
      noticesMounted -= 1;
      offTooLong();
      offRealm();
      offPending();
      offLife();
    };
  }, [t]);

  const inbox = usePageLink('notifications');
  // Sessions live on the account page; while it is hidden there is no link.
  const sessions = usePageLink('account');
  // An account that boots suspended (identity.banned) gets the same screen as one suspended mid-session.
  const banned = useCore().identity?.banned === true;
  const chunks = useStaleChunkNotice();
  const maintenance = useMaintenance();
  if (maintenance.on) return <MaintenancePanel reason={maintenance.reason} />;
  const shown: Panel = panel ?? (banned ? { kind: 'suspended' } : null);
  if (!shown)
    return chunks ? (
      <TopBanner
        tone={chunks === 'updated' ? 'neutral' : 'warn'}
        actionKey="notice.reload"
        onAction={() => window.location.reload()}
      >
        {chunks === 'updated' ? t('notice.hubUpdated') : t('notice.chunkFailed')}
      </TopBanner>
    ) : null;
  if (shown.kind === 'boot-failed')
    return (
      <Band
        tone="danger"
        error={shown.error}
        actions={
          <Button variant="ghost" size="sm" isDisabled={shown.busy === true} onPress={() => void retryBoot()}>
            {t('notice.tryAgain')}
          </Button>
        }
      >
        {t('notice.bootFailed')}
      </Band>
    );
  if (shown.kind === 'offline')
    return (
      <TopBanner
        tone="warn"
        actionKey="notice.reload"
        onAction={() => window.location.reload()}
      >
        {shown.network ? t('notice.network') : t('notice.offline')}
      </TopBanner>
    );
  const suspended = shown.kind === 'suspended';
  const ended = shown.kind === 'purge-failed' && (shown.ended === true || (shown.again !== undefined && shown.again !== 'leave'));
  // The views the suspended screen links to inside the Hub: there it steps down to a banner.
  const opened = (l: PageLink | null) => !!l && path !== undefined && segment(path) === segment(l.href);
  if (suspended && (opened(inbox) || opened(sessions)))
    return (
      <TopBanner
        tone="warn"
        actionKey="account.signOut"
        onAction={() => requestSignOut()}
      >
        {t('notice.suspendedTitle')}
      </TopBanner>
    );
  return (
    <NoticeScreen
      title={suspended ? t('notice.suspendedTitle') : ended ? t('notice.endedTitle') : t('notice.purgeTitle')}
      body={suspended ? t('notice.suspendedBody') : ended ? t('notice.endedBody') : t('notice.purgeBody')}
      extra={shown.kind === 'purge-failed' && !ended && !shown.again && !shown.boot && kept > 0 ? <p className={s.body}>{t('notice.sendsKept', { count: kept })}</p> : null}
    >
      {suspended && inbox && <PageAnchor link={inbox} text={t('notice.openNotifications')} />}
      {suspended && sessions && <PageAnchor link={sessions} text={t('notice.openSessions')} />}
      <Button variant={suspended ? 'secondary' : 'primary'} onPress={() => (suspended ? requestSignOut() : shown.again ? endTokenSession(shown.again) : logout())}>
        {suspended ? t('account.signOut') : t('notice.tryAgain')}
      </Button>
    </NoticeScreen>
  );
}

function MaintenanceCard({ children }: { children: ReactNode }) {
  const [column, setColumn] = useState<HTMLDivElement | null>(null);
  return (
    <div className={m.stage}>
      <HGrid avoid={column} />
      <div ref={setColumn} className={m.column}>
        <div className={m.brand} aria-hidden="true"><BrandMark size="lg" /></div>
        <Widget flush tall>
          <div className={m.content}>
            <MaintenanceArt />
            {children}
          </div>
        </Widget>
      </div>
    </div>
  );
}

function NoticeScreen({ title, body, extra, maintenance, children }: {
  title: string;
  body: string;
  extra: ReactNode;
  maintenance?: true;
  children: ReactNode;
}) {
  const message = (
    <>
      <h1 id="hub-notice-title" className={s.title}>{title}</h1>
      <p id="hub-notice-body" className={s.body}>{body}</p>
      {extra}
    </>
  );
  return (
    <div className={maintenance ? `${s.screen} ${m.screen}` : s.screen} role="alertdialog" aria-modal="true" aria-labelledby="hub-notice-title" aria-describedby="hub-notice-body" data-hub-maintenance={maintenance ? '' : undefined}>
      {maintenance ? (
        <MaintenanceCard>
          <div className={m.message}>{message}</div>
          {children}
        </MaintenanceCard>
      ) : (
        <div className={s.card}>
          {message}
          <div className={s.actions}>{children}</div>
        </div>
      )}
    </div>
  );
}

/** The same panel at boot and over the live shell. The next status read can lift it. */
export function MaintenancePanel({ reason }: { reason: string | null }) {
  const t = useStrings(strings);
  const retry = useRef<HTMLButtonElement>(null);
  useEffect(() => { retry.current?.focus({ preventScroll: true }); }, []);
  return (
    <NoticeScreen
      maintenance
      title={t('notice.maintenanceTitle')}
      body={t('notice.maintenanceBody')}
      extra={reason !== null && (
        <Notice block icon={null}>
          <p className={m.reason} dir="auto" data-hub-maintenance-reason="">{reason}</p>
        </Notice>
      )}
    >
      <Button variant="primary" chip={false} icon="reload" ref={retry} onPress={() => void checkMaintenance()}>
        {t('notice.tryAgain')}
      </Button>
    </NoticeScreen>
  );
}

// ---- Announcement bars (see the header) ----

/** How many incidents nobody may close show without "+N more". */
export const PINNED_MAX = 2;
/** A bar that arrives this long after the row first drew is said by the live region. */
export const ARRIVAL_GRACE_MS = 5_000;
/** The longest the soft-launch band waits for the first summary. */
export const SUMMARY_GRACE_MS = 4_000;
/** The close transition's end, if the browser never reports it. */
const LEAVE_FALLBACK_MS = 1_000;

const LOOK: Record<BarKind, { band: BandTone; pill: Tone; icon: IconName }> = {
  incident: { band: 'danger', pill: 'danger', icon: 'error' },
  maintenance: { band: 'warn', pill: 'warn', icon: 'clock' },
  good_news: { band: 'ok', pill: 'ok', icon: 'check-circle' },
  notice: { band: 'neutral', pill: 'neutral', icon: 'info' },
};

const KIND_LINE: Record<BarKind, string | undefined> = {
  incident: s.annIncident,
  maintenance: s.annMaintenance,
  good_news: s.annGoodNews,
  notice: s.annNotice,
};

const keyOf = (a: Announcement): string => `${a.id}:${a.rev}`;
const pinned = (a: Announcement): boolean => a.kind === 'incident' && !a.dismissible;

/** The time left of each bar that closes by itself (id:rev → ms), for the page's life. */
const timeLeft = new Map<string, number>();
/** The running countdowns (id:rev → its start and the time left then), so a line drawn mid-run starts where it is. */
const running = new Map<string, { from: number; started: number }>();

/** Tests: forgets the time left of every bar. */
export function resetAnnouncementTimersForTests(): void {
  timeLeft.clear();
  running.clear();
  rowIds = new Set();
  resetLateNotesForTests();
}

/** The ids of the bars that stand in the row. */
let rowIds: ReadonlySet<string> = new Set();
/** A bar's key among the lines and notes (lateNotes.ts). */
const lineOf = (a: Announcement): string => `bar:${keyOf(a)}`;
/** The bars that have a row, the others come as notes: an incident and a maintenance always have one; good news and a notice when
 *  they were there at the first drawing, or take the place of their own earlier wording. */
function withRow(bars: readonly Announcement[]): readonly Announcement[] {
  const out = bars.filter((a) => {
    if (a.kind === 'incident' || a.kind === 'maintenance' || rowIds.has(a.id)) keepRow(lineOf(a));
    return takesRow(lineOf(a));
  });
  rowIds = new Set(out.map((a) => a.id));
  return out;
}

const NONE: readonly Announcement[] = Object.freeze([]);
/** What the shell draws now, as rows and as notes: nothing under maintenance; in focus mode only the incidents nobody may close. */
function useDrawnBars(focus: boolean): { rows: readonly Announcement[]; notes: readonly Announcement[] } {
  const bars = useAnnouncements();
  const off = useMaintenance().on;
  const placed = useMemo(() => withRow(bars), [bars]);
  return useMemo(() => {
    if (off) return { rows: NONE, notes: NONE };
    return focus ? { rows: placed.filter(pinned), notes: NONE } : { rows: placed, notes: bars.filter((a) => !placed.includes(a)) };
  }, [bars, placed, off, focus]);
}

/** What this browser keeps of the row for the page's first look (public/auth/hub-first.js, firstLook.css): its height, with the
 *  window width it has it at. Nothing while the row is empty. */
export const NOTICE_ROOM_KEY = 'hub.v3.notice_room';
/** The row's height is kept once it has stood this long: closing folds it in steps. */
export const ROOM_SETTLE_MS = 300;
function keepRoom(h: number): void {
  try {
    if (h > 0) window.localStorage.setItem(NOTICE_ROOM_KEY, JSON.stringify({ w: window.innerWidth, h }));
    else window.localStorage.removeItem(NOTICE_ROOM_KEY);
  } catch {
    /* storage refused: the first look has no room for it */
  }
}

/** The notice row holds an incident nobody may close (NoticeRow's data-hub-notice-pinned, in focus mode or out of
 *  it: focus draws only those, and out of focus one of them is drawn whenever one is up). The shell controller's
 *  `pinned` fact, which picks the ShellGrid's focusPinned state. */
export function useNoticePinned(): boolean {
  const bars = useAnnouncements();
  const off = useMaintenance().on;
  return !off && bars.some(pinned);
}

export interface NoticeRowProps {
  /** Focus mode: the shell draws no chrome. */
  hidden?: boolean;
}

/** The shell's first row: the announcement bars; under them the newer-file band. With no bar live, as a row or a note (a note
 *  whose time is over counts too), the welcome may show, over the page. Owns --shell-notice-h. */
export function NoticeRow({ hidden = false }: NoticeRowProps) {
  const { rows: bars, notes } = useDrawnBars(hidden);
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (!el) return;
    const root = document.documentElement;
    let settle = 0;
    const put = () => {
      const { height } = el.getBoundingClientRect();
      root.style.setProperty('--shell-notice-h', `${height}px`);
      window.clearTimeout(settle);
      settle = window.setTimeout(() => keepRoom(height), ROOM_SETTLE_MS);
    };
    put();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(put) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      window.clearTimeout(settle);
      root.style.removeProperty('--shell-notice-h');
    };
  }, [el]);
  // The lines known at this first drawing stand in the row; one that comes after it is late (lateNotes.ts).
  useEffect(openingOver, []);
  const shows = bars.length > 0;
  // Under maintenance its panel is the one message: no bar, and no soft-launch band (it would count as seen unseen).
  const off = useMaintenance().on;
  // Nor before the first summary says whether a bar is up (it would count as seen, then give way to the bar at once);
  // a summary that never comes (a failing poll) holds it SUMMARY_GRACE_MS at most.
  const settled = useSyncExternalStore(onAnnouncements, announcementsSettled, () => true);
  const [graceOver, setGraceOver] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setGraceOver(true), SUMMARY_GRACE_MS);
    return () => window.clearTimeout(timer);
  }, []);
  const soft = !off && (settled || graceOver);
  return (
    <div ref={setEl} className={s.annRow} data-hub-notice-row="" data-hub-notice-pinned={shows && bars.some(pinned) ? '' : undefined}>
      {shows ? <AnnouncementStack bars={bars} /> : soft && notes.length === 0 ? <SoftLaunchNotice hidden={hidden} /> : null}
      <AnnouncementNotes bars={notes} />
      {!off && !hidden && <FileOfferBand />}
      {!off && !hidden && <ComputerLoginBand />}
      <ArrivalSay bars={bars} />
    </div>
  );
}

/** A bar's link, at most one: an allowed web address (opens in a new tab), or a Hub page this load serves; a page it does not serve has
 *  no link (the words stay). */
function linkOf(t: T, bar: Announcement, servingPage: ReturnType<typeof useServingPage>): { href: string; web: boolean; label: string } | null {
  const web = bar.link?.kind === 'web' ? bar.link.href : null;
  const page = bar.link?.kind === 'hub' ? servingPage(bar.link.path) : null;
  const href = web ?? (page && bar.link?.kind === 'hub' ? placeUnder(page, bar.link.path) : null);
  if (href === null) return null;
  // A link with no words of its own: one of Hoody's official pages is named by its site ("Hoody on X"), any other
  // reads "Learn more".
  const official = web ? officialPageSite(web) : null;
  return { href, web: web !== null, label: bar.linkLabel ?? (official ? t('announce.officialPage', { site: official }) : t('announce.learnMore')) };
}

/** Good news and notices that came once the page stood, one after the other, with the row's own words: its label, the sentence, its link
 *  as the button. Closing one closes the bar for good, as in the row; the others have their row the next time the page is loaded. */
function AnnouncementNotes({ bars }: { bars: readonly Announcement[] }) {
  const t = useStrings(strings);
  const go = useGo();
  const servingPage = useServingPage();
  useLateNotes(
    bars.map((bar) => ({
      key: lineOf(bar),
      show: () => {
        const link = linkOf(t, bar, servingPage);
        announcementShown(bar);
        return showToast(
          {
            tone: bar.kind === 'good_news' ? 'ok' : 'info',
            title: t(`announce.kind.${bar.kind}`),
            // The operator's sentence keeps its own direction (the row's dir="auto").
            body: `\u2068${bar.text}\u2069`,
            ...(link ? { action: { label: link.label, onAction: () => void (link.web ? openOutside(link.href) : go(link.href)), from: 'any' as const }, stays: true } : {}),
            onDismiss: () => void closeAnnouncement(bar, 'manual'),
          },
          NOTE_MS,
        );
      },
    })),
  );
  return null;
}

/** The newer file this standalone Hub's Hoody offers, as a band in the notice row (in flow; the kit Band wraps on a
 *  phone). Read once: the offer is kept before the Hub loads and only Dismiss changes it. Dismiss with focus in the row
 *  hands focus to the page, as the row's other bands do. */
function FileOfferBand() {
  const t = useStrings(strings);
  const [offer, setOffer] = useState(hubFileOffer);
  if (!offer) return null;
  const dismiss = () => {
    const held = document.activeElement?.closest('[data-hub-notice-row]') != null;
    offerHubFile(null);
    setOffer(null);
    if (held) focusPage();
  };
  return (
    <Band
      tone="neutral"
      size="table"
      icon="download"
      actions={<LinkButton variant="ghost" size="sm" href={offer.url}>{t('notice.downloadFile')}</LinkButton>}
      onDismiss={dismiss}
      closeLabel={t('notice.dismissFile')}
    >
      {t('notice.newerFile', { version: offer.version })}
    </Band>
  );
}

/** Says a bar that arrived after the row first drew: an incident assertively, a maintenance politely, once each. */
function ArrivalSay({ bars }: { bars: readonly Announcement[] }) {
  const t = useStrings(strings);
  const since = useRef(Date.now());
  const known = useRef<Set<string> | null>(null);
  const [said, setSaid] = useState<{ loud: string; calm: string }>({ loud: '', calm: '' });
  useEffect(() => {
    const first = known.current === null;
    const seen = known.current ?? new Set<string>();
    known.current = seen;
    const late = !first && Date.now() - since.current >= ARRIVAL_GRACE_MS;
    let loud = '';
    let calm = '';
    for (const a of bars) {
      if (seen.has(keyOf(a))) continue;
      seen.add(keyOf(a));
      if (!late) continue;
      const line = t('announce.say', { kind: t(`announce.kind.${a.kind}`), text: a.text });
      if (a.kind === 'incident') loud = loud ? `${loud} ${line}` : line;
      else if (a.kind === 'maintenance') calm = calm ? `${calm} ${line}` : line;
    }
    if (loud || calm) setSaid({ loud, calm });
  }, [bars, t]);
  return (
    <>
      <span className={SR_ONLY} aria-live="assertive" aria-atomic="true" data-hub-announce-say="assertive">
        {said.loud}
      </span>
      <span className={SR_ONLY} aria-live="polite" aria-atomic="true" data-hub-announce-say="polite">
        {said.calm}
      </span>
    </>
  );
}

/** The stack: the head (the first bar and the pinned incidents), then the rest behind "+N more". */
export function AnnouncementStack({ bars }: { bars: readonly Announcement[] }) {
  const t = useStrings(strings);
  const baseId = useId();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLElement>(null);
  // The first bar, and the incidents nobody may close that follow it (they sort first), up to PINNED_MAX.
  let headCount = 1;
  while (headCount < Math.min(bars.length, PINNED_MAX) && pinned(bars[headCount]!)) headCount += 1;
  const rest = bars.slice(headCount);
  const expanded = open && rest.length > 0;
  const rowId = (a: Announcement): string => `${baseId}-${a.id}`;
  const toggle: StackToggle | undefined =
    rest.length > 0 ? { expanded, count: rest.length, controls: rest.map(rowId).join(' '), onToggle: () => setOpen((v) => !v) } : undefined;

  // Before a bar leaves with focus in it: the next bar's controls, else the previous one's, else the page. Never the
  // stack's toggle, which may go with the bar that leaves.
  const moveFocus = useCallback((from: HTMLElement) => {
    if (!from.contains(document.activeElement)) return;
    // Rows on screen and staying: not behind "+N more", not already leaving (inert: focus there would drop to <body>).
    const rows = Array.from(box.current?.querySelectorAll<HTMLElement>('[data-hub-announce]') ?? []).filter(
      (r) => r === from || (!r.closest('[hidden]') && !r.closest('[inert]') && r.dataset.hubAnnouncePhase !== 'leaving'),
    );
    const at = rows.indexOf(from);
    const next = [...rows.slice(at + 1), ...rows.slice(0, Math.max(0, at)).reverse()];
    const to = next
      .map((r) => Array.from(r.querySelectorAll<HTMLElement>('button, a[href]')).find((c) => !c.hasAttribute('aria-expanded')))
      .find((x) => x !== undefined);
    if (to) to.focus();
    else focusPage();
  }, []);

  return (
    <section ref={box} className={s.annStack} aria-label={t('announce.region')} data-hub-announcements="">
      {/* One list under one parent, keyed by bar: a bar that moves from the rest to the head (the one above it closed)
          stays mounted, with its focus, its time left and a close it is already making. */}
      {bars.map((a, i) => (
        <AnnouncementRow key={keyOf(a)} id={rowId(a)} bar={a} concealed={i >= headCount && !expanded} toggle={i === 0 ? toggle : undefined} moveFocus={moveFocus} />
      ))}
    </section>
  );
}

/** The stack's "+N more" / "Show fewer" toggle, drawn on the first row before its close. */
interface StackToggle {
  expanded: boolean;
  count: number;
  /** The ids of the rest's rows. */
  controls: string;
  onToggle: () => void;
}

interface RowProps {
  bar: Announcement;
  /** The row's id (the toggle's aria-controls names the rest's rows). */
  id: string;
  /** Behind "+N more": not drawn, counts no view, its time does not run. */
  concealed?: boolean;
  toggle?: StackToggle;
  moveFocus: (from: HTMLElement) => void;
}

/** One bar. */
export function AnnouncementRow({ bar, id, concealed = false, toggle, moveFocus }: RowProps) {
  const t = useStrings(strings);
  const servingPage = useServingPage();
  const look = LOOK[bar.kind];
  const ref = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState<CloseReason | null>(null);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const tabShown = useTabInSight();
  const still = motionOff();
  const key = keyOf(bar);

  // The bar as last drawn: a poll hands a new object for the same bar, which must not restart its timers.
  const current = useRef(bar);
  current.current = bar;

  // Drawn on screen and in sight: the view and the seen for this tab session (core counts each revision once per tab
  // session). A tab out of sight counts nothing until it comes into sight.
  useEffect(() => {
    if (tabShown && !concealed) announcementShown(current.current);
  }, [key, tabShown, concealed]);

  // Closed once: the fold's two transitions (height and fade) each end, and the fallback timer may fire too.
  const closed = useRef(false);
  const done = useCallback((reason: CloseReason) => {
    if (closed.current) return;
    closed.current = true;
    closeAnnouncement(current.current, reason);
  }, []);
  const leave = useCallback(
    (reason: CloseReason) => {
      if (ref.current) moveFocus(ref.current);
      setFocused(false);
      if (motionOff()) done(reason);
      else setLeaving(reason);
    },
    [done, moveFocus],
  );
  useEffect(() => {
    if (leaving === null) return;
    const timer = window.setTimeout(() => done(leaving), LEAVE_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, done]);
  // A row taken off while it folds (maintenance, focus mode) still finishes its close.
  const leavingNow = useRef<CloseReason | null>(null);
  leavingNow.current = leaving;
  useEffect(
    () => () => {
      if (leavingNow.current !== null) done(leavingNow.current);
    },
    [done],
  );

  // Closing by itself: only time in sight counts; a hold keeps what was left. A live edit of the seconds (same
  // revision) applies at once: the time left is never more than the new total.
  const total = bar.autoCloseSeconds === null ? null : bar.autoCloseSeconds * 1000;
  if (total !== null) {
    const had = timeLeft.get(key);
    if (had === undefined || had > total) timeLeft.set(key, total);
  }
  const held = hovered || focused || !tabShown || concealed || leaving !== null;
  const [left, setLeft] = useState(() => timeLeft.get(key) ?? 0);
  useEffect(() => {
    if (total === null) return;
    // Never more than the total (the last run's cleanup saved its own remainder after a shorter total was set).
    const from = Math.min(timeLeft.get(key) ?? total, total);
    timeLeft.set(key, from);
    // The words show the time left now (a total that just appeared or shrank), held or not.
    setLeft(from);
    if (held) return;
    const started = Date.now();
    running.set(key, { from, started });
    const timer = window.setTimeout(() => {
      timeLeft.set(key, 0);
      leave('auto_seconds');
    }, from);
    // Reduced motion: the words count down once a second.
    const tick = still ? window.setInterval(() => setLeft(Math.max(0, from - (Date.now() - started))), 1000) : undefined;
    return () => {
      window.clearTimeout(timer);
      if (tick !== undefined) window.clearInterval(tick);
      running.delete(key);
      const now = Math.max(0, from - (Date.now() - started));
      timeLeft.set(key, now);
      setLeft(now);
    };
  }, [total, held, key, leave, still]);

  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    const to = e.relatedTarget;
    setFocused(to instanceof Node && e.currentTarget.contains(to));
  };

  const link = linkOf(t, bar, servingPage);
  const countdown = total !== null && still ? <span className={s.annCountdown}>{t('announce.closesIn', { count: Math.max(1, Math.ceil(left / 1000)) })}</span> : null;
  // Where the line starts when it is drawn (shown again after "Show fewer", or a new total): the time left now.
  const run = running.get(key);
  const leftNow = run ? Math.max(0, run.from - (Date.now() - run.started)) : (timeLeft.get(key) ?? total ?? 0);
  const elapsed = total === null ? 0 : Math.max(0, total - Math.min(leftNow, total));

  return (
    <div
      ref={ref}
      id={id}
      hidden={concealed}
      className={cx(s.annItem, leaving !== null && s.annLeaving)}
      data-hub-announce={bar.kind}
      data-hub-announce-id={bar.id}
      data-hub-announce-phase={leaving !== null ? 'leaving' : 'shown'}
      inert={leaving !== null}
      onPointerMove={(e) => {
        if (e.movementX !== 0 || e.movementY !== 0) setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={onBlur}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && leaving !== null) done(leaving);
      }}
    >
      <div className={s.annClip}>
        <Band
          tone={look.band}
          live="off"
          lead={
            <StatusPill tone={look.pill} dot={pinned(bar)} live={pinned(bar)} icon={pinned(bar) ? undefined : look.icon}>
              {t(`announce.kind.${bar.kind}`)}
            </StatusPill>
          }
          end={
            toggle ? (
              <TextButton icon={toggle.expanded ? 'chevron-up' : 'chevron-down'} aria-expanded={toggle.expanded} aria-controls={toggle.controls} onPress={toggle.onToggle}>
                {toggle.expanded ? t('announce.fewer') : t('announce.more', { count: toggle.count })}
              </TextButton>
            ) : undefined
          }
          onDismiss={bar.dismissible ? () => leave('manual') : undefined}
          closeLabel={t('announce.close')}
        >
          <span dir="auto" data-hub-announce-text="">
            {bar.text}
          </span>
          {/* The gap before the link is a space in the page's own direction (an en space, about the kit's small gap): a
              margin on the words' span (dir auto) put it on the far side when the words' direction is not the page's. */}
          {link !== null && (
            <>
              {'\u2002'}
              <Link href={link.href} variant="nav" iconEnd={link.web ? 'external' : 'arrow-right'}>
                {link.label}
              </Link>
            </>
          )}
          {countdown}
        </Band>
        {total !== null && !still && !concealed && <ProgressLine key={total} kind={bar.kind} total={total} elapsed={elapsed} held={held} />}
      </div>
    </div>
  );
}

/** The time left as a line that drains. Its start point is read once, when it mounts: after that the animation runs and
 *  pauses by itself (animation-play-state), so a hold or a re-render never moves it (a new negative delay would add
 *  the time already run a second time). It is drawn anew when its row is shown again (a hidden row's animation does
 *  not run) and when the total changes (keyed on it). */
function ProgressLine({ kind, total, elapsed, held }: { kind: BarKind; total: number; elapsed: number; held: boolean }) {
  const [delay] = useState(elapsed);
  return (
    <span
      className={cx(s.annProgress, KIND_LINE[kind])}
      aria-hidden="true"
      style={{ animationDuration: `${total}ms`, animationDelay: `-${delay}ms`, animationPlayState: held ? 'paused' : 'running' }}
    />
  );
}
