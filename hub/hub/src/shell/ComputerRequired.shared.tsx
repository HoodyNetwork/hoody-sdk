// The shared body of shell/ComputerRequired.tsx (web) and shell/ComputerRequired.term.tsx (terminal): which state shows
// and with which words and way out. Each side only wraps the result: the web in a PageFrame or a plain block, the
// terminal in a PageFrame or a column box.
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { isFramed, useCan, useSetupState, type ComputerStanding, type SetupState } from '@core';
import { Button } from '@kit/controls/Button';
import { TextButton } from '@kit/controls/Link';
import { ShellPicture } from '@kit/drawings/ShellPicture';
import type { PageHeaderProps } from '@kit/layouts/PageHeader';
import { useGo } from '@kit/nav';
import { Band } from '@kit/states/Band';
import { EmptyState, ErrorState, Skeleton } from '@kit/states/States';
import { OffScreen } from '@kit/states/OffScreen';
import { useKeepsPress, useRestartComputer } from '@kit/states/RestartComputer';
import { FreePlanAvailability } from '@kit/states/FreePlanAvailability';
import type { ServerStep } from '@kit/states/serverStep.pure';
import { type Translate, useStrings } from '@kit/strings';
import { type ShellComputer, type ShellData, useInShell, useShellData } from './context';
import { followPageLink, type PageLink, usePageLink } from './pageLinks';
import { openComputerSwitcher, useComputerSwitcherReady, useSwitcherInMenu } from './Switchers';
import strings from './strings.en.json';

interface ComputerRequiredBase {
  /** none: no computer chosen · stopped: the chosen one is not running · failed: reading it failed. none shows as
   *  loading, or as not loaded with Try again, until the shell's computer list is known. A known list with no
   *  computer at all is not "none": it says there are none yet, or none in this realm, with New computer (in a realm it goes
   *  into that realm) or, where none can be made, why and the way out; the page's title, body and action are for the pick. */
  state: 'none' | 'stopped' | 'failed';
  /** With `stopped`: how the computer stands, in core's words (computerStanding). One that is not stopped but paused,
   *  starting, failed, unclear, expired, deleted or on a reinstalled server is said to be that, in one wording for every
   *  page (notRunningWords), in place of the page's stopped title and body. Absent: stopped. */
  lifecycle?: ComputerStanding;
  /** The computer's name, for the stopped title. */
  name?: string;
  /** The computer the state is about, when it may be another than the one the top bar shows (a file pane's). */
  computerId?: string;
  /** The page's own words; each state has a default. `body={null}`: no body. */
  title?: string;
  body?: ReactNode;
  /** Replaces Open Computers (stopped) or adds an action (none). Pass null for none. */
  action?: ReactNode;
  /** The page's own content that stays at the top while it waits for a computer (Scripts' builds in this browser):
   *  under the header, above the state. */
  top?: ReactNode;
  /** failed: the rejection of the read that failed: its reason shows with the state and its facts sit behind Details. */
  error?: unknown;
  /** failed: Try again. */
  onRetry?: () => void;
  retrying?: boolean;
  className?: string;
}
/** A page: its own header in a PageFrame (`header`). `inline`: a host that is not a page (a pane in a drawer): the state
 *  alone, no PageFrame and no PageHeader, so no h1 of its own; the host's section sets the heading level (inside a strict
 *  section the state's title is not a heading). The list's loading and not-loaded states are the same either way.
 *  `line` (with `stopped`): one Band with the state's title alone, for a host whose own content stays on screen (an open form
 *  that can't be saved meanwhile). */
export type ComputerRequiredProps = ComputerRequiredBase &
  (
    | { inline?: false; /** The page's own header, so the state lines up with the page it stands in for. */ header: PageHeaderProps }
    | { inline: true; header?: never; line?: boolean }
  );

/** What a computer that is not running is said to be, by its state; null when it is plainly stopped (the page's own
 *  words, or the stopped defaults). `opens`: the words may send the person to Computers. `picks`: they may name the top
 *  bar's pick of another computer (not on the computer's own page or pane, which that pick does not change, and not while
 *  the top bar lists no other). The titles say the state as every computer row does: failed, or not known. Under both
 *  the body says that whether it runs is not known, never that it is stopped or can be started. An expired one can't be started by anything (the Computers page says the same).
 *  `itself`: the shell follows this computer's start (ShellData.startsWatched), so the page opens by itself and says so.
 *  `making`: the computer has never run yet (ShellComputer.making): it is being made, and a long wait says why. */
function notRunningWords(t: Translate<typeof strings>, lifecycle: ComputerStanding | undefined, name: string | undefined, opens: boolean, picks: boolean, itself: boolean, making: ShellComputer['making']): { title: string; body?: string } | null {
  const who = { name: name || t('top.computerUnnamed') };
  switch (lifecycle) {
    case 'paused':
      return { title: t('cr.paused.title', who), body: opens ? t('cr.paused.body') : t('cr.paused.bodyNoLink') };
    case 'starting':
      return { title: making ? t('cr.making.title', who) : t('cr.starting.title', who), body: !itself ? t('cr.starting.body') : making === 'long' ? t('cr.making.long') : t('cr.starting.bodyOpens') };
    case 'failed':
    case 'attention':
      return { title: lifecycle === 'failed' ? t('cr.failed.title', who) : t('cr.attention.title', who), body: opens ? t('cr.attention.body') : t('cr.attention.bodyNoLink') };
    case 'gone':
      return { title: t('cr.gone.title', who), ...(picks ? { body: t('cr.gone.body') } : {}) };
    case 'expired':
      return { title: t('cr.expired.title', who), body: picks ? t('cr.expired.body') : t('cr.expired.bodyOwn') };
    case 'reinstalled':
      return { title: t('cr.reinstalled.title', who), body: picks ? t('cr.reinstalled.body') : t('cr.reinstalled.bodyOwn') };
    default:
      return null;
  }
}

/** The computer's dark screen with its one button: Start, sent and followed by the kit's one journey (kit/states/RestartComputer,
 *  core/restart.ts), the same as in the menu. That journey is kept outside the page, so between the press and the open page the screen
 *  says "Starting" all the way, whatever the lists say meanwhile. A page's own `action` stays the only button. */
function Off({ id, name, standing, title, why, open, openWhy, own }: {
  id: string; name: string | undefined; standing: 'stopped' | 'paused' | 'starting'; title: string; why: ReactNode; open: ReactNode; openWhy: string; own: ReactNode;
}) {
  const t = useStrings(strings);
  const listed = useShellData().computers.find((c) => c.id === id);
  // A restart pressed on the page under this screen, and not sent yet, goes on waiting.
  useKeepsPress(id);
  const start = useRestartComputer({
    computer: { id, ...(name ? { name } : {}) },
    // Start itself goes to the account API by the id alone, so it is offered without a known server too; whether the computer
    // answers again can then only be told by the list.
    target: listed?.target ?? (listed?.project ? { project: { id: listed.project }, container: { id } } : null),
  });
  const who = name || listed?.name;
  const going = listed?.making || !who ? title : t('cr.on.title', { name: who });
  // Nothing was sent yet: what it waits for, with Cancel where there is a title of its own ("Waiting for atlas").
  if (start.at === 'working' && start.before !== undefined) return <OffScreen waits title={start.title ?? going} why={start.line} action={own === undefined && start.title !== null ? start.button : own} />;
  // The page's own button stays beside the wait.
  if (start.at === 'working') return <OffScreen waits title={going} why={listed?.making ? why : t('cr.starting.bodyOpens')} action={own} />;
  // Started from elsewhere and not followed here: the way to Computers stays.
  if (standing === 'starting') return <OffScreen waits title={going} why={why} action={own === undefined ? open : own} />;
  // Start only for a computer that is known to be stopped, here and in the top bar's list.
  const mine = own === undefined && standing === 'stopped' && listed?.lifecycle === 'stopped';
  if (mine && start.at === 'ask' && start.button) return <OffScreen title={title} kept={t('cr.off.kept')} why={why} action={start.button} />;
  // It did not come back, was refused, or this sign-in may not start it: its own words, with its button or the way to Computers.
  if (mine && start.at === 'ended') return <OffScreen title={title} why={start.line} action={start.button ?? open} />;
  return <OffScreen title={title} kept={t('cr.off.kept')} why={why === undefined ? openWhy : why} action={own === undefined ? open : own} />;
}

/** The state to draw under the header (or alone, inline). */
export function useComputerRequiredContent(props: ComputerRequiredProps): ReactNode {
  const { state, lifecycle, name, title, body, action, error, onRetry, retrying } = props;
  const t = useStrings(strings);
  const go = useGo();
  const computers = usePageLink('computers');
  const switcher = useComputerSwitcherReady();
  // A design whose top bar has no switchers: no words may send the person there. The button opens the pick itself.
  const inMenu = useSwitcherInMenu();
  const shell = useShellData();
  const inShell = useInShell();
  const mayCreate = useCan('account');
  const canPick = shell.computers.length > 0 && switcher;
  const billing = usePageLink('billing');
  // The account's own state says whether a computer can be made: the same read as the card about the server.
  const empty = state === 'none' && inShell && shell.computers.length === 0;
  const setup = useSetupState({ enabled: empty && mayCreate && !shell.computersRead });
  // none needs a known list: while the shell's list loads it reads as loading, and a failed read as not loaded
  // with the shell's Try again, never "No computer selected". The person's Try again keeps that button on screen,
  // busy, through its own read (focus stays on it); any other read shows loading. The attempt ends when its read is
  // seen ending, or when the retry's promise settles while no loading shows: a read that failed before any loading
  // render was seen. A promise that settles while loading still shows leaves the end to that read (no flash).
  const read = state === 'none' ? shell.computersRead : undefined;
  const [askedAgain, setAskedAgain] = useState(false);
  const attempt = useRef(0);
  const shown = useRef(read);
  useEffect(() => {
    shown.current = read;
    if (read !== 'loading') setAskedAgain(false);
  }, [read]);
  const retry = shell.retryComputers;
  const retryHere = (run: () => unknown) => {
    const me = ++attempt.current;
    setAskedAgain(true);
    const p = run();
    if (p instanceof Promise) void p.finally(() => { if (attempt.current === me && shown.current !== 'loading') setAskedAgain(false); });
  };

  if (read === 'unknown' || (read === 'loading' && askedAgain)) {
    const again = retry ? { onRetry: () => retryHere(retry), retrying: read === 'loading' } : {};
    return <ErrorState title={t('top.computerNotLoaded')} body={t('cr.list.failedBody')} {...again} />;
  }
  if (read === 'loading') return <Skeleton rows={4} />;
  if (state === 'failed') {
    return <ErrorState {...(title !== undefined ? { title } : {})} {...(body !== undefined ? { body } : {})} {...(error !== undefined ? { error } : {})} {...(onRetry ? { onRetry } : {})} {...(retrying ? { retrying } : {})} />;
  }
  if (state === 'stopped') {
    // The default body names Computers only when its button is there.
    const showsOpen = action === undefined && computers !== null;
    const open = showsOpen ? <Button onPress={() => followPageLink(computers, go)}>{t('cr.openComputers')}</Button> : undefined;
    // The words name Computers while this load has it, unless the host wants no way out here (`action={null}`: it is on
    // the computer's own page already).
    const about = props.computerId ?? shell.computerId ?? '';
    const listed = shell.computers.find((c) => c.id === about);
    const other = notRunningWords(t, lifecycle, name, computers !== null && action !== null, !inMenu && action !== null && shell.computers.some((c) => c.id !== shell.computerId), shell.startsWatched?.has(about) === true, listed?.making);
    const said = other?.title ?? title ?? (name?.trim() ? t('cr.stopped.titleNamed', { name }) : t('cr.stopped.title', { name: listed?.name?.trim() || t('computer.thisStart') }));
    if (props.inline && props.line) return <Band tone="warn" size="table" /* noDetails: how the computer stands as last read, not a rejection */>{said}</Band>;
    // Off, paused or starting: the computer's dark screen, as on its own page. The page's words say what it is needed for.
    if (other === null || lifecycle === 'paused' || lifecycle === 'starting') {
      return (
        <Off
          id={about}
          name={name}
          standing={lifecycle === 'starting' ? 'starting' : other ? 'paused' : 'stopped'}
          title={other ? other.title : name?.trim() ? t('cr.off.title', { name }) : said}
          why={other ? other.body : body}
          open={showsOpen ? <Button variant="primary" onPress={() => followPageLink(computers, go)}>{t('cr.openComputers')}</Button> : undefined}
          openWhy={showsOpen ? t('cr.stopped.body') : t('cr.stopped.bodyNoLink')}
          own={action}
        />
      );
    }
    return (
      <EmptyState
        icon={lifecycle === 'gone' ? 'not-found' : 'warn'}
        title={said}
        body={other.body}
        action={action === undefined ? open : (action ?? undefined)}
      />
    );
  }
  // No computer at all in what the top bar lists: not a pick; the page's pick words give way to the shell's.
  const none = empty ? noComputersYet(t, shell, setup.data, mayCreate, computers, go) : null;
  // In a box of its own, so it takes no plate beside the one button.
  const all = none?.others && shell.setRealm ? <span><TextButton onPress={() => shell.setRealm?.('all')}>{t('cr.showAllRealms')}</TextButton></span> : undefined;
  const stuck = none && mayCreate ? noneToMake(setup.data) : null;
  // With a computer to pick, the way out is the pick itself, in place.
  const pick = action === undefined && canPick ? <Button onPress={openComputerSwitcher}>{t('cr.pickComputer')}</Button> : undefined;
  const renew = billing && !isFramed() ? <Button variant="primary" onPress={() => followPageLink(billing, go)}>{t('cr.ended.renew')}</Button> : undefined;
  const fallback = stuck?.mode ? (
    <FreePlanAvailability
      mode={stuck.mode}
      title={stuck.ended ? t('cr.ended.title') : none?.title}
      {...(stuck.ended ? { icon: 'error' as const, body: t('cr.ended.body'), action: renew } : {})}
      also={all}
      onRefresh={setup.refetch}
    />
  ) : stuck ? <EmptyState icon={stuck.ended ? 'error' : 'server'} title={stuck.ended ? t('cr.ended.title') : none?.title ?? ''} body={t('cr.ended.body')} action={renew} secondary={all} /> : (
    <EmptyState
      icon="computer"
      // None here, and a way to one: its free place. With one to pick, or no way to one, the icon.
      picture={none?.way ? <ShellPicture kind="none" /> : undefined}
      title={none ? none.title : (title ?? t('cr.none.title'))}
      // The pick's words, the page's own too, name the top bar: with the pick in the account menu the button says it alone.
      body={none ? none.body : inMenu && pick ? undefined : body === undefined ? t('cr.none.body') : (body ?? undefined)}
      action={none ? (none.way ? <Button variant="primary" onPress={none.way.press}>{none.way.label}</Button> : undefined) : action === undefined ? pick : (action ?? undefined)}
      secondary={all}
    />
  );
  // No server either: the same card in its place, about the server (inline, in the page's own words for what needs it).
  return none && mayCreate ? <FreePlanAvailability title={props.inline ? title : undefined}>{fallback}</FreePlanAvailability> : fallback;
}

/** The known computer list is empty: what the top bar lists has no computer at all. In one realm that says only that
 *  this realm is empty (a computer in no realm counts for no realm, so the other realms' counts cannot prove the account
 *  has none); "none yet" is said only for All realms. The way out is the same in both, the Computers page's New computer
 *  window: with a realm picked it makes the computer in that realm. A session that cannot create a computer (a token
 *  session never has the account capability) or a load without Computers gets the words alone, never a dead button.
 *  `others`: computers are known outside this realm, so All realms has something to show. */
function noComputersYet(
  t: Translate<typeof strings>,
  shell: ShellData,
  setup: SetupState | undefined,
  mayCreate: boolean,
  computers: PageLink | null,
  go: (to: string) => void,
): { title: string; body?: string; way?: { label: string; press: () => void }; others?: boolean } {
  const get = mayCreate && computers ? { kind: computers.kind, href: `${computers.href}?get=1` } : null;
  const way = get ? { way: { label: t('cr.getComputer'), press: () => followPageLink(get, go) } } : {};
  if (shell.realmId === 'all') return { title: t('cr.empty.title'), body: t(mayCreate ? 'cr.empty.body' : 'cr.empty.bodyCannot'), ...way };
  const body = get ? t('cr.emptyRealm.body') : !shell.setRealm ? t('cr.emptyRealm.bodyPinned') : mayCreate ? undefined : t('cr.empty.bodyCannot');
  return {
    title: t('cr.emptyRealm.title'),
    ...(body ? { body } : {}),
    ...way,
    others: setup?.accountComputers === true || shell.realms.some((r) => r.id !== shell.realmId && !!r.computers),
  };
}

/** Why New computer could make none now, as far as the account's state says it (the Computers page says the same); null:
 *  nothing known stands in its way. `mode`: said by the card about the server. `ended`: the last server's time is over;
 *  neither: its servers wait for a payment, and Renew is the way out, as after an end. An
 *  account that never had a server is not here: the card about the server speaks for it first. */
function noneToMake(setup: SetupState | undefined): { mode?: ServerStep; ended?: boolean } | null {
  if (!setup) return null;
  const coming = setup.reserved ? { mode: 'paidReserved' as const } : setup.reservedUnread ? { mode: 'reservedUnread' as const } : {};
  if (setup.kind === 'expired') return { ended: true, ...coming };
  if (setup.kind === 'reinstalled' && setup.room === 'none') return { mode: 'choices', ...coming };
  return setup.blocked === 'full' ? { mode: 'full' } : setup.blocked ? {} : null;
}
