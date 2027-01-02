// Connect over SSH: the picker's form. A terminal session on one of your running computers that runs
// ssh to a host; the tile is that terminal, named user@host.
//
// Contract, in plain words:
//   - Fields: the computer ssh runs from (running computers only), host, user and port (22). The computer is the one
//     the person picks; else the one the picker's step 2 chose (by id, `fromId`); else the prefill's (by handle, found once the list has it; a handle naming no running
//     computer selects none, and Connect asks for one); else the first. A picked computer that stops is not
//     replaced by another: the form says the chosen computer is gone, and Connect asks again.
//   - Sign in with a password or a private key typed here, or a key on that computer (SshSignIn). What is typed goes out once, in the
//     body of the create, only to a terminal that knows it (sshAs), and is wiped when the connection stands; Connect waits a moment for ssh to be let in, and a refusal is said here
//     with the field still filled. sshEnds closes such a terminal once its ssh has ended.
//   - The server's key is asked for first (sshHostKey): known goes on, a new or another one is shown and the next press says yes to it.
//     Where that cannot be done one quiet line under the host says so.
//   - Connect checks the fields as core would (sshConnect sshProblems) and names the wrong one; then connectSsh. A
//     started session becomes the pick (onPick: a terminal tile on that number with its ssh {host, user, port},
//     named user@host, cut to the name limit). ssh that ended at once is said so (Connect comes back). A refusal or a send that never left shows why and gives Connect back. An unknown outcome locks
//     Connect; Check again reads the session back (checkSsh): started → the pick; ended at once or someone else's
//     → said so, Connect comes back (the next try takes a new number); nothing listed → still unknown (the first
//     create may land), but Connect comes back to try the same number again. Nothing is ever resent on its own.
//     Leaving the form while it is unknown moves it to the kit's sticky notice (usePendingToast). Its Check again
//     finding the session started after the form went for good adds no tile (the place for it went with the form):
//     a notice says it started and that no tile was added, naming the computer and the terminal number.
//   - On a Board kept loaded (useKeepPage), hiding is leaving for the notice, but the form stays: a Connect or a Check
//     again that settles while hidden lands when it shows again, and only for the attempt the
//     form still holds (the same number to the same destination). The no-computer branch draws the outcome too.
//   - An unsettled attempt is kept per computer and destination (memory only, this load), outside the form: a
//     Connect to that destination, from this form or a later one, tries its number again (sshConnect retrySsh),
//     never a new number, so an earlier create landing late cannot leave two connections. A form keeps its own
//     unknown number too: after another form settled the shared attempt, its Connect still tries that number. A
//     result that settles it (started, ended at once, someone else's) drops that number: the next Connect takes a new one.
//   - A create still unanswered is shared per destination: a form opened meanwhile joins its answer and sends nothing,
//     and reads that answer with the create's own number.
//   - A second try that does not go through (refused, or never sent) settles nothing about the first: the outcome
//     stays unknown with Check again, says why the second try did not go through, and Connect comes back.
//   - With no running computer the form says so (Back stays): reading while the first read is out; the read failed,
//     with Try again, when the last read failed (what it holds may be old); none is running only from a read that answered,
//     and then a chosen computer (picked, or the link's) is named gone rather than left unsaid.
import { ComputerPick, PickField } from '../../../kit/pick';
import { Band, Button, Code, ErrorState, FreePlanAvailability, Notice, Outcome, FormSection, NumberTextField, Row, TextField, isOwnEnter, showToast, useComputerChoice, useHiddenNow, usePendingToast, useStrings, useWipeOn, type OutcomeLike } from '@kit';
import { computerState } from '@core';
import { createContext, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { findByHandle, type BoardComputer } from '../computers';
import { NAME_MAX, type Tile } from '../model/boards';
import { sshLabel, sshOf, sshProblems, type Ssh } from '../sshRules';
import { checkSsh, connectSsh, retrySsh, runningSsh, type SshHow, type SshResult } from './sshConnect';
import { useSshAs } from './sshAs';
import { signedIn, watchSecret } from './sshEnds';
import { checkHostKey, trustHostKey, type HostKey } from './sshHostKey';
import { secretOf, type SignWay } from './sshSecret';
import { SshSignIn } from './SshSignIn';
import signStrings from './sshSign.strings.en.json';
import { useReportDirty, type OnDirty } from './formDirty';
import { useFormFocus } from './formFocus';
import { useT } from './text';
import windowStrings from '../quick/strings.en.json';
import s from './board.module.css';

/** A Connect over SSH link's values (links.ts parseConnectSsh): the computer by its handle. */
export interface SshPrefill { readonly computer?: string; readonly host?: string; readonly user?: string; readonly port?: string }

export interface SshFormProps {
  computers: readonly BoardComputer[] | null;
  /** The last read of the list failed: with none running in what it holds, that is not known (Try again). */
  failed: boolean;
  /** The rows are the whole list. False: none running in them is not known (a later page may hold one). Default true. */
  complete?: boolean;
  onRetry: () => void;
  prefill?: SshPrefill;
  /** The computer the picker's own step 2 chose (its id, not a handle): selected as it is, whole list or not, as a
   *  link's handle needs the whole list to be unique and an id does not. */
  fromId?: string;
  /** Session numbers the Boards and recents already hold on a computer (its terminal tiles). */
  taken: (computerId: string) => readonly number[];
  onPick: (t: Tile) => void;
  onBack: () => void;
  /** When the form may take the focus as it mounts (the Picker's opening()). Absent: always. */
  mayFocus?: () => boolean;
  /** Told while the fields hold more than they opened with (PickerProps.onDirty). */
  onDirty?: OnDirty;
  /** In a window of its own (quick/Host.tsx), where no tile comes of it: the server first and the computer after it. */
  own?: SshOwn;
  /** That window's own field, under the others; it locks with them (SshLocked). */
  children?: ReactNode;
}
/** The form's fields are locked: told in the same render, or the field below would be the one still open and take the focus. */
export const SshLocked = createContext(false);
const SshLockedProvider = SshLocked.Provider;
/** `sent`: the request is out and its answer unknown, so there is nothing typed to lose. */
export interface SshFoot {
  readonly ready: boolean;
  readonly busy: boolean;
  readonly locked: boolean;
  readonly sent: boolean;
  /** The form shows a key the server was not known by: the next press says yes to it. */
  readonly trust: boolean;
}
export interface SshOwn {
  /** How the kept one signs in; a new one begins with the password. */
  readonly sign?: SignWay;
  /** How it signs in now: what the window keeps of it. */
  readonly way: { current: SignWay };
  /** The window's own foot holds the buttons: what they do now, and how they stand (`ready`: there is a form to send). */
  readonly send: { current: (() => void) | null };
  readonly onFoot: (foot: SshFoot) => void;
  /** The window's own field (the form's children) is wrong and says so itself: nothing is sent. */
  readonly blocked: boolean;
  /** Connects by itself, once, as soon as the computer is there; meanwhile a line stands in the place of the fields. */
  readonly start: boolean;
  /** A connection to it that still runs is the answer, no second one is made. */
  readonly reuse: boolean;
  /** An unknown connection turned out to run after the window was closed. */
  readonly onLate: (computer: BoardComputer, n: number, ssh: Ssh) => void;
  /** Stores what was filled in and connects to nothing; any listed computer will do then. */
  readonly save?: (ssh: Ssh, computerId: string) => void;
}

const nameOf = (label: string) => (label.length <= NAME_MAX ? label : label.slice(0, NAME_MAX - 1) + '…');

/** This form's unknown attempt: the computer, the session number its create took, and the destination. */
type Attempt = { computer: BoardComputer; n: number; ssh: Ssh };
/** What a read back found (checkSsh, answered). */
type Read = NonNullable<Awaited<ReturnType<typeof checkSsh>>>;

// Unsettled attempts by computer and destination: the number the first create took.
const attempts = new Map<string, number>();
// Creates still unanswered, by the same key: a later Connect joins the answer instead of sending another.
const inflight = new Map<string, { readonly run: Promise<SshResult>; readonly n: number | undefined }>();
const attemptKey = (c: BoardComputer, ssh: Ssh) => c.id + '\n' + ssh.host + '\n' + ssh.user + '\n' + ssh.port;
// Whether the last connection to it went as the computer's own user: noted on its tile (Ssh.own), for the next one from there.
const wentOwn = new Set<string>();
/** Tests: forget every kept attempt. */
export function resetSshAttempts(): void { attempts.clear(); inflight.clear(); wentOwn.clear(); }

/** The computers as the kit's picker shows them. */
function useChoices(computers: readonly BoardComputer[]) {
  const choice = useComputerChoice();
  return { rows: computers.map((c) => choice(c)) };
}

export function SshForm({ computers, failed, complete = true, onRetry, prefill, fromId, taken, onPick, onBack, mayFocus, onDirty, own: mine, children }: SshFormProps) {
  const t = useT();
  const tw = useStrings(windowStrings);
  const ts = useStrings(signStrings);
  // The first control takes the focus when the form opens (as `mayFocus` allows), and again when the control holding it
  // goes away (formFocus.ts).
  const focus = useFormFocus(mayFocus);
  const running = (computers ?? []).filter((c) => mine?.save !== undefined || computerState(c.status) === 'running');
  const { rows } = useChoices(running);
  const [computerId, setComputerId] = useState<string | undefined>(undefined);
  // The one the last Connect went from. While it runs it stays the choice: another can be the first of the list by the time the
  // same try is sent once more. One that has stopped took its connection with it; one a partial list leaves out may still run.
  const [sentFrom, setSentFrom] = useState<string | undefined>(undefined);
  const mayRun = sentFrom !== undefined && (running.some((c) => c.id === sentFrom) || (!complete && !computers?.some((c) => c.id === sentFrom)));
  const [host, setHost] = useState(prefill?.host ?? '');
  const [user, setUser] = useState(prefill?.user ?? '');
  const [port, setPort] = useState(prefill?.port ?? '22');
  // What it opened with: the link may be let go of while the form shows.
  const [first] = useState({ host, user, port });
  const moved = mine?.save !== undefined && computerId !== undefined && computerId !== fromId;
  // What was typed to sign in: here and nowhere else, gone when the form goes, when it has started and when the account changes.
  const [way, setWay] = useState<SignWay>(mine?.sign ?? 'password');
  const [password, setPassword] = useState('');
  const [secretKey, setSecretKey] = useState('');
  const [firstWay] = useState(way);
  useReportDirty(host !== first.host || user !== first.user || port !== first.port || moved || password !== '' || secretKey !== '' || (mine?.save !== undefined && way !== firstWay), onDirty);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<OutcomeLike | undefined>(undefined);
  // Nothing was listed after an unknown create: still unknown, but Connect may try that number again.
  const [retry, setRetry] = useState(false);
  const pending = useRef<Attempt | null>(null);
  const live = useRef(true);
  // A Connect or a read back that settles while the effects are stopped (a Board kept loaded, hidden) lands when it
  // shows again; one whose form unloaded is dropped with it, as before.
  const late = useRef<Array<() => void>>([]);
  const hiddenNow = useHiddenNow();
  // usePendingToast's settled (set below, where the hook runs after check is defined).
  const settledToast = useRef<() => void>(() => {});
  useEffect(() => {
    live.current = true;
    for (const land of late.current.splice(0)) land();
    return () => { live.current = false; };
  }, []);
  // What was typed to sign in goes as the page is left, a kept Board hiding included, and at the passcode lock. The field in view
  // wipes itself; a password behind "Private key", or a key behind another way, has no field to do it. One already sent is not
  // called back.
  useWipeOn(() => { setPassword(''); setSecretKey(''); });
  const fromLink = prefill?.computer !== undefined;
  // A link's handle is looked up in the whole list, then must be running: a handle two listed computers share (one
  // recreated under the same name) names neither, so the form never runs ssh from a computer the link did not mean.
  // Only a whole list can say a handle is unique: from a partial one (`complete` false) the link selects none, as the
  // other computer with that handle may be further down; the person picks one.
  // The picker's own choice is an id: it needs no lookup, so it holds on a partial list too.
  const chosenId = computerId ?? fromId ?? (fromLink ? (complete ? findByHandle(computers ?? [], prefill?.computer ?? '')?.id : undefined) : mayRun ? sentFrom : running[0]?.id);
  const computer = running.find((c) => c.id === chosenId) ?? null;
  // The computer picked in the form, or the one it was opened for (a link's, or the one chosen at the picker's step), is
  // not among the running ones: say it is gone, and select none rather than another (Connect asks for a choice).
  const gone = computer === null && (computerId !== undefined || fromId !== undefined || fromLink || mayRun);
  // The window's connections run as the computer's own user where its terminal can; the Board's go as before.
  // Change lists every computer: one that does not run is not asked.
  const as = useSshAs(computer && computerState(computer.status) === 'running' ? computer : null);
  const able = as.known ? as.own : null;
  const problems = sshProblems({ host, user, port });
  const unknown = outcome?.kind === 'pending';
  const locked = unknown && !retry;
  // The server's key was read and nobody has said yes to it so far: it stands over the button until the next press.
  const [asked, setAsked] = useState<{ ak: string; key: HostKey; print: string; changed: boolean } | null>(null);
  /** The key each server of this form is held to, by attemptKey: known on that computer, or said yes to here. */
  const pins = useRef(new Map<string, HostKey>());
  const typed = sshOf({ host, user, port });
  const trust = asked && typed && computer && asked.ak === attemptKey(computer, typed) ? asked : null;
  /** The server (attemptKey) whose key could not be told: what was typed to sign in stayed here, and the form says so. */
  const [untold, setUntold] = useState<string | null>(null);
  const unsure = untold !== null && way !== 'computer' && !busy && typed && computer && untold === attemptKey(computer, typed) ? sshLabel(typed.user, typed.host, typed.port) : null;

  // A started session becomes the pick, which may close the form at once: its unknown outcome is settled first, so no
  // sticky notice opens as it goes (usePendingToast's settled, read before any effect could run).
  const done = (c: BoardComputer, n: number, ssh: Ssh) => {
    settledToast.current();
    setPassword('');
    setSecretKey('');
    const own = !mine && wentOwn.has(attemptKey(c, ssh));
    onPick({ project: c.project_id, computer: c.id, program: 'terminal', session: n, ssh: own ? { ...ssh, own } : ssh, name: nameOf(sshLabel(ssh.user, ssh.host, ssh.port)) });
  };
  // Held from the press on: a second press before the next render joins nothing and picks nothing.
  const going = useRef(false);
  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setTried(!alone);
    const ssh = typed;
    if (!ssh || !computer || busy || going.current || locked || mine?.blocked) return;
    if (mine?.save) { mine.save(ssh, computer.id); return; }
    going.current = true;
    setSentFrom(computer.id);
    setBusy(true);
    setUntold(null);
    const ak = attemptKey(computer, ssh);
    let op = inflight.get(ak);
    if (!op) {
      const ready = await prepare(computer, ssh, ak);
      // Nothing goes out: the form says what is missing or asks. What the person had seen of an earlier try stays.
      if (ready === null || (!live.current && !hiddenNow())) { going.current = false; setBusy(false); return; }
      setRetry(false);
      setOutcome(undefined);
      setAsked(null);
      // Another form may have asked for the same one meanwhile.
      op = inflight.get(ak);
      if (!op) {
        const mineNow = pending.current && attemptKey(pending.current.computer, pending.current.ssh) === ak ? pending.current.n : undefined;
        const again = attempts.get(ak) ?? mineNow;
        // A second try as root takes nothing back: the first one may be the one that runs.
        if (ready.own) wentOwn.add(ak); else if (again === undefined) wentOwn.delete(ak);
        // The bookkeeping runs once per create, kept even when the form has gone: a second try that did not go
        // through settles nothing about the first.
        const run = (again === undefined ? connectSsh(computer, taken(computer.id), ssh, ready) : retrySsh(computer, again, ssh, ready)).then(async (x): Promise<SshResult> => {
          if ('pending' in x) attempts.set(ak, x.pending);
          else if (!('error' in x)) attempts.delete(ak);
          if (!ready.secret) return x;
          // The terminal holds what was typed for as long as it is there: from here on somebody looks after it.
          const n = 'session' in x ? x.session : 'pending' in x ? x.pending : 'ended' in x ? x.ended : null;
          if ('session' in x && !(await signedIn(computer, x.session, ssh))) return { refused: x.session };
          if (n !== null) watchSecret(computer, n, ssh);
          return x;
        });
        const entry = { run, n: again };
        const drop = () => { if (inflight.get(ak) === entry) inflight.delete(ak); };
        run.then(drop, drop);
        inflight.set(ak, entry);
        op = entry;
      }
    } else { setRetry(false); setOutcome(undefined); }
    const again = op.n;
    const r: SshResult = await op.run.finally(() => { going.current = false; });
    if (live.current) settle(r, computer, ssh, again);
    else if (hiddenNow()) late.current.push(() => settle(r, computer, ssh, again));
  };
  // What goes along with the connection; null: nothing may be sent yet. It waits for what the computer's terminal can do: what is
  // typed here never goes to one that does not know it, nor before the server's key is known or was said yes to.
  const prepare = async (c: BoardComputer, ssh: Ssh, ak: string): Promise<SshHow | null> => {
    const can = await as.ask();
    const using: SignWay = can ? way : 'computer';
    const own = can && (mine !== undefined || using !== 'computer');
    if (!own) return { reuse: mine?.reuse ?? false };
    // One that runs already needs no password and no question.
    if (mine?.reuse && (await runningSsh(c, ssh))) return { reuse: true, own };
    const secret = secretOf(using, password, secretKey);
    if (using !== 'computer' && !secret) return null;
    let key = pins.current.get(ak) ?? null;
    if (key === null && trust) {
      key = trust.key;
      await trustHostKey(c, ssh, key);
    } else if (key === null) {
      const seen = await checkHostKey(c, ssh);
      if (seen.s === 'new' || seen.s === 'changed') {
        setAsked({ ak, key: seen.key, print: seen.print, changed: seen.s === 'changed' });
        return null;
      }
      key = seen.s === 'known' ? seen.key : null;
    }
    // No key to hold the connection to (no answer, a jump, a kind the terminal cannot hold to): ssh alone would take any server not
    // seen before, and hand it what was typed.
    if (secret && key === null) {
      setUntold(ak);
      return null;
    }
    if (key !== null) pins.current.set(ak, key);
    return { reuse: mine?.reuse ?? false, own, ...(secret ? { secret } : {}), ...(key !== null ? { hostKey: key } : {}) };
  };
  const [alone, setAlone] = useState(mine?.start === true);
  const ready = running.length > 0 && !alone;
  const trusting = trust !== null;
  useLayoutEffect(() => { if (mine) mine.way.current = able === false && !mine.save ? 'computer' : way; });
  useLayoutEffect(() => { if (mine) mine.send.current = () => { void submit(); }; });
  useLayoutEffect(() => {
    mine?.onFoot({ ready, busy, locked, sent: unknown, trust: trusting });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, busy, locked, unknown, trusting]);
  // The question about the server's key and what came of it stand at the form's end, the button below them always in sight: neither is
  // answered or missed unread.
  const told = useRef<HTMLDivElement>(null);
  const print = busy ? undefined : trust?.print;
  useEffect(() => { if (print !== undefined || unsure !== null || outcome) told.current?.scrollIntoView?.({ block: 'nearest' }); }, [print, unsure, outcome]);
  const begun = useRef(false);
  const begins = mine?.start === true && computers !== null;
  useEffect(() => {
    // Once, with the computer it was asked for: one that starts to run later waits for a press.
    if (!begins || begun.current) return;
    begun.current = true;
    if (computer) void submit().finally(() => { setAlone(false); });
    else setAlone(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [begins]);
  const settle = (r: SshResult, computer: BoardComputer, ssh: Ssh, again: number | undefined) => {
    // Settled (started, ended at once, someone else's): this form no longer holds that number.
    if ('session' in r || 'ended' in r || 'taken' in r || 'refused' in r) pending.current = null;
    setBusy(false);
    const name = sshLabel(ssh.user, ssh.host, ssh.port);
    if ('session' in r) { done(computer, r.session, ssh); return; }
    if ('refused' in r) { setOutcome({ kind: 'failed', message: ts(way === 'key' ? 'refused.key' : 'refused', { name }) }); return; }
    if ('pending' in r) {
      pending.current = { computer, n: r.pending, ssh };
      setOutcome({ kind: 'pending', message: t('ssh.unknown', { name }) });
      return;
    }
    if ('error' in r && again !== undefined) {
      pending.current = { computer, n: again, ssh };
      setRetry(true);
      setOutcome({ kind: 'pending', message: t('ssh.retryNot', { name, why: t('ssh.err.' + r.error, { code: r.code ?? '' }) }) });
      return;
    }
    if ('ended' in r || 'taken' in r) { setOutcome({ kind: 'failed', message: t('ended' in r ? 'ssh.ended' : 'ssh.taken', { name }) }); return; }
    const kind = r.error === 'not_sent' || r.error === 'stale' || r.error === 'read' ? 'not_sent' : 'failed';
    setOutcome({ kind, message: t('ssh.err.' + r.error, { code: r.code ?? '' }) });
  };
  // Check again: a read back, never a resend.
  const check = async () => {
    const p = pending.current;
    if (!p) return false;
    const r = await checkSsh(p.computer, p.n, p.ssh);
    if (r === null) return false;
    // Whether this attempt is still unsettled (kept under its number): a retry from another form that started it, or an
    // earlier read that settled it, has removed it, and then that path said what happened. The key may since hold
    // another form's later attempt (a new number after this one was settled): this read settles only its own.
    const held = attempts.get(attemptKey(p.computer, p.ssh)) === p.n;
    // Nothing listed: still unknown (the attempt stays kept). Anything else settles the attempt.
    if (r !== 'absent' && held) attempts.delete(attemptKey(p.computer, p.ssh));
    // Read back while a kept Board is hidden (the sticky notice's Check again, or a read that was out): what it shows
    // lands on return. After the form went away for good: settled, nothing to show here.
    if (live.current) checked(p, r);
    else if (hiddenNow()) late.current.push(() => checked(p, r));
    else if (r === 'started' && held && mine) mine.onLate(p.computer, p.n, p.ssh);
    else if (r === 'started' && held) showToast({ title: t('ssh.startedNotAdded', { name: sshLabel(p.ssh.user, p.ssh.host, p.ssh.port), computer: p.computer.name, n: p.n }), tone: 'info' });
    return r !== 'absent';
  };
  const checked = (p: Attempt, r: Read) => {
    // A read of an attempt this form no longer holds (settled meanwhile, or another destination) shows nothing. A
    // retry of the same number is the same attempt.
    const now = pending.current;
    if (!now || now.n !== p.n || attemptKey(now.computer, now.ssh) !== attemptKey(p.computer, p.ssh)) return;
    const name = sshLabel(p.ssh.user, p.ssh.host, p.ssh.port);
    // Nothing listed: Connect may try the same number again.
    if (r === 'absent') { setRetry(true); setOutcome({ kind: 'pending', message: t('ssh.didNot', { name }) }); return; }
    pending.current = null;
    if (r === 'started') { done(p.computer, p.n, p.ssh); return; }
    setOutcome({ kind: 'failed', message: t(r === 'ended' ? 'ssh.ended' : 'ssh.taken', { name }) });
  };

  // Leaving the form while the outcome is unknown moves it to the kit's sticky notice, with the same Check again.
  const settledPending = usePendingToast(outcome ?? null, check);
  settledToast.current = settledPending;
  // Both branches draw the outcome: an unknown one is never left without its line (a kept Board shown again after the
  // running computers went, or a computer stopping while the form is open).
  const outcomeLine = outcome && <Outcome outcome={outcome} variant="block" {...(unknown ? { onCheck: check } : {})} />;

  if (mine && alone && (running.length > 0 || !failed)) return <Notice>{tw('looking', { to: sshLabel(first.user, first.host, Number(first.port)) })}</Notice>;
  if (!running.length) {
    return (
      <div className={s.pickerForm}>
        {failed ? (
          <ErrorState title={t('picker.failed')} onRetry={onRetry} size="sm" />
        ) : (
          <Notice>{computers === null ? t('ssh.reading') : !complete ? t('ssh.partial') : gone ? t('ssh.goneNone') : t(computers.length ? 'ssh.noComputer' : 'ssh.noneYet')}</Notice>
        )}
        {!failed && complete && !gone && computers?.length === 0 && <FreePlanAvailability compact />}
        {outcomeLine}
        {!mine && <div className={s.pickerFormActions}>
          <Button variant="ghost" onPress={onBack}>{t('picker.backStep')}</Button>
        </div>}
      </div>
    );
  }
  const err = (field: 'host' | 'user' | 'port') => (tried && problems[field] ? t('ssh.' + field + '.' + problems[field]) : undefined);
  const lock = busy || unknown;
  // Said once it is known that this connection goes out without the check.
  const unchecked = !mine?.save && able !== null && !(able && (mine !== undefined || way !== 'computer'));
  // The window's foot stands outside the form: with no submit button in it, Enter in one of its fields would send nothing. (The
  // computer picker's own list is drawn elsewhere on the page, and its keys are its own.)
  const enter = (e: KeyboardEvent<HTMLFormElement>) => {
    if (!isOwnEnter(e) || e.defaultPrevented || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!(e.target instanceof HTMLInputElement) || !e.currentTarget.contains(e.target)) return;
    e.preventDefault();
    void submit();
  };
  // The kit's computer picker: running computers only, as before.
  const from = (
    <PickField label={mine ? tw('through') : t('ssh.from')} description={gone ? t('ssh.fromGone') : tw('through.help')} errorMessage={tried && !computer && !lock ? t('ssh.fromPick') : undefined}>
      {(f) => <ComputerPick {...f} computers={rows} value={computer?.id} onChange={setComputerId} placeholder={t('ssh.fromPick')} isDisabled={lock} />}
    </PickField>
  );
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Enter in its own fields, as a form does by itself
    <form className={s.pickerForm} onSubmit={(e) => { void submit(e); }} onKeyDown={mine && !busy && !locked ? enter : undefined} noValidate ref={focus.ref} onFocus={focus.onFocus} onBlur={focus.onBlur}>
      {!mine && from}
      <FormSection title={mine ? tw('server') : t('ssh.destination')}>
        <TextField label={t('ssh.host')} placeholder={t('ssh.hostPlaceholder')} {...(unchecked ? { description: ts('unchecked') } : {})} value={host} onChange={setHost} mono errorMessage={err('host')} isDisabled={lock} />
        <Row gap={3} align="start" wrap>
          <TextField label={t('ssh.user')} value={user} onChange={setUser} mono errorMessage={err('user')} isDisabled={lock} />
          <NumberTextField label={t('ssh.port')} minValue={1} maxValue={65535} value={port} onChange={setPort} errorMessage={err('port')} isDisabled={lock} />
        </Row>
        <SshSignIn way={way} onWay={(w) => { setWay(w); setTried(false); }} password={password} onPassword={setPassword} secretKey={secretKey} onKey={setSecretKey} tried={tried} able={mine?.save ? true : able} only={mine?.save !== undefined} asRoot={!mine}
          // The password or key opens again with Connect: the same try is sent once more, and what was typed may have gone with a visit
          // to another page. The way stays: the first try may be the one that runs.
          isDisabled={busy || locked} wayDisabled={lock} />
      </FormSection>
      {mine && from}
      <SshLockedProvider value={lock}>{children}</SshLockedProvider>
      {trust && !busy && (
        <div ref={told}>
          <Band size="table" tone={trust.changed ? 'warn' : 'neutral'} /* noDetails: a question, no rejection */>
            {ts(trust.changed ? 'trust.changed' : 'trust.new')} <Code>{trust.print}</Code>
          </Band>
        </div>
      )}
      {unsure !== null && (
        <div ref={told}>
          <Band size="table" tone="warn" /* noDetails: nothing was sent, so there is no rejection to show */>{ts('trust.none', { name: unsure })}</Band>
        </div>
      )}
      {outcomeLine && <div ref={(trust && !busy) || unsure !== null ? undefined : told}>{outcomeLine}</div>}
      {!mine && <div className={s.pickerFormActions}>
        <Button variant="ghost" onPress={onBack} isDisabled={busy}>{t('picker.backStep')}</Button>
        <Button variant="primary" type="submit" icon="terminal" busy={busy} isDisabled={locked}>{trusting ? ts('trust') : t('ssh.connect')}</Button>
      </div>}
    </form>
  );
}
