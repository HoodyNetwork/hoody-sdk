// A Board tile placed for a launch whose outcome is not proven yet: instead of the program it shows
// "may still be starting" with Check, and the program only once a read proves the launch (or the person dismisses
// it through the warned Dismiss, which also lifts the hold on a second copy).
//
// Contract, in plain words:
//   - The tile is matched to a launch by its computer and its place (terminal N, display N, web port), among this
//     session's launches and the recent list (so a reload still knows it). No match: the children, untouched.
//   - Held = unknown (an Open, Stop or read whose outcome was not confirmed, or a stored launch not read back yet)
//     or an Open still in flight. Anything a read proved (starting, running, ended) shows the children.
//   - Check is one status read (useApps check); it never sends the launch again. Dismiss asks first.
//   - Only a matched tile mounts the launcher's machine (useApps); every other tile costs one store lookup.
//   - Files launches: an unresolved Open-with launch at the place (an Open-with hold
//     there, or a marked row, that is not listed yet, still opening, or reads unknown: foreign_record included)
//     blocks the frame whatever a newer row there says, since a launch's time is stamped before it got its number.
//     The tile shows that launch's card (the oldest first) and Check reads that launch's own handle with its own
//     tag. The newest-row rule below applies only once none is unresolved. Its card's words are the row's (wordsFor).
//   - The launch card: at the place a screen or web app shows in (its display, its web port; never its
//     terminal tile, which is its terminal), a launch this tab sent (parts/arrival.ts) that is proven starting or
//     running but not there yet (no `ready`) shows what is happening instead of an empty display or a refused page:
//     its step, what it waits for, the time since Open, and more guidance after 15 s.
//     "Show the display now" shows the program and sends nothing. An ended launch can link to its terminal
//     and offer another open when the launch's identity is known.
//     A terminal app, a launch read back after a reload or another tab's launch: the program.
import type { Target } from '@core';
import { Button, Notice, OutcomeBanner, Spinner, Stack, cx, useNow, useStrings, type OutcomeKind } from '@kit';
import { Surface } from '@kit/look';
import { attemptsVersion, subscribeAttempts } from '@core';
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { OutputHere, type OutputHereProps } from '../../board/links';
import { LIVE } from '../data';
import { tileFits } from '../parts/board';
import { marked, rowView, type OpenApp } from '../logic';
import { elapsedOf, shown as showNow, useArrival } from '../parts/arrival';
import { slowLaunchKey, SLOW_MS } from '../parts/LaunchProgress';
import { isOpening } from '../parts/live';
import { owKey, recentKey } from '../parts/recent';
import strings from '../strings.en.json';
import { AppsDialogs } from './Dialogs';
import l from './launch.module.css';
import { heldAt, storedAt, useLaunchMatched } from './match';
import { rowSentence } from './openWith/useOpenWith';
import { placementOf, runAt, type Placement } from './placement';
import { useApps } from './useApps';

export interface LaunchHoldProps {
  /** The tile's computer. */
  target: Target;
  /** The tile's place on it. */
  at: Placement;
  /** The tile's program, shown when no unproven launch is there. */
  children: ReactNode;
  /** Move the same Board tile when the retry receives its display or port. */
  onPlaced?: ((place: Placement) => void) | undefined;
}

export function LaunchHold({ target, at, children, onPlaced }: LaunchHoldProps) {
  // The rule the Board's useLaunchHeld uses too (match.ts: the store and another tab's writes are followed).
  const matched = useLaunchMatched(target.project.id, target.container.id, at, LIVE);
  if (!matched) return <>{children}</>;
  return (
    <Held target={target} at={at} onPlaced={onPlaced}>
      {children}
    </Held>
  );
}

function Held({ target, at, children, onPlaced }: LaunchHoldProps) {
  const t = useStrings(strings);
  const [retryKey, followRetry] = useState<string>();
  const a = useApps({ target, keepCodes: true, nav: { select: () => undefined, onListed: followRetry, onHeld: followRetry } });
  const cid = target.container.id;
  // The newest launch at this place (a terminal number is reused once its launch ended).
  const row = useMemo(() => {
    if (retryKey) return a.rows.find((r) => r.key === retryKey);
    let best: OpenApp | undefined;
    for (const r of a.rows) {
      const run = a.snap.runs.get(r.key);
      if (run && runAt(run, cid, at) && (!best || r.startedAt > best.startedAt)) best = r;
    }
    return best;
  }, [a.rows, a.snap.runs, cid, at, retryKey]);
  const retryPlace = row && row.key === retryKey ? placementOf(row, a.snap.runs.get(row.key), isOpening(row.key)).now : undefined;
  useEffect(() => {
    if (!retryPlace || retryPlace.kind !== at.kind) return;
    const samePlace = retryPlace.kind === 'port'
      ? at.kind === 'port' && retryPlace.port === at.port && retryPlace.path === at.path
      : at.kind !== 'port' && retryPlace.session === at.session;
    // A number the address service does not open is no place for a tile: the launch card stays.
    if (!samePlace && tileFits(target, retryPlace)) onPlaced?.(retryPlace);
  }, [retryPlace, at, onPlaced, target]);
  const holds = useSyncExternalStore(subscribeAttempts, attemptsVersion);
  // The Open-with holds at this place (their rows may not be listed yet).
  const held0 = useMemo(
    () => heldAt(target.project.id, cid, at, LIVE),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- holds: a hold changed
    [holds, target.project.id, cid, at],
  );
  // Held mounts only on a match, so no row yet means the match is still being read in. A stored launch or an
  // Open-with hold here that this view has not listed yet (a reload, another tab reusing the terminal) may also be
  // newer than every listed row. Either way the program stays out until the row is listed and says whether it is
  // proven.
  const unread = useMemo(() => {
    const known = new Set<string>();
    const knownOw = new Set<string>();
    // A hidden row (removed, or its hold went) is not listed: a hold still kept there must list again first.
    for (const [key, r] of a.snap.runs) {
      if (a.snap.forgotten.has(key)) continue;
      known.add(recentKey(r));
      knownOw.add(owKey(r));
    }
    // A hold is listed only by its whole identity: a row at its place and command with another tag is another launch.
    return storedAt(a.snap, target.project.id, cid, at, LIVE).some((r) => !known.has(recentKey(r))) || held0.some((r) => !knownOw.has(owKey(r)));
  }, [a.snap, target.project.id, cid, at, held0]);
  // The unresolved Open-with launches at this place, oldest first: a listed row of a hold there, or a marked row
  // there, that is still opening or reads unknown. One of them blocks the frame whatever the newest row says.
  const blocking = useMemo(() => {
    const holdKeys = new Set(held0.map(owKey));
    const out: OpenApp[] = [];
    for (const r of a.rows) {
      const run = a.snap.runs.get(r.key);
      if (!run || !runAt(run, cid, at) || a.snap.forgotten.has(r.key)) continue;
      if (!holdKeys.has(owKey(run)) && !marked(r)) continue;
      if (r.state === 'unknown' || r.state === 'starting' || isOpening(r.key)) out.push(r);
    }
    return out.sort((x, y) => x.startedAt - y.startedAt);
  }, [a.rows, a.snap.runs, a.snap.forgotten, cid, at, held0]);
  if (!row && retryKey && a.snap.forgotten.has(retryKey)) return <>{children}</>;
  if (!row || unread) {
    return (
      <Frame label={t('hold.loading')}>
        <Loader step={t('hold.loading')} />
      </Frame>
    );
  }
  // An unresolved Open-with launch here comes first (its own card and Check); otherwise the newest row decides.
  const blocker = blocking[0];
  const shown = blocker ?? row;
  const held = !!blocker || row.state === 'unknown' || (row.key !== retryKey && isOpening(row.key));
  if (!held) return (
    <>
      <Arrival target={target} row={row} at={at} stopFailed={a.noteOf(row) === 'stopFailed'}
        onStop={row.state === 'running' || row.state === 'started' ? () => a.act(row, 'stop') : undefined}
        onRetry={() => a.act(row, 'openAgain')} onOptions={() => a.act(row, 'options')}>
        {children}
      </Arrival>
      <AppsDialogs a={a} />
    </>
  );
  const reading = a.snap.patches.get(shown.key)?.busy === 'check';
  const checking = shown.code === 'checking' || reading;
  // A Files launch says what its row says (wordsFor), so a record of another launch is never "may still be
  // starting" here and "can't tell" there.
  const title = marked(shown) ? rowSentence(shown) : t('hold.title', { name: shown.name });
  return (
    <Frame label={t('hold.title', { name: shown.name })}>
      {checking ? (
        <Loader step={t('hold.checking', { name: shown.name })} />
      ) : (
        // No handle came (start_unread): nothing to read back, so no Check; Stop tracking below stays.
        <OutcomeBanner
          kind="pending"
          title={title}
          body={t(shown.code === 'start_unread' ? 'outcome.unread.body' : 'hold.body')}
          {...(shown.code === 'start_unread' ? {} : { onCheck: () => void a.check(shown), checking: reading })}
        />
      )}
      <div className={l.actions}>
        <Button size="sm" variant="ghost" onPress={() => a.askForget(shown)}>
          {t('act.dismiss')}
        </Button>
      </div>
      <AppsDialogs a={a} />
    </Frame>
  );
}

/** Every state of a held tile in one centred frame on the tile's own theme surface: the tile body is
 *  the app window's colour, so the card never draws on it. */
function Frame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={l.hold} role="group" aria-label={label}>
      {/* The readable measure is this frame's own box; the kit Stack inside only spaces the states. */}
      <div className={l.frame}>
        <Stack gap={3}>{children}</Stack>
      </div>
    </div>
  );
}

/** The loader: a large spinner and the step as its title. */
function Loader({ step }: { step: string }) {
  return (
    <div className={l.loader}>
      <Stack gap={2} align="center">
        <Spinner size="lg" label={step} />
        <p className={l.title} aria-hidden="true">
          {step}
        </p>
      </Stack>
    </div>
  );
}

/** The launch card's case for a row: `wait` while a screen or web app this tab sent is proven starting or running
 *  but not there yet, `ended` when it ended before it was there, null otherwise (the program shows). */
export function arrivalKind(row: Pick<OpenApp, 'state' | 'opensIn' | 'ipv6Only' | 'code'>, since: number | undefined, at: Placement): 'wait' | 'ended' | null {
  if (since === undefined) return null;
  // Only where the app itself shows: a screen app's display, a web app's port (its terminal tile is its terminal).
  if (!(row.opensIn === 'screen' && at.kind === 'display') && !(row.opensIn === 'web' && at.kind === 'port')) return null;
  // A terminal the launch may have left behind keeps the row's own Remove flow, never this card.
  if (row.code === 'terminal_left' || row.code === 'terminal_replaced') return null;
  if (row.state === 'starting' || row.state === 'started' || (row.state === 'running' && !row.ipv6Only)) return 'wait';
  if (row.state === 'exited' || row.state === 'not_started') return 'ended';
  return null;
}

function Arrival({ target, row, at, children, onStop, onRetry, onOptions, stopFailed }: {
  target: Target; row: OpenApp; at: Placement; children: ReactNode; onStop?: (() => void) | undefined; onRetry: () => void; onOptions: () => void; stopFailed: boolean;
}) {
  const t = useStrings(strings);
  const since = useArrival(row.key);
  const kind = arrivalKind(row, since, at);
  const now = useNow(kind === 'wait');
  // The launch this page waited for: once its window is there, its output stays one press away under it.
  const [waited, setWaited] = useState<string>();
  const [put, setPut] = useState(false);
  if (kind === 'wait' && waited !== row.key) { setWaited(row.key); setPut(false); }
  const terminal = row.urls.terminal;
  const output = (more: Partial<OutputHereProps> = {}) => terminal && row.terminal
    ? <OutputHere key={row.key} target={target} session={row.terminal} name={row.name} href={terminal} {...more} />
    : null;
  if (!kind || since === undefined) {
    if (waited === undefined) return <>{children}</>;
    // The same holder with and without the bar, and when a newer launch is listed at this place: the program in it must not load again.
    return <div className={l.arrived}><div className={l.arrivedApp}>{children}</div>{waited !== row.key || put ? null : output({ place: 'foot', onDismiss: () => setPut(true) })}</div>;
  }
  const web = row.opensIn === 'web';
  if (kind === 'ended') {
    const v = rowView(row);
    const outcome: OutcomeKind = row.state === 'not_started' ? 'not_sent' : v.tone === 'bad' ? 'failed' : 'done';
    return (
      <Frame label={t(v.key as 'st.notStarted', { name: row.name })}>
        <OutcomeBanner
          // noDetails: no request failed; the computer reported the app's own end (its state and exit code)
          kind={outcome}
          title={t(v.key as 'st.notStarted', { name: row.name })}
          body={v.tone === 'bad' && row.exitCode !== undefined ? t('launch.exit', { code: row.exitCode }) : t('card.again')}
        />
        <div className={l.actions}>
          {v.tone === 'bad' && (v.primary === 'openAgain' || v.more.includes('openAgain')) ? (
            <Button size="sm" onPress={onRetry}>{t('act.retry')}</Button>
          ) : v.tone === 'bad' && (v.primary === 'options' || v.more.includes('options')) ? (
            <Button size="sm" onPress={onOptions}>{t('act.options')}</Button>
          ) : null}
          <Button size="sm" variant="secondary" onPress={() => showNow(row.key)}>
            {t(web ? 'card.showPageEnded' : 'card.showScreenEnded')}
          </Button>
        </div>
        {output()}
      </Frame>
    );
  }
  const step = row.state === 'starting' ? t('st.starting', { name: row.name }) : t('card.starting', { name: row.name });
  const slow = now - since >= SLOW_MS;
  const out = output(slow ? { hint: t('card.outputWhy') } : {});
  const slowKey = slowLaunchKey(row, !!out);
  const slowNote = slowKey === 'launch.slow' ? t(web ? 'card.slowOutputWeb' : 'card.slowOutput')
    : slowKey === 'launch.slowNoTerminal' ? t('launch.slowNoTerminal')
    : slowKey === 'launch.slowDownload' ? t('card.slowDownload') : t('launch.slowPreparing');
  const e = elapsedOf(now, since);
  const elapsed = e.key === 'card.elapsed.s' ? t('card.elapsed.s', e.v) : t('card.elapsed.m', e.v);
  return (
    <div className={cx(l.hold, l.start)} role="group" aria-label={step}>
      <Surface className={l.startCard}>
        <div className={l.startWords}>
          <div className={l.startHead}>
            <p className={l.title} aria-hidden="true">{step}</p>
            <Spinner label={step} />
            <span className={cx(l.wait, l.elapsed, l.startTime)}>{elapsed}</span>
          </div>
          {/* Two lines are kept free from the start: the later words move nothing. */}
          <p className={cx(l.wait, l.startNote)}>{slow ? slowNote : t(web ? 'card.waitWeb' : 'card.waitScreen')}</p>
          {stopFailed ? <Notice level="warn">{t('note.stopFailed')}</Notice> : null}
          <div className={l.startActs}>
            <Button variant="primary" onPress={() => showNow(row.key)}>{t(web ? 'card.showPage' : 'card.showScreen')}</Button>
            {slow && onStop ? <Button variant="ghost" className={l.startStop} onPress={onStop}>{t('act.stop')}</Button> : null}
          </div>
        </div>
        {out ? <div className={l.startOutput}>{out}</div> : null}
      </Surface>
    </div>
  );
}
