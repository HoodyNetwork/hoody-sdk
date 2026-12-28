// Claude Code (and Antigravity, the same section drawn for agent 'antigravity': AntigravitySection): its state, and
// whether new Hub chats use it. Antigravity's differences: its sign-in command is the agent's own `login_hint`, typed only
// when it is the bridge's Antigravity login shape (agyLink.ts loginCommandOf); its sign-in page and the pasted code are read and
// checked by agyLink.ts (AgySignInAssist); it has no typed install; it shows its plan tier and a bar per quota window; it
// offers copying a sign-in already on the computer (the bridge's import, when the agent says one is there) and signing out
// (the bridge's own commands, agyLink.ts agyCommandsOf, typed like the sign-in: a 'logout' step done once the computer reads
// signed out); a FAILED sign-in offers Sign in again in the same terminal; its copies to other computers are its own
// (ClaudeCopies and ClaudeTransfer for agent 'antigravity': its sign-in only). Both share one hold of the realm's chat default (claudeHold.ts).
// Claude Code: its state, and whether new Hub chats use it. Install, update and sign-in enter a fixed command
// into a terminal on the computer (Enter included), once per step and per press; a write whose
// answer may have gone through is never sent again (typeSetup). "Do it myself" shows the same command to copy. Every
// change is read back before it is called saved.
// A setup terminal that showed nothing ("nothing seems to appear"): the terminal shows inline at once (the Board's Frame: its sandbox lets a
// link Claude prints open a new tab), addressed exactly as a Board tile (useInlineProgramUrls: the Hub's palette, no
// terminal toolbar; Open in a new tab gets the plain address), resizable by its bottom edge (kit Splitter), and while it
// waits the page reads Claude Code again on its own (useSetupWatch) until the step reads done. The terminal may read this
// device's clipboard (paste into it) only when the platform says the computer's project is the signed-in account's own
// (core useOwnProject, read once per project from the moment the section shows); another account's project, a failed
// read or one still out: no clipboard-read, and the frame is drawn again when the answer changes the grant.
// Layout: the state and use rows (SettingGroup), then the setup step as its own block (SubSection: one
// sentence, the sign-in link and the code field while a sign-in waits, the terminal, then one row of actions), then
// the copies to other computers.
// The terminal is drawn BEFORE its command is typed (typeSetup `ready`): the frame attaches and sizes the terminal first
// (waitAttached, at most 10 s), so Claude prints at the width the person sees and the link in the terminal is not cut.
// A sign-in's link is also shown by the page itself (SignInAssist): read from the terminal's own byte output, never its
// screen, accepted only when it is one of Claude's own sign-in pages (claudeLink.ts), with Copy link and Open sign-in
// page. The code Claude then gives is pasted in a field here and typed into the terminal for the person, once, with
// Enter (sendCode), and only while the terminal's last line is Claude's prompt for it (else nothing is typed and the
// page says so: a code typed at a shell prompt would run as a command). The field is emptied once the code was typed
// and the code is kept nowhere. A write whose answer was lost is "may have gone through": Check again reads Claude
// Code's sign-in, and no other code is sent meanwhile. The link watch goes on while the sign-in waits and reads
// only what was printed since the command was last typed, so a command run again shows its new link, never the old.
import { capture, hostEnv, plan as corePlan, useOwnProject } from '@core';
import { Band, Button, ConfirmDialog, CopyButton, CopyField, Disclosure, EmptyState, ErrorState, formatDateTime, InlineActions, Meter, OutcomeBanner, RestartLine, Row, SettingGroup, SettingRow, Skeleton, Splitter, StatusLine, SubSection, TextButton, TextField, useStrings, type AnyAction } from '@kit';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type CSSProperties } from 'react';
import { Frame, useInlineProgramUrls } from '../../board/links';
import { isStale, type Api, type TermApi, type TermOwned } from '../api';
import { checkClaude, heldClaudeNow, heldOnRow, sendClaude, stopClaude, useHeldClaude, type ClaudeChange } from '../claudeHold';
import { attachedCount, checkSetupCreate, closeSetup, readSignInLink, sendCode, setupDone, signInCodeOf, typeSetup, waitAttached, type Delegated, type SetupStep } from '../flows-claude';
import { agyCodeSpent, agySendOpen, agySpent, readAgyLogin, readAgyLogout, sendAgyCode, type AgyCodeResult } from '../flows-agy';
import { agyCodeOf, agyCommandsOf } from '../agyLink';
import { AGY } from '../acp';
import { agyOf, claudeCard, claudeLoginOf, claudeOf, COMMANDS, type ClaudeCard } from '../logic';
import strings from '../strings.en.json';
import type { ModelAt } from '../modelHold';
import { shownComputer } from '../shownGate';
import type { AgyQuota } from '../acp';
import type { ClaudeState } from '../types';
import { ClaudeCopies, ClaudeTransfer } from '../models/claude/Transfer';
import { useAi } from './ctx';
import { failedUi, pendingUi, type Ui } from './outcome';
import { setupCreates, setupKey, type SetupCreate } from './setupCreates';
import s from './parts.module.css';

/** The setup watch: one read of Claude Code every POLL_MS, never two at once, for at most POLL_MAX reads (10 min). */
export const POLL_MS = 5_000;
export const POLL_MAX = 120;

/** While `on` (a typed step waits): reads Claude Code again every POLL_MS, the next read only after the last answered, and
 *  calls `done` once a read says the step is done. Stops on unmount, when `on` or `where` (computer and realm) changes,
 *  after POLL_MAX reads, and once done. A failed or stale read is only "not yet". `round`: another number starts the POLL_MAX reads
 *  anew (a code went in: the page says that it looks, however long the person took to get it). */
function useSetupWatch(on: boolean, where: string, api: Api, realm: string | null, step: SetupStep | null, done: () => void, agent: Delegated = 'claude', round = 0) {
  const cb = useRef(done);
  cb.current = done;
  useEffect(() => {
    if (!on || !realm || !step) return;
    let live = true;
    let n = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      n += 1;
      let ok = false;
      try {
        const r = await api.acp(realm);
        ok = !isStale(r) && setupDone(step, agent === AGY ? agyOf(r, null) : claudeOf(r, null));
      } catch {
        ok = false;
      }
      if (!live) return;
      if (ok) {
        cb.current();
        return;
      }
      if (n < POLL_MAX) timer = setTimeout(() => void tick(), POLL_MS);
    };
    timer = setTimeout(() => void tick(), POLL_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [on, where, api, realm, step, agent, round]);
}

const noop = () => undefined;

/** The link watch: one read of the terminal's output every LINK_MS for LINK_READS reads (30 s), then one every
 *  LINK_SLOW_MS for LINK_SLOW_READS more (15 min), for as long as the sign-in waits. It never stops at the first link:
 *  the command run again in the terminal prints a new one, and the page shows the newest. */
export const LINK_MS = 1_000;
export const LINK_READS = 30;
export const LINK_SLOW_MS = 5_000;
export const LINK_SLOW_READS = 180;

type Nap = (ms: number) => Promise<void>;
/** Whether the Hub's page is hidden now (a background tab); a host that cannot say is taken as shown. */
const pageHidden = (): boolean => {
  try {
    return hostEnv().visible() === false;
  } catch {
    return false;
  }
};
type Drawn = 'frame' | 'none' | 'gone';
type LinkState = { phase: 'looking' | 'none' } | { phase: 'found'; url: string };

/** Keep the verified destination available for inspection and give the whole address to both actions. */
function SignInLink({ url, primary }: { url: string; primary: boolean | undefined }) {
  const t = useStrings(strings);
  const [show, setShow] = useState(false);
  const open = { id: 'signin-page', label: t('claude.linkOpen'), href: url, icon: 'external' } as const;
  return (
    <>
      <Disclosure title={t('claude.link')} isExpanded={show} onExpandedChange={setShow}>
        {show && <CopyField value={url} plain noCopy />}
      </Disclosure>
      <Row gap={2} wrap>
        {primary ? <InlineActions actions={[]} primary={open} /> : <InlineActions actions={[open]} />}
        <CopyButton text={url} label={t('claude.linkCopy')} withLabel />
      </Row>
    </>
  );
}

/** The terminal Hub's code field takes the keyboard when the sign-in's step opens: the button that started it is gone, and in a small
 *  window the field is drawn below the edge, where nobody finds it. autoFocus scrolls to it, and never takes the keyboard from a field
 *  the person is typing in. The rows of the link come later and push the field down: one that still has the keyboard is mounted
 *  again there (`at`), so the page follows it; one the person has left is left alone. In a browser nothing changes.
 *  A field with something typed in it (`typed`) stays the one it is: a new one would put the cursor at the end of the code. The page
 *  goes to it with the next key. */
function useCodeField(looking: boolean, typed: boolean): { at: string; first?: boolean; onFocusChange?: (on: boolean) => void } {
  const has = useRef(false);
  // Decided once per mounted field and kept: a field whose autoFocus changes loses the keyboard.
  const first = useRef({ looking, n: 0, on: true });
  if (first.current.looking !== looking) first.current = typed ? { ...first.current, looking } : { looking, n: first.current.n + 1, on: has.current };
  if (hostEnv().browserPage === true) return { at: 'code' };
  return { at: `code-${first.current.n}`, first: first.current.on, onFocusChange: (on) => { has.current = on; } };
}

/** While a sign-in waits in the setup terminal: the sign-in link, read from the terminal's output (never its screen),
 *  with Copy link and Open sign-in page; then the field for the code Claude gives back, typed into the terminal once
 *  with Enter. Mounted only while that sign-in waits, so the link, the field and every note go with it. */
function SignInAssist({ term, primary, nap, held, onUnknown, onCode }: { term: { owned: TermOwned; api: TermApi }; primary: boolean; nap: Nap; held: boolean; onUnknown: (owned: TermOwned) => void; onCode: () => void }) {
  const t = useStrings(strings);
  // The computer and realm this sign-in is on: a read made once core shows another one is not this sign-in's.
  const at = useRef(shownAt());
  // One send at a time, held from the press itself (a second press in the same tick finds it).
  const out = useRef(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  const [round, setRound] = useState(0);
  const [link, setLink] = useState<LinkState>({ phase: 'looking' });
  useEffect(() => {
    let on = true;
    // The read on its way is aborted when the step goes (or Look again starts another round): none is left running.
    const stop = new AbortController();
    setLink({ phase: 'looking' });
    void (async () => {
      let shown = false;
      for (let i = 0; i < LINK_READS + LINK_SLOW_READS; i += 1) {
        await nap(i < LINK_READS ? LINK_MS : LINK_SLOW_MS);
        if (!on) return;
        // A page nobody is looking at reads nothing: the watch waits (this turn is not counted) until it shows again.
        if (pageHidden()) {
          i -= 1;
          continue;
        }
        // A read that cannot be made changes nothing: a link already shown stays, and the terminal stays the way.
        const r = await readSignInLink(term.api, term.owned, stop.signal).catch(() => ({ state: 'unread' as const }));
        if (!on || r.state === 'stale') return;
        if (r.state === 'link') {
          const url = r.url;
          shown = true;
          setLink((was) => (was.phase === 'found' && was.url === url ? was : { phase: 'found', url }));
        } else if (r.state === 'none' && shown) {
          // The command was typed again and its link is not printed yet: the old link is spent. Looking starts over.
          shown = false;
          i = -1;
          setLink({ phase: 'looking' });
        } else if (!shown && i === LINK_READS - 1) setLink({ phase: 'none' });
      }
    })();
    return () => {
      on = false;
      stop.abort();
    };
  }, [term.api, term.owned, round, nap]);

  // The code lives in the field only: it is emptied once it was typed (or may have been), and nothing else holds it.
  const [code, setCode] = useState('');
  const [shape, setShape] = useState(false);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<'sent' | 'typed' | 'failed' | 'noPrompt' | null>(null);
  // A send whose answer was lost is the section's hold (`held`, kept by ClaudeBody beside the terminal it is for):
  // this part goes when the section shows an error and comes back new, and the hold must not go with it.
  const send = async () => {
    if (out.current || sending || held) return;
    const c = signInCodeOf(code);
    if (c === null) return setShape(true);
    out.current = true;
    setSending(true);
    setNote(null);
    setShape(false);
    const r = await sendCode(term.api, term.owned, c, nap, () => !live.current || shownAt() !== at.current).finally(() => { out.current = false; });
    if (!live.current) return;
    setSending(false);
    if (r === 'stale') return;
    // Nothing was typed: the code stays in the field for the person to send once Claude asks for it.
    if (r !== 'noPrompt') setCode('');
    if (r !== 'noPrompt' && r !== 'failed') onCode();
    if (r === 'unknown') onUnknown(term.owned);
    else setNote(r);
  };
  const sendAction = { id: 'send-code', label: t('claude.codeSend'), onPress: () => void send(), busy: sending, ...(held ? { disabledReason: t('claude.codeHeld') } : {}) };
  // The terminal Hub stacks the code field and Send code: beside a masked field its button can be pushed under the
  // field after a mouse press and out of a short drawer's rows. A row of its own, right under the field, is always
  // where the eye and Tab go next. The line that says "looking" takes a row there only while it has words.
  const stacked = hostEnv().browserPage !== true;
  const field = useCodeField(link.phase === 'looking', code !== '');
  return (
    <>
      {(!stacked || link.phase === 'looking') && <StatusLine>{link.phase === 'looking' ? t('claude.linkLooking') : null}</StatusLine>}
      {link.phase === 'found' ? (
        <SignInLink url={link.url} primary={primary} />
      ) : link.phase === 'none' ? (
        <Band size="table" actions={<TextButton onPress={() => setRound((n) => n + 1)}>{t('claude.linkAgain')}</TextButton>}>{t('claude.linkNone')}</Band>
      ) : null}
      <TextField
        key={field.at}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the terminal only (useCodeField): the button pressed for this step is gone, the code comes next
        autoFocus={field.first}
        onFocusChange={field.onFocusChange}
        label={t('claude.code')}
        value={code}
        onChange={(v) => {
          setCode(v);
          setShape(false);
        }}
        mono
        // A one-time code: the terminal Hub draws it masked, keeps it out of its screen reads and of Undo.
        // Masked, and emptied when the Hub locks or its context ends (the kit's secret entry), on the web as well.
        type="password"
        autoComplete="one-time-code"
        onEnter={() => void send()}
        // Read-only while it is sent, not off: an Enter pressed in the field keeps the keyboard there.
        isReadOnly={sending}
        errorMessage={shape ? t('claude.codeShape') : undefined}
        {...(stacked ? {} : { action: sendAction })}
      />
      {stacked && <InlineActions actions={[sendAction]} />}
      {held ? null : note === 'sent' ? (
        // Sent, not accepted: Claude's own answer stands in the terminal, so the line is no success.
        <Band size="table">{t('claude.codeSent')}</Band>
      ) : note === 'typed' ? (
        <Band size="table" tone="warn" /* noDetails: the write of Enter was refused with no reason a person can use; the sentence says what to do */>{t('claude.codeTyped')}</Band>
      ) : note === 'noPrompt' ? (
        <Band size="table" tone="warn" /* noDetails: nothing was refused; the terminal is not at Claude's prompt, and the sentence says what to do */>{t('claude.codeNoPrompt')}</Band>
      ) : note === 'failed' ? (
        <OutcomeBanner kind="failed" body={t('claude.codeFailed')} /* noDetails: the terminal answers only that the write was refused; the sentence says what to do */ />
      ) : null}
    </>
  );
}

type AgyLinkState = { phase: 'looking' | 'none' } | { phase: 'found'; url: string };

/** While Antigravity's sign-in waits in the setup terminal: its Google sign-in page, read from the terminal's output (the
 *  bridge's URL line, accepted only as Google's sign-in for Antigravity: agyLink.ts), with Copy link and Open sign-in page;
 *  then the field for the code (or the whole address of the page Google lands on), typed into the terminal once with
 *  Enter, only while the sign-in shows its paste prompt; then the sign-in's own outcome line. Mounted only while that
 *  sign-in waits. The watch reads as SignInAssist's does (LINK_MS, then LINK_SLOW_MS), and never keeps the address or code
 *  anywhere but this render. */
/** `onEnded`: called once per sign-in when it prints OK or FAILED, so the section reads this computer's status again (the
 *  status poll may have ended before a sign-in that took longer). `onRetry`: types the sign-in again in the same terminal
 *  after a FAILED one (resolves true once typed); the watch then starts over. `mode` 'import': the command copies the
 *  sign-in already on the computer, so there is no page to open and no code: only its outcome is shown.
 *  One code per sign-in run (agySendOpen): once a code reached the terminal, Send stays off for the run the send's own
 *  read saw (kept beside the terminal, agySpent, so a remounted assist keeps it) until another run prints its own
 *  address or Sign in again types a new one, so a second Send never types into a sign-in that already has one (or into
 *  the shell after it). */
export function AgySignInAssist({ term, command, nap, held, onUnknown, onEnded, onRetry, mode = 'signin', primary = false }: { term: { owned: TermOwned; api: TermApi }; command: string; nap: Nap; held: boolean; onUnknown: (owned: TermOwned) => void; onEnded?: () => void; onRetry?: () => Promise<boolean>; mode?: 'signin' | 'import'; primary?: boolean }) {
  const t = useStrings(strings);
  const at = useRef(shownAt());
  const out = useRef(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  const [round, setRound] = useState(0);
  const [link, setLink] = useState<AgyLinkState>({ phase: 'looking' });
  const [outcome, setOutcome] = useState<'ok' | 'failed' | null>(null);
  const ended = useRef(onEnded);
  ended.current = onEnded;
  useEffect(() => {
    let on = true;
    const stop = new AbortController();
    setLink({ phase: 'looking' });
    setOutcome(null);
    void (async () => {
      let shown = false;
      let told = false;
      for (let i = 0; i < LINK_READS + LINK_SLOW_READS; i += 1) {
        await nap(i < LINK_READS ? LINK_MS : LINK_SLOW_MS);
        if (!on) return;
        if (pageHidden()) {
          i -= 1;
          continue;
        }
        const r = await readAgyLogin(term.api, term.owned, command, stop.signal).catch(() => ({ state: 'unread' as const }));
        if (!on || r.state === 'stale') return;
        if (r.state !== 'read') continue;
        const { url, outcome: o } = r.login;
        setOutcome(o);
        // A sign-in that ended: its status is read again once (a new sign-in's URL resets the outcome, so it is told again).
        if (o !== null && !told) {
          told = true;
          ended.current?.();
        } else if (o === null) told = false;
        if (url) {
          shown = true;
          setLink((was) => (was.phase === 'found' && was.url === url ? was : { phase: 'found', url }));
        } else if (shown) {
          // The command was typed again and its address is not printed yet: the old one is spent.
          shown = false;
          i = -1;
          setLink({ phase: 'looking' });
        } else if (i === LINK_READS - 1) setLink({ phase: 'none' });
      }
    })();
    return () => {
      on = false;
      stop.abort();
    };
  }, [term.api, term.owned, command, round, nap]);

  const [code, setCode] = useState('');
  const [shape, setShape] = useState(false);
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<Exclude<AgyCodeResult, 'stale' | 'unknown'> | null>(null);
  // The run a code last reached in this terminal (undefined: none has): Send is off for that run (agySendOpen).
  const [spent, setSpentKey] = useState<string | undefined>(() => agySpent.get(term.owned));
  const setSpent = (k: string | undefined) => {
    if (k === undefined) agySpent.delete(term.owned);
    else agySpent.set(term.owned, k);
    setSpentKey(k);
  };
  const shownUrl = link.phase === 'found' ? link.url : null;
  const sendOpen = agySendOpen(spent, shownUrl);
  const send = async () => {
    if (out.current || sending || held || !sendOpen) return;
    if (agyCodeOf(code) === null) return setShape(true);
    out.current = true;
    setSending(true);
    setNote(null);
    setShape(false);
    // sendAgyCode claims the run beside the terminal (agySpent) before it writes: an assist gone by now leaves it closed.
    const { r, run } = await sendAgyCode(term.api, term.owned, command, code, nap, () => !live.current || shownAt() !== at.current).finally(() => { out.current = false; });
    if (!live.current) return;
    setSending(false);
    if (r === 'stale') return;
    // Nothing was typed ('noPrompt'): the code stays for the person to send once the sign-in asks. Any other answer empties
    // the field (sendAgyCode never answers 'noPrompt' once the code was written).
    if (r !== 'noPrompt' && r !== 'spent') setCode('');
    if (agyCodeSpent(r) && run !== null) setSpent(run);
    if (r === 'unknown') onUnknown(term.owned);
    else setNote(r);
  };
  // Sign in again after a FAILED run: typed by the section in the same terminal; the watch, the field and the notes start over.
  const [retrying, setRetrying] = useState(false);
  const retry = async () => {
    if (!onRetry || retrying) return;
    setRetrying(true);
    const ok = await onRetry().catch(() => false);
    if (!live.current) return;
    setRetrying(false);
    if (!ok) return;
    // A new run was typed: its code may be sent, whether or not its address can be read.
    setSpent(undefined);
    setNote(null);
    setShape(false);
    setCode('');
    setRound((n) => n + 1);
  };
  // A note about a code that reached the terminal belongs to that run: a new run's address drops it.
  const shownNote = note === 'sent' || note === 'typed' || note === 'ended' || note === 'unread' ? (sendOpen ? null : note) : note;
  const sendAction = { id: 'send-code', label: t('claude.codeSend'), onPress: () => void send(), busy: sending, ...(held ? { disabledReason: t('claude.codeHeld') } : !sendOpen ? { disabledReason: t('agy.codeSpent') } : {}) };
  const stacked = hostEnv().browserPage !== true;
  const field = useCodeField(link.phase === 'looking', code !== '');
  const again = onRetry ? (
    <Button size="sm" variant="secondary" busy={retrying} onPress={() => void retry()}>
      {mode === 'import' ? t('agy.signInGoogle') : t('agy.signInAgain')}
    </Button>
  ) : undefined;
  if (mode === 'import') {
    return held ? null : outcome === 'ok' ? (
      <Band size="table" tone="ok">{t('agy.signInOk')}</Band>
    ) : outcome === 'failed' ? (
      <OutcomeBanner kind="failed" body={t('agy.importFailed')} actions={again} /* noDetails: the import prints only a reason word, never shown as text; the sentence says what to do */ />
    ) : (
      <StatusLine>{t('agy.importing')}</StatusLine>
    );
  }
  return (
    <>
      {(!stacked || link.phase === 'looking') && <StatusLine>{link.phase === 'looking' ? t('claude.linkLooking') : null}</StatusLine>}
      {link.phase === 'found' ? (
        <SignInLink url={link.url} primary={primary} />
      ) : link.phase === 'none' ? (
        <Band size="table" actions={<TextButton onPress={() => setRound((n) => n + 1)}>{t('claude.linkAgain')}</TextButton>}>{t('claude.linkNone')}</Band>
      ) : null}
      <TextField
        key={field.at}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- as Claude's code field above
        autoFocus={field.first}
        onFocusChange={field.onFocusChange}
        label={t('agy.code')}
        value={code}
        onChange={(v) => {
          setCode(v);
          setShape(false);
        }}
        mono
        // A one-time code (or the address that carries it): masked, emptied when the Hub locks or its context ends.
        type="password"
        autoComplete="one-time-code"
        onEnter={() => void send()}
        // Read-only while it is sent, not off: an Enter pressed in the field keeps the keyboard there.
        isReadOnly={sending}
        errorMessage={shape ? t('agy.codeShape') : undefined}
        {...(stacked ? {} : { action: sendAction })}
      />
      {stacked && <InlineActions actions={[sendAction]} />}
      {held ? null : outcome === 'ok' ? (
        <Band size="table" tone="ok">{t('agy.signInOk')}</Band>
      ) : outcome === 'failed' ? (
        <OutcomeBanner kind="failed" body={t('agy.signInFailed')} actions={again} /* noDetails: the sign-in prints only a reason word, never shown as text; the sentence says what to do */ />
      ) : shownNote === 'sent' ? (
        <Band size="table" tone="ok">{t('agy.codeSent')}</Band>
      ) : shownNote === 'typed' || shownNote === 'unread' ? (
        <Band size="table" tone="warn" /* noDetails: the write of Enter was refused, or the terminal could not be read before it, with no reason a person can use; the sentence says what happens next */>{t('agy.codeUnread')}</Band>
      ) : shownNote === 'ended' ? (
        <Band size="table" tone="warn" /* noDetails: nothing was refused; the sign-in stopped asking before Enter, and the sentence says what to do */>{t('agy.codeEnded')}</Band>
      ) : shownNote === 'spent' ? (
        <Band size="table" tone="warn" /* noDetails: nothing was typed; this sign-in already has a code, and the sentence says what to do */>{t('agy.codeSpent')}</Band>
      ) : shownNote === 'noPrompt' ? (
        <Band size="table" tone="warn" /* noDetails: nothing was refused; the sign-in is not asking for the code, and the sentence says what to do */>{t('agy.codeNoPrompt')}</Band>
      ) : shownNote === 'failed' ? (
        <OutcomeBanner kind="failed" body={t('claude.codeFailed')} /* noDetails: the terminal answers only that the write was refused; the sentence says what to do */ />
      ) : null}
    </>
  );
}

/** The setup terminal's height: dragged or stepped by its bottom edge between these, in CSS pixels. */
export const TERM_H = { min: 160, max: 720, initial: 288 } as const;
const pctOf = (h: number) => ((h - TERM_H.min) / (TERM_H.max - TERM_H.min)) * 100;
const clampH = (h: number) => Math.min(TERM_H.max, Math.max(TERM_H.min, Math.round(h)));

/** While Antigravity's sign-out runs in the setup terminal: reads its outcome line (LINK_MS, then LINK_SLOW_MS, as the
 *  sign-in's watch) and tells it once: 'ok', 'failed', or 'none' when the reads end with no outcome (the wait ends, Sign out
 *  comes back). Reads only; nothing is typed. */
function AgyLogoutWatch({ term, command, nap, onOutcome }: { term: { owned: TermOwned; api: TermApi }; command: string; nap: Nap; onOutcome: (o: 'ok' | 'failed' | 'none') => void }) {
  const told = useRef(onOutcome);
  told.current = onOutcome;
  useEffect(() => {
    let on = true;
    const stop = new AbortController();
    void (async () => {
      for (let i = 0; i < LINK_READS + LINK_SLOW_READS; i += 1) {
        await nap(i < LINK_READS ? LINK_MS : LINK_SLOW_MS);
        if (!on) return;
        const r = await readAgyLogout(term.api, term.owned, command, stop.signal).catch(() => ({ state: 'unread' as const }));
        if (!on || r.state === 'stale') return;
        if (r.state === 'read' && r.outcome !== null) return told.current(r.outcome);
      }
      if (on) told.current('none');
    })();
    return () => {
      on = false;
      stop.abort();
    };
  }, [term.api, term.owned, command, nap]);
  return null;
}

/** The watch as a component, so it runs above ClaudeBody's early returns' order (hooks stay unconditional). */
function SetupWatch(p: { on: boolean; where: string; api: Api; realm: string | null; step: SetupStep | null; done: () => void; agent: Delegated; round: number }) {
  useSetupWatch(p.on, p.where, p.api, p.realm, p.step, p.done, p.agent, p.round);
  return null;
}

// The copies made from the section outlive its loading, error and unavailable returns (another computer chosen). Each agent
// has its own copies (Transfer.tsx: an Antigravity copy never shows or settles under Claude Code's section).
export function ClaudeSection() {
  return <ClaudeCopies><ClaudeBody /></ClaudeCopies>;
}

/** The same rows inside the connect drawer ("Use your Claude plan"): Claude Code's state, its setup step and whether new
 *  chats use it, drawn in place. The copies to other computers stay in the section. */
export function ClaudePlanStep({ agent = 'claude' }: { agent?: Delegated } = {}) {
  return <ClaudeBody key={agent} agent={agent} copies={false} />;
}

/** Antigravity's section: the same rows for agent 'antigravity', with copies of its sign-in to other computers (no settings
 *  copy, no plan-step layout). */
export function AntigravitySection() {
  return <ClaudeCopies agent={AGY}><ClaudeBody agent={AGY} /></ClaudeCopies>;
}

/** Claude Code's state in words: one literal key per state (the search index and the explain rule read each). */
function StateWords({ state, verified, agent = 'claude', onReady }: { state: ClaudeState; verified: boolean; agent?: Delegated; /** Reads the card again after a restart. */ onReady?: () => unknown }) {
  const t = useStrings(strings);
  if (agent === AGY) return <AgyStateWords state={state} verified={verified} {...(onReady ? { onReady } : {})} />;
  switch (state) {
    case 'unknown':
      return t('cc.unknown');
    case 'unavailable':
      return t('cc.unavailable');
    case 'agent_update':
      return <RestartLine {...(onReady ? { onReady } : {})}>{t('cc.agent_update')}</RestartLine>;
    case 'check_failed':
      return t('cc.check_failed');
    case 'not_installed':
      return t('cc.not_installed');
    case 'outdated':
      return t('cc.outdated');
    case 'signed_out':
      return t('cc.signed_out');
    case 'sign_in_unknown':
      return t('cc.sign_in_unknown');
    case 'signed_in':
      return verified ? t('cc.signed_in_verified') : t('cc.signed_in');
  }
}

/** Antigravity's state in words: one literal key per state. */
function AgyStateWords({ state, verified, onReady }: { state: ClaudeState; verified: boolean; onReady?: () => unknown }) {
  const t = useStrings(strings);
  switch (state) {
    case 'unknown':
      return t('cc.unknown');
    case 'unavailable':
      return t('agy.unavailable');
    case 'agent_update':
      return <RestartLine {...(onReady ? { onReady } : {})}>{t('agy.agent_update')}</RestartLine>;
    case 'check_failed':
      return t('cc.check_failed');
    case 'not_installed':
      return t('agy.not_installed');
    case 'outdated':
      return t('agy.outdated');
    case 'signed_out':
      return t('agy.signed_out');
    case 'sign_in_unknown':
      return t('cc.sign_in_unknown');
    case 'signed_in':
      return verified ? t('agy.signed_in_verified') : t('agy.signed_in');
  }
}

/** One quota line of Antigravity's plan in words: the pool, its window, what is left and when it resets. */

function quotaLine(t: ReturnType<typeof useStrings<typeof strings>>, q: AgyQuota): string {
  const when = formatDateTime(q.resetsAt);
  return q.window === 'weekly' ? t('agy.quotaWeekly', { pool: q.pool, pct: q.remainingPct, when }) : t('agy.quotaFiveHour', { pool: q.pool, pct: q.remainingPct, when });
}

/** The state row, its label the agent's own: each label a literal key (the Jump to index reads SettingRow labels). */
function StatusRow({ agy, ...p }: { agy: boolean } & Partial<ComponentProps<typeof SettingRow>>) {
  const t = useStrings(strings);
  return agy ? <SettingRow label={t('agy.status')} {...p} /> : <SettingRow label={t('claude.status')} {...p} />;
}

/** The actions of "Use for new chats" (as the card's `selAct` asks): use it, undo, turn it on, or check again. */
interface UseActs {
  agy: boolean;
  selAct: ClaudeCard['selAct'];
  realm: boolean;
  primary: boolean;
  busyUse: boolean;
  busyUndo: boolean;
  busyOn: boolean;
  locked: boolean;
  onUse: () => void;
  onUndo: () => void;
  onTurnOn: () => void;
  onCheck: () => void;
}
function UseActions({ agy, selAct, realm, primary, busyUse, busyUndo, busyOn, locked, onUse, onUndo, onTurnOn, onCheck }: UseActs) {
  const t = useStrings(strings);
  return (
    <>
      {selAct === 'use' && realm ? (
        <Button size="sm" variant={primary ? 'primary' : 'secondary'} busy={busyUse} isDisabled={locked} onPress={onUse}>
          {agy ? t('agy.useIt') : t('claude.useIt')}
        </Button>
      ) : null}
      {selAct === 'undo' && realm ? (
        <Button size="sm" variant="secondary" busy={busyUndo} isDisabled={locked} onPress={onUndo}>
          {t('claude.undo')}
        </Button>
      ) : null}
      {selAct === 'turnOn' && realm ? (
        <Button size="sm" variant="secondary" busy={busyOn} isDisabled={locked} onPress={onTurnOn}>
          {t('claude.turnOn')}
        </Button>
      ) : null}
      {selAct === 'check' ? (
        <Button size="sm" variant="secondary" onPress={onCheck}>
          {t('claude.check')}
        </Button>
      ) : null}
    </>
  );
}

/** "Use for new chats": the row for this realm's choice (`sel`, null for the plain offer), in the agent's own words. Each
 *  label is a literal key (the Jump to index reads SettingRow labels). */
function UseRow({ sel, ...a }: { sel: ClaudeCard['sel'] } & UseActs) {
  const t = useStrings(strings);
  return a.agy ? (
    <SettingRow
      label={t('agy.use')}
      help={sel === null ? t('agy.useHint') : sel === 'claude.inUse' ? t('agy.inUse') : sel === 'claude.notReady' ? t('agy.notReady') : sel === 'claude.off' ? t('agy.off') : sel === 'claude.cantStart' ? t('agy.cantStart') : t('agy.needUpdate')}
      actions={<UseActions {...a} />}
    />
  ) : (
    <SettingRow
      label={t('claude.use')}
      help={sel === null ? t('claude.useHint') : sel === 'claude.inUse' ? t('claude.inUse') : sel === 'claude.notReady' ? t('claude.notReady') : sel === 'claude.off' ? t('claude.off') : sel === 'claude.cantStart' ? t('claude.cantStart') : t('claude.needUpdate')}
      actions={<UseActions {...a} />}
    />
  );
}

/** The computer and realm core shows now. */
const shownAt = (): string => `${shownComputer()}\n${capture().realm}`;

/** The suffix that files Antigravity's setup creates apart from Claude Code's (setupKey). */
const AGY_SETUP = '\nantigravity';

function ClaudeBody({ copies = true, plan: planIn, agent = 'claude' }: { copies?: boolean; plan?: boolean; agent?: Delegated }) {
  const t = useStrings(strings);
  const agy = agent === AGY;
  const { m, api, reload, env } = useAi();
  // The waits of the setup (the attach wait, the link watch): the page's own clock, which fixtures shorten.
  const envNow = useRef(env);
  envNow.current = env;
  const nap = useCallback<Nap>((ms) => (typeof envNow.current?.sleep === 'function' ? envNow.current.sleep(ms) : new Promise<void>((r) => setTimeout(r, ms))), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [ui, setUi] = useState<Ui | null>(null);
  // The setup step's own feedback, apart from the backend change's (ui), kept with the step it is for: a setup press never
  // touches a pending change's banner, and a fresh read that no longer asks for that step drops it.
  const [setupUi, setSetupUi] = useState<(Ui & { step: SetupStep }) | null>(null);
  const [typed, setTyped] = useState<SetupStep | null>(null);
  // The terminal a press made (or reuses), drawn while its command is not typed yet: the frame attaches first.
  const [opening, setOpening] = useState<{ step: SetupStep; owned: TermOwned } | null>(null);
  // Told once the opening terminal is drawn: 'frame' when a frame shows it, 'none' where no frame can (the terminal
  // Hub, a computer with no address for it: the command is typed at once), 'gone' when the section does not show that
  // step now (it goes, loads again, or Claude Code's state moved on: nothing is typed).
  const drawnTold = useRef<((frame: Drawn) => void) | null>(null);
  // Whether THIS render draws the setup terminal's frame: set where the frame is rendered, false on every other path.
  const frameShown = useRef(false);
  frameShown.current = false;
  // The setup step THIS render shows (its block, opening or waiting); null on every other path (an early return,
  // another step due, the step done). A press types nothing once its step is no longer the one shown.
  const stepShown = useRef<SetupStep | null>(null);
  stepShown.current = null;
  // The setup press on its way, held from the press itself: a second press in the same tick finds it.
  const pressing = useRef<number | null>(null);
  const [manual, setManual] = useState(false);
  // Antigravity only: which sign-in command the login step typed ('import' copies the sign-in already on the computer), and
  // a sign-out the person asked for (its confirm question, then the 'logout' step while the computer still reads signed in).
  const [how, setHow] = useState<'signin' | 'import'>('signin');
  // The command a setup press is typing now (its button's spinner): `how` changes only once it is typed.
  const [pressHow, setPressHow] = useState<'signin' | 'import'>('signin');
  const [outWanted, setOutWanted] = useState(false);
  const [askOut, setAskOut] = useState(false);
  // A sign-out whose run printed FAILED (the computer still reads signed in): its banner, until the next press or a change.
  const [outFailed, setOutFailed] = useState(false);
  // The setup terminal this section made, with the calls pinned to the computer it was made on (the press's own), so its
  // cleanup closes THAT terminal there whatever the section shows by then.
  const owned = useRef<{ owned: TermOwned; api: TermApi } | null>(null);
  // A sign-in code whose write got no answer, kept here beside the terminal it was typed into, not in the part
  // that draws the field: that part goes while the section shows an error, and the hold must outlive it. It holds every
  // other code back until Check again proves the sign-in or the person stops tracking it, and it goes when its terminal
  // is closed (another computer or realm, the section closed). The same object for as long as it lasts: the banner's
  // Stop tracking question is bound to it. What the last Check again found is kept beside it, for that hold only.
  const [codeHold, setCodeHold] = useState<{ owned: TermOwned; at: string } | null>(null);
  const [codesIn, setCodesIn] = useState(0);
  const [codeStill, setCodeStill] = useState<{ owned: TermOwned } | null>(null);
  const [checkingCode, setCheckingCode] = useState(false);
  const readingCode = useRef(false);
  // The section's press number when the hold was made: a Check again answered after the section moved on is dropped.
  const codeAttempt = useRef(0);
  // A create whose answer was lost is the computer's record (setupCreates), never this section's: a realm or computer switch
  // and back still shows it, and only Check again (a read of that computer's terminal list) settles it.
  useSyncExternalStore(setupCreates.subscribe, setupCreates.version, setupCreates.version);
  // `drawn`: the computer this section draws; `drawnKey`: its record's key, with the account shown (setupKey).
  const drawn = m.target ? `${m.target.project.id}\n${m.target.container.id}` : '';
  // Antigravity's setup creates are filed apart from Claude Code's (the two sections show together): a lost create of one
  // never bands or holds the other's button.
  const drawnKey = m.target ? `${setupKey(m.target.project.id, m.target.container.id)}${agy ? AGY_SETUP : ''}` : '';
  const lost = setupCreates.get(drawnKey);
  const drawnNow = useRef(drawnKey);
  drawnNow.current = drawnKey;
  const [checkingSetup, setCheckingSetup] = useState(false);
  const [stillSetup, setStillSetup] = useState<SetupCreate | null>(null);
  // The setup press now on its way. Leaving it (this section closes, or shows another computer or realm) raises the number:
  // that press then writes nothing more, closes a terminal it made, and its late answer is not taken. The press also
  // reads the computer and realm core shows itself (shownAt), so a change counts before this section has drawn it.
  const attempt = useRef(0);
  const [termH, setTermH] = useState<number>(TERM_H.initial);
  const [dragging, setDragging] = useState(false);
  const termBox = useRef<HTMLDivElement>(null);
  // A change whose answer is unknown is core's hold of this computer and realm (claudeHold.ts), never this section's state:
  // leaving Settings, a realm switch and back, or another tab still shows it with Check again and every change button off.
  // `ui` keeps only a refusal and "Nothing was sent".
  const holdAt = useMemo((): ModelAt | null => (m.computer && m.target && m.realm ? { project: m.target.project.id, computer: m.computer.id, realm: m.realm } : null), [m.computer, m.target, m.realm]);
  const held = useHeldClaude(holdAt);
  // Check again reads only from the computer this render shows (`on`), the one whose hold it draws.
  const on = shownComputer();
  useEffect(
    () => () => {
      attempt.current += 1;
      // A press waiting for its terminal to be drawn goes on (and closes the terminal it made: it has been left).
      drawnTold.current?.('gone');
      drawnTold.current = null;
      if (owned.current) void closeSetup(owned.current.api, owned.current.owned);
    },
    [api],
  );
  // Another computer or realm: the terminal made on the old one is not this one's, so the setup starts over.
  const where = `${m.computer?.id ?? ''}|${m.realm ?? ''}`;
  const was = useRef(where);
  useEffect(() => {
    if (was.current === where) return;
    was.current = where;
    attempt.current += 1;
    // The terminal this section made is closed on the computer it was made on (its pinned calls): on a realm switch its sign-in
    // step is not the new realm's to see or finish, and on another computer it is no longer this section's.
    if (owned.current) void closeSetup(owned.current.api, owned.current.owned);
    owned.current = null;
    // A press of the old computer still on its way is left (its number moved): it is told so now, and neither its
    // spinner nor its lock is this computer's.
    drawnTold.current?.('gone');
    drawnTold.current = null;
    pressing.current = null;
    setBusy((b) => (b === 'setup' ? null : b));
    // Its terminal is closed: the code's hold goes with it.
    setCodeHold(null);
    setTyped(null);
    setHow('signin');
    setOutWanted(false);
    setAskOut(false);
    setOutFailed(false);
    setOpening(null);
    setUi(null);
    setSetupUi(null);
  }, [where, api]);
  // The setup terminal's addresses, as a Board tile of it (above the early returns: a hook).
  // The terminal a press is opening comes first: an Antigravity press opens a new one while the old one is still shown
  // (Claude Code's opening terminal is the one it already has).
  const urls = useInlineProgramUrls('terminal', opening ? opening.owned.n : typed !== null && owned.current ? owned.current.owned.n : null, m.target ?? null);
  // Whether a frame can draw the terminal at all (a web page with an address for it); the opening press waits for the
  // frame this render really draws (frameShown, set at the frame itself: an early return or another step draws none).
  const canFrame = urls !== null && hostEnv().browserPage === true;
  useEffect(() => {
    if (!opening || !drawnTold.current) return;
    drawnTold.current(stepShown.current !== opening.step ? 'gone' : frameShown.current ? 'frame' : canFrame ? 'gone' : 'none');
    drawnTold.current = null;
  });
  // Its clipboard grant: only on the account's own project (above the early returns: a hook).
  const own = useOwnProject(m.target?.project.id ?? '') === true;
  // The held change is shown once this tab's own send is done (busy); the change buttons stay off while it is held.
  // One the Default model row shows is not said here again.
  const shown = (busy !== null && busy !== 'setup') || (held !== null && !!m.planDefault && heldOnRow(held)) ? null : held;

  const [checking, setChecking] = useState(false);
  // What the last Check again found while the hold stays, for that hold only.
  const [still, setStill] = useState<string | null>(null);
  const check = async (): Promise<boolean> => {
    if (!shown || !holdAt) return false;
    setChecking(true);
    const r = await checkClaude(api, holdAt.realm, shown, on).finally(() => setChecking(false));
    if (r.state !== 'saved') {
      setStill(shown.id);
      return false;
    }
    setUi(null);
    reload();
    return true;
  };
  // The banner is the hold's only reader here (Check again, Stop tracking), so it stays under the section's own words when
  // Claude Code's state cannot be read or the agent no longer lists Claude Code.
  const heldBanner = shown ? (
    <OutcomeBanner kind="pending" body={pendingUi().message} onCheck={check} checking={checking} result={still === shown.id ? t('def.stillNot') : null} attempt={shown.id} onDismiss={shown.inFlight ? undefined : () => void stopClaude(shown)} /* noDetails: a change whose answer never came has no rejection; Check again reads it back */ />
  ) : null;
  // Check again for a lost create: one read of the terminal list on the computer the create went to (its pinned calls).
  // Listed: a terminal with that number is there, its owner not proven, so nothing is typed into it and the next press opens
  // another. Not listed: the next press asks for the same number again. Unreadable: still not known, the record stays.
  const checkSetup = async () => {
    const a = lost;
    if (!a || a.phase !== 'unknown') return;
    setCheckingSetup(true);
    const r = await checkSetupCreate(a.calls, a.n).finally(() => setCheckingSetup(false));
    if (setupCreates.get(a.key) !== a) return;
    if (r === 'there') {
      setupCreates.end(a, 'failed', 'there');
      if (drawnNow.current === a.key) {
        setManual(true);
        setSetupUi({ kind: 'failed', message: t('claude.terminalThere'), step: a.step });
      }
    } else if (r === 'absent') setupCreates.set({ ...a, phase: 'retry' });
    else if (r === 'unknown') setStillSetup(a);
  };
  // The lost create's band, built once: it is drawn in every return that can show this computer (an unreadable or unavailable
  // Claude Code state too), since it is the record's only reader. Check again reads the terminal list; the warned Stop tracking
  // (the kit's question, bound to this record) ends it while the page lives, and the next press then asks for a new terminal.
  const lostBanner = lost?.phase === 'unknown' ? (
    <OutcomeBanner kind="pending" body={t('claude.terminalUnknown')} onCheck={checkSetup} checking={checkingSetup} result={stillSetup === lost ? t('def.stillNot') : null} attempt={lost} onDismiss={() => { setupCreates.drop(lost); }} /* noDetails: a create whose answer never came has no rejection */ />
  ) : null;
  // The code's hold, for the terminal this section still has. Check again: one read of Claude Code on the computer the
  // code was sent on, nothing sent, one at a time. Signed in ends the step; anything else keeps the hold. Drawn with
  // the section's other holds, also when Claude Code's state cannot be read: it is this hold's only reader.
  const codeHeld = codeHold !== null && owned.current?.owned === codeHold.owned ? codeHold : null;
  const signedIn = () => {
    setCodeHold(null);
    setTyped(null);
    setOutWanted(false);
    setOutFailed(false);
    setHow('signin');
    reload();
  };
  const checkCode = async () => {
    const h = codeHeld;
    if (!h || !m.realm || readingCode.current || shownAt() !== h.at) return;
    readingCode.current = true;
    setCheckingCode(true);
    const r = await api.acp(m.realm).finally(() => { readingCode.current = false; setCheckingCode(false); });
    if (attempt.current !== codeAttempt.current || shownAt() !== h.at) return;
    if (!isStale(r) && setupDone('login', agy ? agyOf(r, null) : claudeOf(r, null))) return signedIn();
    setCodeStill(h);
  };
  const codeBanner = codeHeld ? (
    <OutcomeBanner kind="pending" body={agy ? t('agy.codeUnknown') : t('claude.codeUnknown')} onCheck={checkCode} checking={checkingCode} result={codeStill === codeHeld ? t('def.stillNot') : null} attempt={codeHeld} onDismiss={() => setCodeHold((x) => (x === codeHeld ? null : x))} /* noDetails: a write whose answer never came has no rejection; Check again reads the sign-in */ />
  ) : null;
  const cc = agy ? (m.antigravity ?? null) : m.claude;
  // A sign-out asked for ends once the computer no longer reads signed in (done, or signed out elsewhere).
  const ccState = cc?.state;
  useEffect(() => {
    if (ccState !== 'signed_in') setOutWanted(false);
    // Antigravity only (Claude Code's steps end as before): signed in by any run (the import's too, whose own reload ends
    // the wait before the watch does) ends the sign-in step, and the next sign-in is the plain one again; signed out (a
    // definite read, never an unreadable one) ends the sign-out step, whoever ended it.
    if (!agy) return;
    if (ccState === 'signed_in') {
      setTyped((x) => (x === 'login' ? null : x));
      setHow('signin');
    } else if (ccState === 'signed_out') setTyped((x) => (x === 'logout' ? null : x));
  }, [ccState, agy]);
  // The sign-out question is about the sign-in it was asked over: a change of state, of the checked command or its user,
  // or a hold closes it (the computer closes it with the reset above).
  const outHint = agy && cc ? `${cc.loginHint ?? ''}\n${cc.setupUser ?? ''}` : '';
  // A confirmed sign-out is bound to what it was asked over: every change of the state, the checked command or setup user,
  // or a hold (arriving or ending) moves this generation, also when an earlier value comes back.
  const outGen = useRef(0);
  useLayoutEffect(() => {
    outGen.current += 1;
  }, [ccState, outHint, held]);
  useEffect(() => {
    setAskOut(false);
  }, [ccState, held, outHint]);
  // In the connect drawer (no copies): the rows are the plan step. Antigravity's section has neither.
  const plan = planIn ?? !copies;
  if (m.loads.claude === 'loading') return <Skeleton variant="rows" rows={2} />;
  if (!cc) return <EmptyState size="sm" icon="realm" title={t('def.chooseRealm')} body={t('def.chooseRealmBody')} />;
  if (m.loads.claude === 'error' && cc.state === 'unknown') {
    return (
      <>
        <ErrorState size="compact" title={agy ? t('agy.loadFailed') : t('claude.loadFailed')} onRetry={reload} />
        {heldBanner}
        {lostBanner}
        {codeBanner}
      </>
    );
  }
  if (cc.state === 'unavailable') {
    return (
      <>
        <SettingGroup>{agy ? <SettingRow label={t('agy.title')} help={t('agy.unavailable')} /> : <SettingRow label={t('claude.title')} help={t('cc.unavailable')} />}</SettingGroup>
        {heldBanner}
        {lostBanner}
        {codeBanner}
      </>
    );
  }
  const said = claudeCard(cc, { acpDefault: m.acpDefaultCap });
  // Where Claude is chosen with its model under Default model, this section has no second switch for the same thing: it keeps
  // the row only while Claude is chosen and cannot answer. The connect drawer keeps its last step.
  const chosenAbove = !agy && !plan && !!m.planDefault && (said.sel === null || said.sel === 'claude.inUse');
  const card = chosenAbove ? { ...said, sel: null, selAct: null } : said;
  const realm = m.realm;
  // Antigravity's own commands on this computer (its sign-in hint checked by agyLink.ts), or null: then nothing is typed.
  const cmds = agy ? agyCommandsOf(cc.loginHint) : null;
  // Antigravity's sign-out: the person asked for it (or it is typed or opening), and the computer still reads signed in.
  const signingOut = agy && cmds !== null && cc.state === 'signed_in' && (outWanted || typed === 'logout' || opening?.step === 'logout');
  const step: SetupStep | null = signingOut ? 'logout' : card.act === 'install' || card.act === 'update' ? 'install' : card.act === 'login' ? 'login' : null;
  const hint = step === 'install' ? cc.installHint : step === 'login' ? cc.loginHint : null;
  // What a setup press types: Claude Code's fixed command when the agent's own hint equals it; for Antigravity only its
  // own commands (agyCommandsOf): the sign-in (or its import), the sign-out, never an install.
  const agyCommand = (st: SetupStep, h: 'signin' | 'import'): string | null =>
    cmds === null ? null : st === 'logout' ? cmds.logout : st === 'login' ? (h === 'import' ? cmds.import : cmds.login) : null;
  const command = !step ? null : agy ? agyCommand(step, how) : step === 'login' ? claudeLoginOf(hint) : step !== 'logout' && hint === COMMANDS[step] ? COMMANDS[step] : null;
  const offered = step !== null && command !== null;
  // Done by hand (or another step now due): the note about that step's terminal no longer applies.
  if (setupUi && setupUi.step !== step) setSetupUi(null);
  // The typed panel belongs to the step it was typed for: an install done leaves the sign-in its own button again.
  const waiting = typed !== null && typed === step;
  // The terminal is drawn first, its command typed once the frame is attached.
  const starting = !waiting && opening !== null && opening.step === step;
  stepShown.current = waiting || starting ? step : null;
  // While an Antigravity press opens its own terminal, the one before (and its spent link) is not drawn.
  const replacing = agy && busy === 'setup' && opening === null;
  const term = (waiting || starting) && !replacing ? urls : null;
  const locked = busy !== null || held !== null;

  const run = async (id: string, change: ClaudeChange) => {
    // A change that may have gone through is never sent again; Check again (the banner) settles it first.
    if (locked) return;
    setBusy(id);
    setUi(null);
    const r = holdAt ? await sendClaude(api, holdAt, change, on) : ({ state: 'not_held' } as const);
    setBusy(null);
    // Not confirmed, a context that moved on, or already held: the hold shows it.
    if (r.state === 'stale' || r.state === 'not_confirmed' || r.state === 'held') return;
    if (r.state === 'saved') return reload();
    if (r.state === 'not_held') return setUi({ kind: 'not_sent', message: t('def.notHeld') });
    // A refusal that may still have landed is the hold's (failedUi says pending): only a definite one is shown here.
    if (r.state === 'failed') {
      const u = failedUi(r.err);
      if (u.kind !== 'pending') setUi(u);
    }
  };

  // `again`: Antigravity's Sign in again after a FAILED run: the step's command is typed once more into the terminal it
  // already has (that run has ended, so the terminal is at its shell). Resolves true once the command is typed.
  const open = async (st: SetupStep, opts: { how?: 'signin' | 'import'; again?: boolean } = {}): Promise<boolean> => {
    // Once per press: a press while another runs, or while this step's command is already in, sends nothing.
    if (busy !== null || (typed === st && opts.again !== true)) return false;
    // What this press types: Antigravity's own command for the step, never Claude Code's (no command: nothing is typed).
    const nextHow = opts.how ?? 'signin';
    const cmd = agy ? agyCommand(st, nextHow) : (command ?? (st === 'logout' ? null : COMMANDS[st]));
    if (cmd === null) return false;
    // The press is for the computer this section draws (the one its title names). While core already shows another one,
    // not drawn here yet, nothing is sent: the button pressed is not that computer's. (An api without termOn has one
    // computer only.)
    if (api.termOn && drawn !== shownComputer()) return false;
    // A create whose answer was lost on this computer is settled by Check again first; one a read did not find is asked
    // again under its own number.
    const prior = setupCreates.get(drawnKey);
    if (prior?.phase === 'unknown' || prior?.phase === 'sending') return false;
    // A press already on its way (not left since) is the one: this one sends nothing.
    if (pressing.current !== null && pressing.current === attempt.current) return false;
    setPressHow(nextHow);
    setBusy('setup');
    attempt.current += 1;
    const mine = attempt.current;
    pressing.current = mine;
    const at = shownAt();
    // `dropped`: the section stopped showing this step while its terminal opened; the press ends as one left.
    let dropped = false;
    // Once the terminal is drawn (`told`), the press is also left when the render no longer shows its step: also in
    // the terminal Hub and on a computer with no frame, and while the frame's attach is waited for.
    let told = false;
    let mineOpen: TermOwned | null = null;
    // A sign-out's confirmation, asked again synchronously right before its create and its write (typeSetup `may`).
    const gen = outGen.current;
    const boundAt = holdAt;
    const left = () => dropped || attempt.current !== mine || shownAt() !== at || (told && stepShown.current !== st);
    const pinned: TermApi = api.termOn ? api.termOn(m.target) : api;
    // The create is filed under the computer before it leaves ('sending'): every section of that computer (this one, the
    // connect drawer's) holds its button until it settles. Only this press's own record is settled below.
    let mineRec: SetupCreate | null = null;
    const sending = (n: number) => { mineRec = { key: drawnKey, n, step: st, calls: pinned, phase: 'sending' }; setupCreates.set(mineRec); };
    // The terminal is drawn before its command is typed: the section shows it, and where a frame draws it the press
    // waits until that frame is attached (reads of the terminal list, at most 10 s; then it types anyway).
    // Antigravity: every command gets a terminal of its own (made now, under this press's setup user), so nothing it prints
    // is an earlier run's and nothing is typed into a terminal something else may be running in; the one before is closed
    // once this command is typed. Claude Code keeps its one terminal.
    const before = agy ? owned.current : null;
    const reused = agy ? null : (owned.current?.owned ?? null);
    const ready = async (o: TermOwned) => {
      // A terminal that was already there may have a screen on it (another tab, or the frame of the step before, still
      // closing): the frame drawn now is one screen more than those.
      const over = reused !== null && o === reused ? await attachedCount(pinned, o.n).catch(() => 0) : 0;
      if (left()) return;
      const frame = await new Promise<Drawn>((told) => {
        // One press waits at a time: an earlier one still waiting has been left, and is told so.
        drawnTold.current?.('gone');
        drawnTold.current = told;
        mineOpen = o;
        setOpening({ step: st, owned: o });
      });
      told = true;
      if (frame === 'gone') dropped = true;
      else if (frame === 'frame' && !left()) await waitAttached(pinned, o.n, nap, left, over).catch(() => false);
    };
    const r = await typeSetup(pinned, st, cc.setupUser ?? '', reused, left, prior?.phase === 'retry' ? prior.n : null, sending, ready, cmd, agy && st === 'logout' ? () => outGen.current === gen && !heldClaudeNow(boundAt) : undefined);
    // The spinner, the lock and the opening terminal are this press's own: a press left for another computer's (its
    // number moved) leaves that one's alone.
    if (pressing.current === mine) pressing.current = null;
    if (attempt.current === mine) setBusy(null);
    const opened = mineOpen as TermOwned | null;
    setOpening((o) => (o && opened && o.owned === opened ? null : o));
    // The computer's record is settled whatever the section shows now: a create lost after the person left is still that
    // computer's to check. A press that made no create (it had its terminal, or stopped first) ends the retry it answered.
    const rec = mineRec as SetupCreate | null;
    if (rec) {
      if (r.state === 'unknown') setupCreates.lost(rec);
      else setupCreates.end(rec, r.state === 'typed' ? 'done' : 'failed');
    } else if (prior && setupCreates.get(drawnKey) === prior && r.state !== 'stale') setupCreates.end(prior, r.state === 'typed' ? 'done' : 'failed');
    if (left()) return false;
    if (r.state === 'typed') {
      owned.current = { owned: r.owned, api: owned.current?.owned === r.owned ? owned.current.api : pinned };
      if (before && before.owned !== r.owned) void closeSetup(before.api, before.owned).catch(() => undefined);
      // The run's mode (sign-in or import) is the one typed: a press that typed nothing leaves the shown run's.
      if (agy && st === 'login') setHow(nextHow);
      setTyped(st);
      setSetupUi(null);
      return true;
    } else if (r.state === 'unknown') {
      // The terminal may have been made: the computer's record shows it, with Check again (a read).
      setManual(true);
      setSetupUi(null);
    } else if (r.state !== 'stale') {
      setManual(true);
      setSetupUi({ kind: 'failed', message: t(r.state === 'unsupported' ? 'claude.noTerminal' : 'claude.terminalFailed'), step: st });
    }
    return false;
  };

  // The setup block's one row: Check again, Do it myself (while the terminal waits; before it, the state row has it), Open in a new tab (the plain
  // address, no Board option).
  const setupActions: AnyAction[] = [
    { id: 'check', label: t('claude.check'), onPress: reload },
    ...(offered && waiting ? [{ id: 'myself', label: t('claude.myself'), onPress: () => setManual((v) => !v) }] : []),
    ...(term ? [{ id: 'tab', label: t('claude.termTab'), href: term.shareUrl, icon: 'external' as const }] : []),
  ];
  // Antigravity's plan as the computer's agent reads it: its tier, and what is left of each quota window (in words, with a
  // bar of what is left per window).
  const agyTier = agy ? (m.antigravity?.info?.tier ?? '') : '';
  const agyQuota = agy ? (m.antigravity?.info?.quota ?? []) : [];
  // Copying the sign-in already on this computer: offered only when the agent says there is one to copy.
  const importable = agy && cmds !== null && m.antigravity?.info?.importable === true;
  // The setup step's body (the sign-in assist, the terminal, the command to copy, its actions), under Antigravity's own
  // heading while its sign-in waits, else Claude Code's.
  const setupBody = (
    <>
          {/* A sign-in that waits: its link and the code field, above the terminal (the terminal stays the other way). */}
          {/* Antigravity's terminal never gets Claude Code's assist: with no command of its own, none. */}
          {/* While Sign in again opens its own terminal, the failed run's link and field are gone (its terminal is closed next). */}
          {waiting && step === 'login' && owned.current && !(agy && (opening !== null || busy === 'setup')) && (agy ? (command ? (
            <AgySignInAssist key={`${owned.current.owned.n}:${owned.current.owned.inc}`} term={owned.current} command={command} mode={how} nap={nap} held={codeHeld !== null} primary={plan} onEnded={reload} onRetry={() => open('login', { how: 'signin', again: true })} onUnknown={(o) => { codeAttempt.current = attempt.current; setCodeHold({ owned: o, at: shownAt() }); }} />
          ) : null) : (
            <SignInAssist term={owned.current} primary={plan} nap={nap} held={codeHeld !== null} onCode={() => setCodesIn((n) => n + 1)} onUnknown={(o) => { codeAttempt.current = attempt.current; setCodeHold({ owned: o, at: shownAt() }); }} />
          ))}
          {/* Antigravity's sign-out: its own outcome line ends the wait (OK: read the state again; FAILED: Sign out again). */}
          {waiting && step === 'logout' && owned.current && agy && command && (
            <AgyLogoutWatch
              term={owned.current}
              command={command}
              nap={nap}
              onOutcome={(o) => {
                if (o === 'ok') return reload();
                setTyped(null);
                setOutWanted(false);
                if (o === 'failed') setOutFailed(true);
              }}
            />
          )}
          {/* The inline terminal only where the Hub is a web page: a terminal draws no frame (an empty box and a splitter that
              resized nothing); there its words say the command runs on the computer, and Open in a new tab shows it. */}
          {(waiting || starting) && term && hostEnv().browserPage === true && (
            <div className={s.setupTermWrap} data-claude-typed ref={(el) => { if (el) frameShown.current = true; }}>
              <div
                ref={termBox}
                className={dragging ? `${s.setupTerm} ${s.setupTermDrag}` : s.setupTerm}
                style={{ ['--setup-term-h' as string]: `${termH}px` } as CSSProperties}
              >
                {/* Keyed on the grant: a frame's allow list counts only when it loads. */}
                <Frame key={own ? 'own' : 'other'} src={term.url} title={agy ? t('agy.termTitle', { name: m.computer?.name ?? '' }) : t('claude.termTitle', { name: m.computer?.name ?? '' })} clipboardRead={own} inTabOrder onState={noop} register={noop} />
              </div>
              <Splitter
                orientation="horizontal"
                value={pctOf(termH)}
                label={t('claude.termResize')}
                onStep={(d) => setTermH((h) => clampH(h + (d / 100) * (TERM_H.max - TERM_H.min)))}
                onEqualise={() => setTermH(TERM_H.initial)}
                onDragStart={() => setDragging(true)}
                onDrag={(_x, y) => {
                  const top = termBox.current?.getBoundingClientRect().top;
                  if (top !== undefined) setTermH(clampH(y - top));
                }}
                onDragEnd={() => setDragging(false)}
              />
            </div>
          )}
          {manual && offered && command && <CopyField label={t('claude.command')} value={command} />}
          <InlineActions label={t('claude.setupActions')} actions={setupActions} />
    </>
  );
  // The "Use for new chats" row's actions (UseRow).
  const useActs: Omit<UseActs, 'selAct'> = {
    agy,
    realm: !!realm,
    primary: !!plan && step === null,
    busyUse: busy === 'use',
    busyUndo: busy === 'undo',
    busyOn: busy === 'on',
    locked,
    onUse: () => void run('use', { kind: 'backend', v: agent }),
    onUndo: () => void run('undo', { kind: 'backend', v: '' }),
    onTurnOn: () => void run('on', agy ? { kind: 'enabled', v: true, agent: AGY } : { kind: 'enabled', v: true }),
    onCheck: reload,
  };
  const rows = (
    // No box of its own: the card's (or the drawer's) body keeps its gap between this computer's rows, the setup step, the
    // notes and the copies to other computers.
    <>
      <SetupWatch on={waiting} where={where} api={api} realm={realm} step={step} done={signedIn} agent={agent} round={codesIn} />
      {/* This computer: Claude Code's state and whether chats use it. The typed setup and its commands follow the group.
          In the connect drawer the group is a section of its own, headed with the computer's name; its first row is the
          state in words, with the one action the state asks for as the step's primary. */}
      <SettingGroup {...(plan ? { title: m.computer?.name ? t(agy ? 'agy.on' : 'claude.on', { computer: m.computer.name }) : t(agy ? 'agy.status' : 'claude.status') } : {})}>
        <StatusRow
          agy={agy}
          {...(plan
            ? { label: <StateWords state={cc.state} verified={card.state === 'cc.signed_in_verified'} agent={agent} onReady={reload} /> }
            : { help: <StateWords state={cc.state} verified={card.state === 'cc.signed_in_verified'} agent={agent} onReady={reload} /> })}
          actions={
            card.act === 'check' ? (
              <Button size="sm" variant="secondary" onPress={reload}>
                {t('claude.check')}
              </Button>
            ) : offered && step && step !== 'logout' && !waiting ? (
              <>
                <Button size="sm" variant={plan ? 'primary' : 'secondary'} busy={busy === 'setup' && pressHow === 'signin'} isDisabled={lost?.phase === 'unknown' || lost?.phase === 'sending'} onPress={() => void open(step)}>
                  {t(card.act === 'login' ? 'claude.signIn' : card.act === 'update' ? 'claude.update' : 'claude.install')}
                </Button>
                {importable && step === 'login' && (
                  <Button size="sm" variant="secondary" busy={busy === 'setup' && pressHow === 'import'} isDisabled={lost?.phase === 'unknown' || lost?.phase === 'sending'} onPress={() => void open('login', { how: 'import' })}>
                    {t('agy.import')}
                  </Button>
                )}
                <TextButton onPress={() => setManual((v) => !v)}>{t('claude.myself')}</TextButton>
              </>
            ) : agy && cmds !== null && cc.state === 'signed_in' && !!cc.setupUser && !waiting ? (
              <Button size="sm" variant="secondary" busy={busy === 'setup'} isDisabled={locked || lost?.phase === 'unknown' || lost?.phase === 'sending'} onPress={() => {
                setOutFailed(false);
                setAskOut(true);
              }}>
                {t('agy.signOut')}
              </Button>
            ) : undefined
          }
        >
          {step && !offered && card.act && card.act !== 'check' ? (agy ? (card.act === 'login' ? t('agy.noHintLogin') : t('agy.noHint')) : t('claude.noHint')) : undefined}
        </StatusRow>
        {agy && agyTier ? <SettingRow label={t('agy.plan')} help={t('agy.tier', { tier: agyTier })} /> : null}
        {agy && agyQuota.length > 0 ? (
          <SettingRow
            label={t('agy.quota')}
            // A bar of what is left per window, in the order of the words (each named by its own line: pool, window, what is
            // left), then the words. Always the neutral tone: the kit's own reads a high value as a warning (a use), and its
            // words would call what is left "high".
            help={
              <>
                {Array.from(agyQuota).map((q, i) => <Meter key={i} value={q.remainingPct} size="sm" label={quotaLine(t, q)} tone="neutral" />)}{' '}
                {t('agy.quotaLeft', { lines: agyQuota.map((q) => quotaLine(t, q)).join('; ') })}
              </>
            }
          />
        ) : null}
        {card.sel && (
          <UseRow sel={card.sel} {...useActs} selAct={card.selAct} />
        )}
        {!card.sel && card.selAct === 'use' && realm && (
          <UseRow sel={null} {...useActs} selAct="use" />
        )}
      </SettingGroup>
      {(waiting || starting || (manual && step && offered)) && step && (
        // The setup step, its own block: one sentence, the terminal while its command runs, the command to copy when asked,
        // then one row of actions.
        agy && (waiting || starting) && step === 'logout' ? (
          <SubSection title={t('agy.outTitle')} description={starting ? t('agy.openingOut') : t('agy.typedLogout')}>
            {setupBody}
          </SubSection>
        ) : agy && (waiting || starting) && step === 'login' ? (
          <SubSection title={how === 'import' ? t('agy.importTitle') : t('agy.typedTitle')} description={starting ? t('agy.opening') : how === 'import' ? t('agy.typedImport') : t('agy.typedLogin')}>
            {setupBody}
          </SubSection>
        ) : (
          <SubSection
            title={waiting || starting ? t('claude.typedTitle') : t('claude.myselfTitle')}
            description={starting ? t('claude.opening') : waiting ? (step === 'login' ? t('claude.typedLogin') : t('claude.typedInstall')) : t('claude.runIt')}
          >
            {setupBody}
          </SubSection>
        )
      )}
      {lostBanner}
      {codeBanner}
      {/* The retry note is the setup step's, as setupUi is: once that step no longer applies (done by hand, or another step
          due), the note goes, and the record stays only to ask for the same number if the step comes back. */}
      {lost?.phase === 'retry' && step !== null && lost.step === step && <OutcomeBanner kind="failed" body={t('claude.terminalAbsent')} /* noDetails: a read found no terminal; the sentence says what to do */ />}
      {setupUi && setupUi.step === step && (
        <OutcomeBanner
          kind={setupUi.kind}
          body={setupUi.message}
          /* noDetails: the terminal opener answers only a category (no terminal, or it did not open); the sentence says what to do */
        />
      )}
      {agy && outFailed && cc.state === 'signed_in' && !signingOut && (
        <OutcomeBanner kind="failed" body={t('agy.signOutFailed')} /* noDetails: the sign-out prints only a reason word, never shown as text; the sentence says what to do */ />
      )}
      {heldBanner ?? (ui && <OutcomeBanner kind={ui.kind} body={ui.message} />)}
      {agy && (
        <ConfirmDialog
          overlayId="ai-agy-signout"
          isOpen={askOut}
          onOpenChange={setAskOut}
          title={t('agy.signOutTitle')}
          body={t('agy.signOutBody', { computer: m.computer?.name ?? '' })}
          confirmLabel={t('agy.signOut')}
          onConfirm={() => {
            setAskOut(false);
            // Asked over a sign-in that still reads signed in, with nothing held: else nothing is typed.
            if (cc.state !== 'signed_in' || locked || cmds === null || !cc.setupUser) return;
            setOutWanted(true);
            // From here on a sign-in that was done in this Hub before stands for nothing any more.
            if (m.target && m.realm) corePlan.planJob({ target: m.target, realm: m.realm }, 'antigravity').reset();
            void open('logout');
          }}
        />
      )}
      {copies && <ClaudeTransfer agent={agent} />}
    </>
  );
  // In a terminal the rows and the setup step each bring an empty line of their own. One plain box keeps the drawer's gap
  // from adding a third, which pushes Send code out of a short window.
  return hostEnv().browserPage === true ? rows : <div>{rows}</div>;
}
