// The shell's own prompts in a terminal:
// - QuitPrompt: leaving the Hub (q, Ctrl-C) while work runs from it or a page holds unsaved work. The same question the
//   web's LeaveConfirm asks before a context switch (shell/LeaveConfirm.tsx): its title and body, the running count
//   (core leave holds) and each unsaved sentence (core switch guards), re-read every second; Stay (n, Esc, a click
//   outside) keeps everything, Leave anyway (y, Enter on it) quits. A second Ctrl-C while it is open leaves at once.
//   It closes and leaves by itself once nothing runs and nothing is unsaved (askLeave's answer then).
//   The button and the running-work line are this file's own words ("Leave anyway", "If you leave"): the web's are
//   for a switch that goes on ("Go on anyway", "If you go on"), which LeaveConfirm still asks here.
// - TermLock: the passcode lock (core applock) as a full-screen layer over the app while locked: a masked field,
//   Enter checks it, the web lock screen's messages (shell/LockScreen.tsx). Ctrl-F asks to forget this device (core
//   forgetHere, y confirms), as the web's Forget this browser. As the web screen: the terminal path's Forget that could
//   not finish (after the last wrong try, or a stored `out` met at start) leaves only its message and Enter to try it
//   again as the terminal path (forgetHere({ terminal: true })); a Forget asked here that failed says so and keeps the
//   field, since the passcode still opens the lock; a passcode turned off in another Hub leaves only its message (the
//   field could only fail); the wait and the tries-left warning read the stored record, never an `out` one.
// The web's SignOutConfirm and LeaveConfirm (switch questions) draw as they are, on the kit's ConfirmDialog sibling.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { leaveCount, noteLossesConfirmed, switchLosses, useLeaveCount } from '@core';
import { checkPasscode, forgetHere, lockView, MAX_TRIES, useLocked, useLockVersion, type CheckResult } from '@core/shell';
import { useStrings } from '@kit/strings';
import { sayDraftHeld } from '../../pages/bots/sayDrafts';
import shellStrings from '../../shell/strings.en.json';
import { Box, Mark, markSizeFor, Text, useFocusControl, useTerminalSize } from '../prim';
import { ButtonFace } from '../prim/ButtonFace';
import { Layer } from '../prim/Overlay';
import { useRenderer } from '../prim/engine';
import { hubKey } from './hubKey';
import { LineView, Modal, useLineEdit } from './layer';
import strings from './strings.en.json';

/** How often an open question re-reads the unsaved sentences (the web's REREAD_MS). */
export const REREAD_MS = 1000;

/** Whether leaving now loses something: work running from here, a page's unsaved work, or words typed to a Bot. */
export const somethingAtStake = (): boolean => leaveCount() > 0 || switchLosses().length > 0 || sayDraftHeld();

/** What leaving loses, a sentence each: the pages' own, and `draft` while words stand in a Bot's box. */
const lossesNow = (draft: string): string[] => (sayDraftHeld() ? [...switchLosses(), draft] : switchLosses());

/** Asks for confirmation before leaving the terminal. */
export function QuitPrompt({ open, onStay, onLeave }: { open: boolean; onStay: () => void; onLeave: () => void }) {
  const t = useStrings(shellStrings);
  const tt = useStrings(strings);
  const running = useLeaveCount();
  const [losses, setLosses] = useState<readonly string[]>([]);
  const [choice, setChoice] = useState<'stay' | 'leave'>('stay');
  // Said so that it is true of words that wait, that are on their way and that may have arrived.
  const draft = tt('leave.botDraft');
  useEffect(() => {
    if (!open) { setLosses([]); setChoice('stay'); return; }
    const read = () => {
      const now = lossesNow(draft);
      setLosses((was) => (was.length === now.length && was.every((l, i) => l === now[i]) ? was : now));
    };
    read();
    const id = setInterval(read, REREAD_MS);
    (id as { unref?: () => void }).unref?.();
    return () => clearInterval(id);
  }, [open, draft]);
  // Nothing at stake any more: the question has its answer.
  useEffect(() => { if (open && running === 0 && losses.length === 0 && !somethingAtStake()) onLeave(); }, [open, running, losses, onLeave]);
  if (!open) return null;
  const leave = () => {
    // Only what was shown is confirmed (LeaveConfirm's rule): a sentence named since shows first.
    const now = lossesNow(draft);
    if (now.some((l) => !losses.includes(l))) { setLosses(now); return; }
    noteLossesConfirmed(losses);
    onLeave();
  };
  return (
    <Modal
      title={running > 0 ? t('leave.title') : t('leave.unsavedTitle')}
      width={64}
      top="fifth"
      tone="danger"
      overLock
      onClose={onStay}
      footer={tt('leave.keys')}
      onKey={(k) => {
        if (k.key === 'Escape' || k.key === 'n') onStay();
        else if (k.key === 'y') leave();
        else if (k.key === 'Enter') (choice === 'leave' ? leave : onStay)();
        else if (k.key === 'ArrowLeft' || k.key === 'ArrowRight' || k.key === 'Tab') setChoice((c) => (c === 'stay' ? 'leave' : 'stay'));
      }}
    >
      <Text>{tt('leave.intro')}</Text>
      {running > 0 && <Text colour="muted">{'• ' + tt('leave.body', { count: running })}</Text>}
      {losses.map((l, i) => <Text key={i} colour="muted">{'• ' + l}</Text>)}
      <Box dir="row" gap={2} pad={{ top: 1 }}>
        {/* The shared button face; their keys are in the footer line under them. */}
        <Box onPress={onStay}><ButtonFace label={t('leave.stay')} focused={choice === 'stay'} /></Box>
        <Box onPress={leave}><ButtonFace label={tt('leave.confirm')} kind="danger" focused={choice === 'leave'} /></Box>
      </Box>
    </Modal>
  );
}

/** What the line under the field says. `forgetFailed`: a Forget (here, or the terminal path's) left data behind. */
type Line = { k: 'wrong' | 'wait' | 'check' | 'again' } | { k: 'forgetFailed'; terminal: boolean } | null;

function waitText(ms: number): string {
  const s = Math.max(1, Math.ceil(ms / 1000));
  return s >= 60 ? `${Math.ceil(s / 60)} min` : `${s} s`;
}

/** Rows the lock screen's frame and own lines take at most (every message showing, the forget question open); the
 *  large mark is drawn only in what is left above that. */
const LOCK_ROWS = 23;

/** The lock screen, full screen over the app while core is locked. Nothing behind it gets a key. */
export function TermLock() {
  const locked = useLocked();
  // The page under it: an approval's button does not keep the focus for the first Enter after the passcode, nor get it back while
  // locked (Overlay.ts useNoGuardedUnderLock, the same for the layers).
  const page = useFocusControl();
  useLayoutEffect(() => {
    if (!locked) return;
    page.keysBack();
    return () => page.keysBack();
  }, [locked, page]);
  useLockVersion();
  const term = useTerminalSize();
  const t = useStrings(shellStrings);
  const edit = useLineEdit();
  const [line, setLine] = useState<Line>(null);
  const [busy, setBusy] = useState(false);
  // 0: no question; otherwise the number of the question opened (each opening draws again, even No then Ctrl+F).
  const [askOpen, setAskOpen] = useState(0);
  const forgetAsk = askOpen !== 0;
  const askSeq = useRef(0);
  // The Forget question open, set the moment Ctrl+F opens it (as `checking`): an Enter in the same burst answers nothing
  // and starts no check while the question is up. The one source of truth for the keys (never the render's `forgetAsk`,
  // which is stale until a redraw: No then y in one burst would still forget).
  const asking = useRef(false);
  // The question as drawn: set once the open question is on screen. y forgets only then (Ctrl+F then y in one burst never
  // forgets a question nobody saw).
  const askShown = useRef(false);
  const setForgetAsk = (on: boolean) => {
    asking.current = on;
    askShown.current = false;
    setAskOpen(on ? ++askSeq.current : 0);
  };
  // Shown: a frame painted after this question's commit has reached the terminal, and the question on screen is the one
  // still open (not one closed and opened again since). The post-process step marks a paint of the committed question
  // (it runs on every paint, before the terminal gets the frame); the renderer's "frame" event comes only once a frame is
  // presented (never for a skipped or dropped one). A frame painted before the commit and presented after it is not the
  // question's: its post-process ran before this one was added.
  const renderer = useRenderer();
  useEffect(() => {
    if (askOpen === 0) return;
    let painted = false;
    const paint = (): void => { painted = true; };
    const presented = (): void => {
      if (!painted) return;
      stop();
      if (asking.current && askOpen === askSeq.current) askShown.current = true;
    };
    const stop = (): void => { renderer.removePostProcessFn(paint); renderer.off('frame', presented); };
    renderer.addPostProcessFn(paint);
    renderer.on('frame', presented);
    renderer.requestRender();
    return stop;
  }, [askOpen, renderer]);
  const [, tick] = useState(0);
  const episode = useRef(0);
  // A check under way, set the moment Enter starts it: `busy` is state and reaches the key handler only after a redraw, so a
  // Ctrl+F or a second Enter in the same burst still sees the check.
  const checking = useRef(false);
  // A right passcode unlocks inside checkPasscode, so this runs (and moves the episode) before submit's await returns,
  // and submit skips its own setBusy(false): clear it here, or the next lock refuses every key.
  useEffect(() => { if (!locked) { edit.set(''); setLine(null); setForgetAsk(false); setBusy(false); checking.current = false; episode.current++; } }, [locked]);
  const view = lockView();
  const stored = view.tries;
  // The wait is the stored record's, never an `out` one's (that record is the terminal path's, waiting on nothing).
  const waitUntil = stored && !stored.out ? stored.until : 0;
  const waitMs = waitUntil ? waitUntil - Date.now() : 0;
  const waiting = waitMs > 0;
  useEffect(() => {
    if (!locked || !waiting) return;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    (id as { unref?: () => void }).unref?.();
    return () => clearInterval(id);
  }, [locked, waiting]);
  if (!locked) return null;
  const mark = markSizeFor('lg', { cols: term.width - 8, rows: term.height - LOCK_ROWS });
  const forgetOnly = view.noWebLocks || view.record === 'malformed';
  const apply = (r: CheckResult) => {
    switch (r.k) {
      case 'unlocked': setLine(null); return;
      case 'wrong': setLine({ k: 'wrong' }); return;
      case 'wait': setLine({ k: 'wait' }); return;
      case 'again': setLine({ k: 'again' }); return;
      // Still here: the terminal path's Forget did not finish (a 'purged' one leaves the mount).
      case 'terminal': setLine({ k: 'forgetFailed', terminal: true }); return;
      case 'cancelled': return;
      default: setLine(r.k === 'check' || r.k === 'noSession' ? { k: 'check' } : null);
    }
  };
  // A Forget that could not finish: this screen's own, or the stored `out` of a terminal path that failed before (at start).
  // A stored `out` comes first: it can arrive after a Forget asked here failed (another Hub's last try), and then only the
  // terminal path is left.
  const failed = stored?.out ? ({ k: 'forgetFailed', terminal: true } as const) : line?.k === 'forgetFailed' ? line : null;
  // The terminal path's Forget to finish: the tries are out, so the passcode can never be taken again; only Try again stays.
  // A Forget asked here that failed keeps the field (the passcode still opens the lock): its message, and Ctrl+F again.
  const lockedOut = failed?.terminal === true;
  // No field while it could only fail: the terminal path to finish, a passcode turned off elsewhere, a lock that cannot be checked.
  const noField = forgetOnly || lockedOut || view.removed;
  const submit = async () => {
    // The passcode as typed, keys of this burst included (a digit and Enter before a redraw): the render's value would
    // check one digit short and spend a try (the last one locks the Hub out).
    const typed = edit.now();
    if (busy || checking.current || asking.current || waiting || !typed || noField) return;
    const ep = episode.current;
    edit.set('');
    checking.current = true;
    setBusy(true);
    let r: CheckResult;
    try { r = await checkPasscode(typed); } catch { r = { k: 'check' }; } finally { checking.current = false; }
    if (ep !== episode.current) return;
    setBusy(false);
    apply(r);
  };
  const forget = (terminal: boolean) => {
    setForgetAsk(false);
    if (forgetHere(terminal ? { terminal: true } : {}) === 'failed') setLine({ k: 'forgetFailed', terminal });
  };
  const left = stored && !stored.out ? MAX_TRIES - stored.n : null;
  let message: string | null = null;
  if (failed) message = t('notice.purgeBody');
  else if (view.removed) message = t('lock.removedElsewhere');
  else if (view.noWebLocks) message = t('lock.noWebLocks');
  else if (view.record === 'malformed') message = t('lock.screen.noVerifier');
  else if (line?.k === 'check') message = t('lock.screen.check');
  else if (line?.k === 'again') message = t('lock.screen.again');
  else if (left !== null && left > 0 && left <= 3) message = t('lock.screen.wrongLeft', { count: left });
  else if (line?.k === 'wrong') message = t('lock.screen.wrong');
  return (
    <Layer
      open
      kind="modal"
      level="lock"
      place={{ at: 'full' }}
      padX={2}
      onKeyFirst={(raw) => {
        if (raw.eventType === 'release') return true;
        const k = hubKey(raw);
        if (asking.current) {
          if (k.key === 'y') { if (askShown.current && !checking.current) forget(false); }
          else if (k.key === 'n' || k.key === 'Escape') setForgetAsk(false);
          return true;
        }
        // The terminal path to finish: Enter tries it again as the terminal path. Nothing else here.
        if (lockedOut) { if (k.key === 'Enter') forget(true); return true; }
        // The passcode was turned off in another Hub: nothing on this screen can open it (quit and start again).
        if (view.removed) return true;
        if (k.key === 'Enter') void submit();
        // Not while a passcode is being checked: its answer would land over the Forget's.
        else if (k.ctrlKey && k.name === 'f') { if (!busy && !checking.current) setForgetAsk(true); }
        else if (!forgetOnly && !waiting && !busy && !checking.current) edit.onKey(k);
        return true;
      }}
    >
      <Box dir="column" gap={1} pad={{ top: 1 }}>
        {/* The Hoody logo, as the web lock screen's: the large mark over the title where the terminal has the rows for
            it, else the small one beside it. */}
        <Box dir={mark === 'lg' ? 'column' : 'row'} gap={1} shrink={0}>
          <Mark size={mark} />
          <Text bold>{t('lock.screen.title')}</Text>
        </Box>
        {!noField && <Text colour="muted">{t('lock.screen.body')}</Text>}
        {!noField && (
          <Box dir="column" width={40}>
            <Text colour="muted">{t('lock.field')}</Text>
            <LineView edit={edit} mask />
          </Box>
        )}
        {waiting && <Text colour="warn">{'! ' + t('lock.screen.wait', { time: waitText(waitMs) })}</Text>}
        {busy && <Text colour="muted">{'…'}</Text>}
        {message && <Text colour="danger">{'✗ ' + message}</Text>}
        {forgetAsk ? (
          <Box dir="column">
            <Text bold>{t('lock.forgot.title')}</Text>
            <Text colour="muted">{t('lock.forgot.body')}</Text>
            <Text colour="faint">{'y ' + t('lock.screen.forget') + ' · n ' + t('leave.stay')}</Text>
          </Box>
        ) : lockedOut ? (
          <Text colour="faint">{`Enter ${t('notice.tryAgain')}`}</Text>
        ) : view.removed ? null : (
          <Text colour="faint">{`Enter ${t('lock.screen.unlock')} · Ctrl+F ${t('lock.screen.forgotAsk')}`}</Text>
        )}
      </Box>
    </Layer>
  );
}
