// The shared body of shell/ComputerRequired.tsx (web) and shell/ComputerRequired.term.tsx (terminal): which state shows
// and with which words and way out. Each side only wraps the result: the web in a PageFrame or a plain block, the
// terminal in a PageFrame or a column box.
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useCan, type ComputerStanding } from '@core';
import { Button } from '@kit/controls/Button';
import { ShellPicture } from '@kit/drawings/ShellPicture';
import type { PageHeaderProps } from '@kit/layouts/PageHeader';
import { useGo } from '@kit/nav';
import { Band } from '@kit/states/Band';
import { EmptyState, ErrorState, Skeleton } from '@kit/states/States';
import { FreePlanAvailability } from '@kit/states/FreePlanAvailability';
import { type Translate, useStrings } from '@kit/strings';
import { type ShellComputer, type ShellData, useInShell, useShellData } from './context';
import { followPageLink, type PageLink, usePageLink } from './pageLinks';
import { openComputerSwitcher, useComputerSwitcherReady, useSwitcherInMenu } from './Switchers';
import strings from './strings.en.json';

interface ComputerRequiredBase {
  /** none: no computer chosen · stopped: the chosen one is not running · failed: reading it failed. none shows as
   *  loading, or as not loaded with Try again, until the shell's computer list is known. A known list with no
   *  computer at all is not "none": it says there are none yet, with Get a computer (or, in a realm that is empty
   *  while other realms hold computers, Show all realms); the page's title, body and action are for the pick. */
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
    const other = notRunningWords(t, lifecycle, name, computers !== null && action !== null, !inMenu && action !== null && shell.computers.some((c) => c.id !== shell.computerId), shell.startsWatched?.has(about) === true, shell.computers.find((c) => c.id === about)?.making);
    const said = other?.title ?? title ?? (name ? t('cr.stopped.titleNamed', { name }) : t('cr.stopped.title'));
    if (props.inline && props.line) return <Band tone="warn" size="table" /* noDetails: how the computer stands as last read, not a rejection */>{said}</Band>;
    return (
      <EmptyState
        icon="computer"
        waiting={lifecycle === 'starting'}
        // Stopped and starting have a drawing; paused, failed, expired and the rest are not "off" and keep the icon.
        picture={lifecycle === 'starting' ? <ShellPicture kind="starting" /> : other === null ? <ShellPicture kind="off" /> : undefined}
        title={said}
        body={other ? other.body : body === undefined ? (showsOpen ? t('cr.stopped.body') : t('cr.stopped.bodyNoLink')) : (body ?? undefined)}
        action={action === undefined ? open : (action ?? undefined)}
      />
    );
  }
  // No computer at all in what the top bar lists: not a pick; the page's pick words give way to the shell's.
  const none = inShell && shell.computers.length === 0 ? noComputersYet(t, shell, mayCreate, computers, go) : null;
  // With a computer to pick, the way out is the pick itself, in place.
  const pick = action === undefined && canPick ? <Button onPress={openComputerSwitcher}>{t('cr.pickComputer')}</Button> : undefined;
  const fallback = (
    <EmptyState
      icon="computer"
      // None here, and a way to one: its free place. With one to pick, or no way to one, the icon.
      picture={none?.way ? <ShellPicture kind="none" /> : undefined}
      title={none ? none.title : (title ?? t('cr.none.title'))}
      // The pick's words, the page's own too, name the top bar: with the pick in the account menu the button says it alone.
      body={none ? none.body : inMenu && pick ? undefined : body === undefined ? t('cr.none.body') : (body ?? undefined)}
      action={none ? (none.way ? <Button variant="primary" onPress={none.way.press}>{none.way.label}</Button> : undefined) : action === undefined ? pick : (action ?? undefined)}
    />
  );
  // No server either: the same card in its place, about the server (inline, in the page's own words for what needs it).
  return none && mayCreate ? <FreePlanAvailability title={props.inline ? title : undefined}>{fallback}</FreePlanAvailability> : fallback;
}

/** The known computer list is empty: what the top bar lists has no computer at all. In one realm that says only that
 *  this realm is empty (a computer in no realm counts for no realm, so the other realms' counts cannot prove the account
 *  has none), with All realms as the way out where the session may switch. "None yet" is said only for All realms: its
 *  way out is the Computers page's Get a computer drawer; a session that cannot create a computer (a token session never
 *  has the account capability) or a load without Computers gets the words alone, never a dead button. */
function noComputersYet(
  t: Translate<typeof strings>,
  shell: ShellData,
  mayCreate: boolean,
  computers: PageLink | null,
  go: (to: string) => void,
): { title: string; body: string; way?: { label: string; press: () => void } } {
  const setRealm = shell.setRealm;
  if (shell.realmId !== 'all') {
    if (!setRealm) return { title: t('cr.emptyRealm.title'), body: t('cr.emptyRealm.bodyPinned') };
    return { title: t('cr.emptyRealm.title'), body: t('cr.emptyRealm.body'), way: { label: t('cr.showAllRealms'), press: () => setRealm('all') } };
  }
  const get = mayCreate && computers ? { kind: computers.kind, href: `${computers.href}?get=1` } : null;
  return {
    title: t('cr.empty.title'),
    body: t(mayCreate ? 'cr.empty.body' : 'cr.empty.bodyCannot'),
    ...(get ? { way: { label: t('cr.getComputer'), press: () => followPageLink(get, go) } } : {}),
  };
}
