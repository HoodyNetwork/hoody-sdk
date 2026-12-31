// The one press on a plan's model ("Claude Opus 5.6"), from choosing it to a plan that answers: switch it on for the realm where
// it is not, install its program when it is missing, start the sign-in, find the link, take the code, and wait until it can
// start. The person does two things in it: open the sign-in page, and paste the code.
//
// Contract:
//   - One job per account, computer, realm and plan (planJob), kept outside every render: a form that closes and opens again,
//     and two places that show the same plan, find the same job. start() while it runs does nothing, so there is never a
//     second install or sign-in beside the first. This page life's memory only: a reload forgets it, and the next press
//     reads the computer afresh before it does anything.
//   - Nothing runs before start(), and start() is only ever a person's press. It reads first (GET /acp/agents): a plan that is
//     signed in already is switched on and done, with no terminal.
//   - The terminal is the Hub's own (typeSetup's receipt). Its command is typed only once a view has said how it draws the
//     terminal (drawn: 'frame' waits until that frame is attached and sized; 'none' where nothing can draw one). With
//     nobody showing the job, nothing is typed, the terminal it made is closed, and the job goes on by itself when a
//     view comes back (the press was made, nothing was typed). Once typed it goes on without a view.
//   - The link is the address claudeLink.ts / agyLink.ts accept, read from the terminal's bytes. The code is typed once, only at
//     the sign-in's own prompt, and is kept, logged and stored nowhere: send() hands it on and forgets it.
//   - A write whose answer was lost is `code: 'maybe'`: no other code goes out until check() proves the sign-in or the
//     person stops tracking it. A create whose answer was lost is 'maybeOpen': only check() (a read) settles it.
//   - The plan's switch is pressed ONLY when the read does not say `enabled: true`, never on every choice (a stored "on"
//     also lets Hoody pick the plan by itself, more than the person asked for): once, right after the first read. A press
//     that failed is repeated once, when the plan is signed in; one that was answered is never sent again. Only after
//     that does the job say so ('switch').
//   - Every change it sends is read back by the job itself, and its view says what came of it: a lost answer is never also
//     told as a change that may have gone through (`recovers`).
//   - A Claude Code too old for a Bot (read.ts `old`) is updated first, by the same press, when the plan is wanted for a Bot
//     (start's `use`); the sign-in stays. For an ordinary chat it is left as it is, and 'done' says so (`old`). Whether the update
//     took is only ever the computer's own word (GET /acp/agents): an older copy can stand in front of the new one ('inWay').
//   - The job ends when the account does (sign-out, another account); a realm switch leaves it, its calls name their realm.
import { capture, onBump, type Target } from '../ctx';
import { hostEnv } from '../host-env';
import { isStale } from '../providers/api';
import { call } from '../providers/call';
import type { Settled } from '../providers/types';
import { agyCodeOf, agyCommandsOf } from './agyLink';
import { CODE_PROMPT, printedLines, signInLinkIn, sinceCommand } from './claudeLink';
import { AGY, claudeLoginOf, COMMANDS, installOf, planOf, UPDATE, type ClaudeCode, type PlanMember } from './read';
import { checkSetupCreate, closeSetup, looksLikeKey, planRoutes, readAgyLogin, sendAgyCode, sendCode, setupDone, signInCodeOf, termApi, typeSetup, waitAttached, type SetupStep, type TermApi, type TermOwned } from './terminal';

/** What stands in the way, one word per sentence a page says. */
export type PlanWhy =
  /** The computer did not answer. */
  | 'offline'
  /** Its agent is too old for this plan. */
  | 'agentOld'
  /** It answered, but could not tell. */
  | 'unread'
  /** The agent names no command the Hub may type. */
  | 'byHand'
  | 'noTerminal'
  | 'maybeOpen'
  | 'installFailed'
  /** The computer asks for its own password. */
  | 'installPassword'
  | 'installSlow'
  /** Too old for a Bot, and the computer runs a program of its own choice: the Hub has no command that updates that one. */
  | 'ownCopy'
  /** The update is through, and the computer still runs an older one (`version`): another copy stands in front of it. */
  | 'inWay'
  | 'noLink'
  /** The sign-in waited too long, or the code did. */
  | 'expired'
  /** The code was not accepted. */
  | 'refused'
  /** Made anew, and nothing says whether it worked: its program said nothing this page knows, and the computer reads signed in
   *  from the old sign-in too (GET /acp/agents gives no time of it). Only a look at its terminal, or a message, tells. */
  | 'unsure'
  /** Signed in, but it could not be switched on. */
  | 'switch'
  /** Signed in and on, but it does not start. */
  | 'cantStart';

/** What the plan is wanted for. 'chat': any version will do. 'bot': one too old for a Bot is updated first. 'stuck': a turn of a Bot
 *  was refused as too old, so one whose version cannot be read is updated too. */
export type PlanUse = 'chat' | 'bot' | 'stuck';

export interface PlanView {
  readonly at: 'idle' | 'working' | 'link' | 'done' | 'problem';
  readonly doing: 'check' | 'install' | 'update' | 'link' | 'finish' | null;
  /** The sign-in page's address, whole. */
  readonly url: string | null;
  /** 'checking': the code is in, its answer is awaited. 'maybe': it may be in (see the contract). */
  readonly code: 'open' | 'sending' | 'checking' | 'maybe';
  /** What became of the last code: refused with a new prompt ('again'), not sent, not asked for yet, or typed without Enter. */
  readonly note: 'again' | 'failed' | 'notAsked' | 'typed' | null;
  readonly why: PlanWhy | null;
  /** The terminal this job uses now (its details). */
  readonly term: number | null;
  /** When it was done, or could not be told ('unsure') (epoch ms). */
  readonly doneAt: number | null;
  /** With 'done': when the newest read that says so too began (epoch ms); absent while none has (heard()). */
  readonly seenAt?: number;
  /** With 'done': it was made ready for a chat, and is too old for a Bot. */
  readonly old?: true;
  /** With 'inWay': the version the computer still runs. */
  readonly version?: string;
  /** With 'inWay' and 'ownCopy': where the program in use is, when the agent says it. */
  readonly path?: string;
}

export interface PlanJob {
  readonly member: PlanMember;
  view(): PlanView;
  subscribe(fn: () => void): () => void;
  /** The person's press. Does nothing while the job runs. `anew`: sign in again though the computer still reads signed in (the
   *  sign-in ended at Claude, and only a turn that failed on it says so). `use`: what it is for; left out, as the press before. Pressed
   *  for a Bot while it runs for a chat, it runs for the Bot from then on. */
  start(anew?: boolean, use?: PlanUse): void;
  /** Types the pasted code. 'shape': it is not a code's shape, 'key': it is an API key; nothing was sent. 'kept': the field keeps it
   *  (nothing was typed). */
  send(text: string): Promise<'shape' | 'key' | 'kept' | 'taken'>;
  /** Check again: one read, nothing sent. */
  check(): Promise<boolean>;
  /** Stop tracking a code that may be in. */
  drop(): void;
  /** A view shows this job. The returned function says it is gone. */
  watch(): () => void;
  /** How a view draws terminal `n`: a frame of it is on the page, or none can be. */
  drawn(n: number, how: 'frame' | 'none'): void;
  /** A read of a page that began at `from` says that the plan can answer. */
  heard(from: number): void;
  /** Forget that it was done, or could not be told: a newer read or a later message says how it is. */
  reset(): void;
}

/** What a job needs from the world. */
export interface PlanDeps {
  read(): Promise<Settled<unknown>>;
  switchOn(): Promise<Settled<unknown>>;
  term: TermApi;
  sleep(ms: number): Promise<void>;
  /** The Hub's page is hidden (another tab in front): nothing is read meanwhile. */
  hidden(): boolean;
  now(): number;
}

/** The link watch: a read of the terminal every LINK_MS for LINK_READS reads, then one every LINK_SLOW_MS for
 *  LINK_SLOW_READS more (15 min), for as long as the sign-in waits. */
export const LINK_MS = 1_000;
export const LINK_READS = 30;
export const LINK_SLOW_MS = 5_000;
export const LINK_SLOW_READS = 180;
/** Reads (one a second) after the code without a sign-in before the page says so. */
export const CODE_READS = 30;
/** The install watch: every INSTALL_MS, at most INSTALL_READS times (10 min). */
export const INSTALL_MS = 2_000;
export const INSTALL_READS = 300;
/** Looks at the computer that find the new version before an update counts as over whose end the terminal does not show, and looks
 *  after its end that still find the old one before that is said. */
export const UPDATE_LOOKS = 4;
/** How long a mounted view may be away before the job counts as shown by nobody. */
export const AWAY_MS = 400;
/** The most switch presses of one run: the one, and its one repeat after a failure. */
export const SWITCH_TRIES = 2;
/** A read that says "needs a sign-in" ends a finished sign-in only when it began this long after the newest read that knew of it: the
 *  computer's answers may come late, or in another order. */
export const OUT_AFTER_MS = 10_000;
/** The same where no read ever knew of the sign-in: this long after it was done. */
export const OUT_UNSEEN_MS = 10 * 60_000;

/** Whether a sign-in that was done (or could not be told) is over, by a read that began at `from` and says that the plan needs one. A
 *  read that began before it was done says nothing of it, and one just after may still lag. One that was made ready for a chat and is
 *  too old for a Bot was never done for a Bot: `old`, the read is a Bot's and says that it is too old. */
export function planOver(v: Pick<PlanView, 'at' | 'why' | 'doneAt' | 'seenAt' | 'old'>, from: number, old = false): boolean {
  if (v.why === 'unsure') return from > (v.doneAt ?? 0);
  if (v.at !== 'done') return false;
  if (v.old && old) return true;
  return v.seenAt === undefined ? from > (v.doneAt ?? 0) + OUT_UNSEEN_MS : from > v.seenAt + OUT_AFTER_MS;
}

const START: PlanView = { at: 'idle', doing: null, url: null, code: 'open', note: null, why: null, term: null, doneAt: null };

/** What an install's or an update's output says went wrong, or null while nothing did. Only npm's, curl's, sudo's and the shell's own words;
 *  npm's warnings (about install scripts, say) are none. */
export function installTrouble(output: string, command: string = COMMANDS.install): 'installFailed' | 'installPassword' | null {
  const lines = printedLines(sinceCommand(output, command));
  const last = lines[lines.length - 1] ?? '';
  if (/^\[sudo\] password for .*:?$/i.test(last) || /^password:?$/i.test(last)) return 'installPassword';
  return lines.some((l) => /^npm (ERR!|error\b)/.test(l) || /^curl: \(\d+\)/.test(l) || /^sudo: (?!.*unable to resolve host)/.test(l) || /\bnpm: (command )?not found/.test(l)) ? 'installFailed' : null;
}

/** Claude's words for a code it did not take. Its sentence also names "expired" as one of the reasons, so it is read before that word. */
const NOT_TAKEN = /\bcode (wasn['’]t|was not|isn['’]t|is not) (accepted|valid)\b|\binvalid code\b/i;
const FAILED = /^(Couldn['’]t log in|Login failed)\b/i;
const RAN_OUT = /expired|timed out/i;

/** What Claude's sign-in printed since its command: how often it asked for the code, whether it asks now, and what it said after
 *  the last time it asked: that the code was not taken, that something ran out, or that the sign-in worked. All three false: it
 *  said nothing this page knows (its words can change with any version). */
export function codeTurn(since: string): { asked: number; asking: boolean; refused: boolean; expired: boolean; worked: boolean } {
  const lines = printedLines(since);
  let at = -1;
  let asked = 0;
  lines.forEach((l, i) => {
    if (!l.startsWith(CODE_PROMPT)) return;
    asked += 1;
    at = i;
  });
  const after = at < 0 ? [] : lines.slice(at + 1);
  const refused = after.some((l) => NOT_TAKEN.test(l) || (FAILED.test(l) && !RAN_OUT.test(l)));
  return { asked, asking: at >= 0 && at === lines.length - 1, refused, expired: !refused && after.some((l) => RAN_OUT.test(l)), worked: after.some((l) => /^Login successful\b/i.test(l)) };
}

/** Whether the terminal is back at its own prompt after `command`: its last line is what stood before the command when it was typed.
 *  A prompt that changes from line to line is not recognised: false. */
export function promptBack(output: string, command: string): boolean {
  const lines = printedLines(output);
  let at = -1;
  lines.forEach((l, i) => { if (l.endsWith(command)) at = i; });
  const prompt = at < 0 ? '' : (lines[at] as string).slice(0, -command.length).trim();
  return prompt !== '' && at < lines.length - 1 && lines[lines.length - 1] === prompt;
}

/** One plan's job over its deps (see the contract). */
export function createPlanJob(member: PlanMember, deps: PlanDeps, onDone: () => void = () => undefined): PlanJob & { end(): void } {
  const agy = member === AGY;
  const subs = new Set<() => void>();
  let v: PlanView = START;
  let ended = false;
  // The run now on its way: another start, or the job's end, raises it, and the older run writes nothing more.
  let runs = 0;
  // This sign-in replaces one the computer still believes in: until its own code is in, "signed in" is the old one's.
  let anew = false;
  // Pressed, and stopped before anything was typed because nobody showed it: a view that comes back goes on.
  let paused = false;
  let owned: TermOwned | null = null;
  // A create whose answer was lost: its number, and whether a read found no such terminal (asked again under it).
  let lost: number | null = null;
  let pending: number | null = null;
  let viewers = 0;
  let away = false;
  let wanted: { n: number; tell: (how: 'frame' | 'none' | 'gone') => void } | null = null;
  // How often the sign-in had asked when the code went in, and the reads since.
  let sent: { asked: number; reads: number } | null = null;
  // send() moves `sent` while the watch waits, so the watch asks these each time.
  const codeIn = (): boolean => sent !== null;
  const askedBefore = (): number => sent?.asked ?? 0;
  const countRead = (): number => (sent ? (sent.reads += 1) : 0);
  let sending = false;
  // The sign-in's command as it was typed (Google's is the computer's own; the code is read against it).
  let typedLogin = '';
  // What it is wanted for (start); whether this run updated the program (once at most), and whether the terminal showed its end.
  let use: PlanUse = 'chat';
  let renewed = false;
  let updated = false;
  // This run's switch presses, and whether one was answered (it is then never sent again).
  let presses = 0;
  let pressed = false;
  const pressSwitch = async (): Promise<void> => {
    presses += 1;
    pressed = (await deps.switchOn()).ok;
  };

  const set = (p: Partial<PlanView>, from: PlanView = v): void => {
    v = { ...from, ...p };
    for (const f of [...subs]) f();
  };
  /** The same from the start: nothing of the view before stays. */
  const setNew = (p: Partial<PlanView>): void => set(p, START);
  const problem = (why: PlanWhy, of: ClaudeCode | null = null): void => set({
    at: 'problem', why, doing: null, doneAt: why === 'unsure' ? deps.now() : null,
    ...(of?.version ? { version: of.version } : {}), ...(of?.path ? { path: of.path } : {}),
  });

  const read = async (): Promise<{ cc: ClaudeCode } | 'offline' | null> => {
    const r = await deps.read();
    if (isStale(r)) return null;
    if (!r.ok && (r.err.status === 0 || r.err.status >= 500)) return 'offline';
    return { cc: planOf(r, member) };
  };
  /** The state now, null when it could not be read. */
  const state = async (): Promise<ClaudeCode | null> => {
    const r = await read();
    return r === null || r === 'offline' ? null : r.cc;
  };

  /** What is said when the sign-in's program said nothing this page knows: what the computer says now, as on opening the page, and
   *  never "signed in" for a sign-in made anew, because the old one reads the same. */
  const untold = (now: ClaudeCode | null, code: boolean): PlanWhy => {
    if (now?.state !== 'signed_out') return anew ? 'unsure' : 'unread';
    return code ? 'refused' : 'expired';
  };

  /** Whether this run's sign-in says in its terminal that it worked. */
  const saidWorked = async (): Promise<boolean> => {
    const o = owned;
    if (!o) return false;
    if (agy) {
      const r = await readAgyLogin(deps.term, o, typedLogin).catch(() => ({ state: 'unread' as const }));
      return r.state === 'read' && r.login.outcome === 'ok';
    }
    const r = await deps.term.termRaw(o);
    return r.ok && codeTurn(sinceCommand(r.body, typedLogin)).worked;
  };

  const close = (o: TermOwned | null): void => {
    if (o) void closeSetup(deps.term, o).catch(() => undefined);
  };

  /** Shows terminal `n` and waits until a view says how it is drawn. */
  const draw = (n: number): Promise<'frame' | 'none' | 'gone'> =>
    new Promise((resolve) => {
      wanted?.tell('gone');
      wanted = { n, tell: (how) => { wanted = null; resolve(how); } };
      set({ term: n });
      if (away) wanted?.tell('gone');
    });

  /** Types one step's command into the job's terminal. True once it is in; else the view says why. */
  const type = async (step: SetupStep, cc: ClaudeCode, command: string, reuse: boolean, left: () => boolean): Promise<boolean> => {
    let gone = false;
    const before = reuse ? null : owned;
    const ready = async (o: TermOwned) => {
      const how = await draw(o.n);
      if (how === 'frame') await waitAttached(deps.term, o.n, deps.sleep, () => away || left()).catch(() => false);
      if (how === 'gone' || away) gone = true;
    };
    const r = await typeSetup(deps.term, step, cc.setupUser ?? '', reuse ? owned : null, () => gone || left(), pending, undefined, ready, command);
    if (left()) {
      if (r.state === 'typed') close(r.owned);
      return false;
    }
    if (r.state === 'typed') {
      owned = r.owned;
      pending = null;
      if (before && before !== r.owned) close(before);
      return true;
    }
    if (r.state === 'unknown') {
      lost = r.n;
      problem('maybeOpen');
    } else if (r.state === 'stale') {
      // Nobody shows it, or the page moved on: nothing was typed, and the terminal is closed.
      paused = true;
      setNew({});
    } else problem('noTerminal');
    return false;
  };

  /** Whether the program has to be updated for what the plan is wanted for. */
  const tooOld = (cc: ClaudeCode): boolean => !agy && (cc.state === 'outdated' || (use !== 'chat' && cc.old) || (use === 'stuck' && !updated && cc.version === null));

  /** Installs the program, or updates the one that is there, and waits for it. Its state once it is there, or null (the view says
   *  why). */
  const install = async (cc: ClaudeCode, left: () => boolean): Promise<ClaudeCode | null> => {
    const update = cc.state !== 'not_installed';
    // The agent names the install, or (a newer one) the same with @latest; none where npm would renew another copy than the one in use.
    // Google's program is only ever installed where it is missing: it renews itself.
    const first = installOf(member, cc.installHint);
    if (first === null || (agy && update)) {
      problem(update ? 'ownCopy' : 'byHand', update ? cc : null);
      return null;
    }
    const doing = update ? 'update' as const : 'install' as const;
    const command = update ? UPDATE : first;
    set({ at: 'working', doing, url: null, code: 'open', note: null, why: null });
    if (!(await type('install', cc, command, false, left))) return null;
    // Looks that found the new version while the terminal still works, and looks after its end that found the old one.
    let fresh = 0;
    let stale = 0;
    for (let i = 0; i < INSTALL_READS; i += 1) {
      await deps.sleep(INSTALL_MS);
      if (left()) return null;
      const raw = await deps.term.termRaw(owned as TermOwned);
      if (left()) return null;
      const bad = raw.ok ? installTrouble(raw.body, command) : null;
      const over = (update || agy) && raw.ok && promptBack(raw.body, command);
      if (bad !== null || over || i % 2 === 1) {
        const now = await state();
        if (left()) return null;
        if (now && setupDone('install', now)) {
          if (!update) return now;
          if (over) updated = true;
          if (!tooOld(now)) {
            // Its terminal is closed after this: not in the middle of the program's own last steps.
            fresh += 1;
            if (over || bad !== null || fresh >= UPDATE_LOOKS) {
              renewed = true;
              return now;
            }
          }
        }
        if (over && bad === null && now?.old && (stale += 1) >= UPDATE_LOOKS) {
          problem('inWay', now);
          return null;
        }
        // Google's installer has ended, and the computer still has no program: its own words are not known here, so its end is what counts.
        if (agy && over && bad === null && now?.state === 'not_installed' && (stale += 1) >= UPDATE_LOOKS) {
          problem('installFailed');
          return null;
        }
      }
      if (bad === 'installFailed') {
        problem('installFailed');
        return null;
      }
      // The computer's own password is typed in its terminal by the person; the watch goes on.
      if (bad === 'installPassword') problem('installPassword');
      else if (v.why === 'installPassword') set({ at: 'working', doing, why: null });
    }
    problem('installSlow');
    return null;
  };

  /** Signed in: switched on, and able to start. */
  const finish = async (from: ClaudeCode, left: () => boolean): Promise<void> => {
    // Proven: what is still missing (the switch) is tried again without another sign-in.
    anew = false;
    let cc = from;
    // Wanted for a Bot since the job began, or signed in with a program that is too old for one: updated now, the sign-in stays.
    if (!renewed && tooOld(cc)) {
      const now = await install(cc, left);
      if (now === null || left()) return;
      cc = now;
    }
    set({ at: 'working', doing: 'finish', url: null, code: 'open', note: null, why: null });
    // The press may have held since `from` was read, also one whose answer was lost: read before anything is sent again.
    if (!cc.enabled && presses > 0) cc = (await state()) ?? cc;
    if (left()) return;
    while (!cc.enabled && !pressed && presses < SWITCH_TRIES) {
      if (presses > 0) await deps.sleep(1_000);
      if (left()) return;
      await pressSwitch();
      if (left()) return;
      cc = (await state()) ?? cc;
      if (left()) return;
    }
    if (!cc.enabled && !pressed) return problem('switch');
    for (let i = 0; i < 6 && !(cc.enabled && cc.startable); i += 1) {
      await deps.sleep(1_500);
      if (left()) return;
      cc = (await state()) ?? cc;
      if (left()) return;
    }
    if (!cc.enabled) return problem('switch');
    if (!cc.startable) return problem('cantStart');
    close(owned);
    owned = null;
    // Pressed for a Bot at the very end of a chat's run: once more, for the Bot.
    if (!renewed && tooOld(cc)) return void (await finish(cc, left));
    setNew({ at: 'done', doneAt: deps.now(), ...(cc.old && !renewed ? { old: true as const } : {}) });
    onDone();
  };

  const signIn = async (cc: ClaudeCode, reuse: boolean, left: () => boolean): Promise<void> => {
    const command = agy ? (agyCommandsOf(cc.loginHint)?.login ?? null) : claudeLoginOf(cc.loginHint);
    if (command === null) return problem('byHand');
    typedLogin = command;
    sent = null;
    set({ at: 'working', doing: 'link', url: null, code: 'open', note: null, why: null });
    if (!(await type('login', cc, command, reuse, left))) return;
    const o = owned as TermOwned;
    let shown = false;
    // Reads in a row that found the sign-in past its question (it asked for the code, and asks no more).
    let over = 0;
    // The sign-in's own word that it worked. One made anew is "signed in" on nothing else: the computer still reads signed in from
    // the old one, also after a wrong code. Without that word it is 'unsure' (untold).
    let worked = false;
    for (let i = 0; i < LINK_READS + LINK_SLOW_READS; i += 1) {
      await deps.sleep(i < LINK_READS || codeIn() ? LINK_MS : LINK_SLOW_MS);
      if (left()) return;
      if (deps.hidden()) {
        i -= 1;
        continue;
      }
      // Signed in: by the code, or in another tab meanwhile.
      let seen: ClaudeCode | null = null;
      if (codeIn() || over > 0 || i >= LINK_READS || i % 5 === 4) {
        seen = await state();
        if (left()) return;
        if (seen?.state === 'signed_in' && (!anew || worked)) return void (await finish(seen, left));
      }
      let url: string | null;
      // 'untold': the program ended, and said nothing this page knows.
      let ending: 'refused' | 'expired' | 'untold' | null = null;
      if (agy) {
        const r = await readAgyLogin(deps.term, o, command).catch(() => ({ state: 'unread' as const }));
        if (left()) return;
        if (r.state !== 'read') continue;
        url = r.login.url;
        if (r.login.outcome === 'failed') ending = 'refused';
        worked = r.login.outcome === 'ok';
        if (worked) over += 1;
      } else {
        const r = await deps.term.termRaw(o);
        if (left()) return;
        if (!r.ok) continue;
        const since = sinceCommand(r.body, command);
        url = signInLinkIn(since);
        const turn = codeTurn(since);
        if (codeIn() && turn.asking && turn.asked > askedBefore()) {
          // Asked again: the code was not taken, and another may be sent.
          sent = null;
          set({ code: 'open', note: 'again' });
        }
        worked = turn.worked;
        over = turn.asked > 0 && !turn.asking ? over + 1 : 0;
        // Claude said that it worked: the computer's own read of it may only be late, so this is no refusal.
        // Ended: it said so, or the terminal is at its own prompt again. Any other line is only its work going on ("Finishing
        // sign-in…"): with a code in, the wait for CODE_READS below says when that takes too long; without one (typed into the
        // window by hand) it counts as ended after as many reads.
        const told = turn.refused || turn.expired;
        const reads = told || promptBack(r.body, command) ? 3 : codeIn() ? Infinity : CODE_READS;
        // It said that it worked and the computer never says so: without a code from here nothing else ends the wait.
        if (worked ? !codeIn() && over >= CODE_READS : over >= reads) ending = turn.refused ? 'refused' : turn.expired ? 'expired' : 'untold';
      }
      // Long after the code and still not signed in: it may be old, wrong, or another tab's. Said, with the way to a new link;
      // a sign-in that is only slow is not closed: the watch goes on, and signed in ends it all the same.
      if (codeIn() && countRead() === CODE_READS && ending === null) problem(worked ? 'unread' : untold(seen, true));
      if (ending !== null) {
        const now = await state();
        if (left()) return;
        if (now?.state === 'signed_in' && !anew) return void (await finish(now, left));
        return problem(ending === 'untold' ? untold(now, codeIn() || v.code === 'maybe') : ending);
      }
      if (url !== null && !(codeIn() && v.at === 'problem')) {
        shown = true;
        if (v.at !== 'link' || v.url !== url) set({ at: 'link', doing: null, why: null, url });
      } else if (!shown && i === LINK_READS - 1) problem('noLink');
    }
    // Said already that nobody can tell: that stays, with its terminal to look into.
    if (v.why === 'unsure' || v.why === 'unread') return;
    close(owned);
    owned = null;
    problem('expired');
  };

  const run = async (): Promise<void> => {
    const mine = ++runs;
    const left = () => ended || runs !== mine;
    paused = false;
    lost = null;
    sent = null;
    presses = 0;
    pressed = false;
    updated = false;
    renewed = false;
    setNew({ at: 'working', doing: 'check', term: v.term });
    let got = await read();
    for (let i = 0; i < 2 && (got === 'offline' || got === null); i += 1) {
      if (left()) return;
      await deps.sleep(1_000);
      if (left()) return;
      got = await read();
    }
    if (left()) return;
    if (got === 'offline' || got === null) return problem('offline');
    let { cc } = got;
    if (cc.state === 'unavailable' || cc.state === 'agent_update') return problem('agentOld');
    if (cc.state === 'unknown' || cc.state === 'check_failed') return problem('unread');
    // Not on (nobody ever did, somebody turned it off, or it could not be told): choosing the plan is a new choice, so it is
    // switched on, once. A press that failed is repeated when the plan is signed in (finish).
    if (!cc.enabled) {
      await pressSwitch();
      if (left()) return;
    }
    let installed = false;
    // Before the sign-in, so that the person's own steps come last and nothing waits after them.
    if (cc.state === 'not_installed' || tooOld(cc)) {
      const now = await install(cc, left);
      if (now === null || left()) return;
      cc = now;
      installed = true;
    }
    if (cc.state === 'signed_in' && !anew) return finish(cc, left);
    // The install's terminal is at its prompt again: the sign-in goes on in it. A sign-in started anew gets its own.
    return signIn(cc, installed && !agy, left);
  };

  const busy = (): boolean => v.at === 'working' || v.at === 'link';

  return {
    member,
    view: () => v,
    subscribe: (fn) => { subs.add(fn); return () => { subs.delete(fn); }; },
    start: (again = false, to) => {
      if (ended) return;
      // A Bot's need holds for a run that is on for a chat; a chat's never takes it back.
      if (to !== undefined && !(to === 'chat' && busy())) use = to;
      if (busy() || v.why === 'maybeOpen') return;
      // One made anew that ended in a problem stays one, whatever the press says: the old sign-in is never taken for it.
      anew = again || (v.at === 'problem' && anew);
      void run();
    },
    send: async (text) => {
      const o = owned;
      if (!o || v.at !== 'link' || v.code !== 'open' || sending) return 'kept';
      const code = agy ? agyCodeOf(text) : signInCodeOf(text);
      if (code === null) return looksLikeKey(text) ? 'key' : 'shape';
      const mine = runs;
      const left = () => ended || runs !== mine;
      sending = true;
      set({ code: 'sending', note: null });
      let asked = 0;
      if (!agy) {
        const raw = await deps.term.termRaw(o);
        if (raw.ok) asked = codeTurn(sinceCommand(raw.body, COMMANDS.login)).asked;
      }
      const r = agy ? (await sendAgyCode(deps.term, o, typedLogin, code, deps.sleep, left)).r
        : await sendCode(deps.term, o, code, deps.sleep, left);
      sending = false;
      if (left()) return 'taken';
      if (r === 'noPrompt') {
        set({ code: 'open', note: 'notAsked' });
        return 'kept';
      }
      if (r === 'stale') {
        set({ code: 'open' });
        return 'kept';
      }
      if (r === 'failed') set({ code: 'open', note: 'failed' });
      // `unread`: typed, and nothing says whether the sign-in still asks. Never "press Enter": at a shell prompt that would run the code.
      else if (r === 'unknown' || r === 'unread') set({ code: 'maybe' });
      else if (r === 'spent' || r === 'ended') {
        runs += 1;
        problem('refused');
      } else {
        sent = { asked, reads: 0 };
        set({ code: 'checking', note: r === 'typed' ? 'typed' : null });
      }
      return 'taken';
    },
    check: async () => {
      if (v.why === 'maybeOpen' && lost !== null) {
        const r = await checkSetupCreate(deps.term, lost);
        if (r === 'absent') pending = lost;
        if (r === 'absent' || r === 'there') {
          // There: it may be another program's, so nothing is typed into it, and the next press opens its own.
          lost = null;
          problem('noTerminal');
          return true;
        }
        return false;
      }
      const mine = runs;
      // Made anew: "signed in" may still be the old sign-in's, so its own terminal has to say that it worked.
      if (anew && !(await saidWorked())) return false;
      const now = await state();
      if (ended || runs !== mine || now?.state !== 'signed_in') return false;
      runs += 1;
      const next = runs;
      void finish(now, () => ended || runs !== next);
      return true;
    },
    drop: () => {
      if (v.code === 'maybe') set({ code: 'open', note: null });
    },
    watch: () => {
      viewers += 1;
      away = false;
      if (paused && !ended) void run();
      return () => {
        viewers -= 1;
        if (viewers > 0) return;
        void deps.sleep(AWAY_MS).then(() => {
          if (viewers > 0) return;
          away = true;
          wanted?.tell('gone');
        });
      };
    },
    drawn: (n, how) => {
      if (wanted && wanted.n === n) wanted.tell(how);
    },
    heard: (from) => {
      if (v.at === 'done' && from >= (v.doneAt ?? 0) && from > (v.seenAt ?? 0)) set({ seenAt: from });
    },
    reset: () => {
      if (v.why === 'unsure') {
        // Its watch may still go on, and its terminal is open for a look: both end here.
        runs += 1;
        close(owned);
        owned = null;
      } else if (v.at !== 'done') return;
      setNew({});
    },
    end: () => {
      ended = true;
      runs += 1;
      wanted?.tell('gone');
    },
  };
}

// ── the page's jobs ───────────────────────────────────────────────────────────────────────

/** Where a plan is signed in: the computer, and the realm it is switched on for ('global' or a realm id). */
export interface PlanAt {
  readonly target: Target;
  readonly realm: string;
}

const jobs = new Map<string, ReturnType<typeof createPlanJob>>();
const ready = new Set<(at: PlanAt, member: PlanMember) => void>();
let bound = false;

const hiddenNow = (): boolean => {
  try {
    return hostEnv().visible() === false;
  } catch {
    return false;
  }
};

/** Told each time a plan was signed in and switched on here: reads of it are out of date. */
export function onPlanReady(fn: (at: PlanAt, member: PlanMember) => void): () => void {
  ready.add(fn);
  return () => { ready.delete(fn); };
}

/** Ends every job and forgets it (the account ended; tests). */
export function endPlanJobs(): void {
  for (const j of jobs.values()) j.end();
  jobs.clear();
}

/** The one job of this account, computer, realm and plan. */
export function planJob(at: PlanAt, member: PlanMember): PlanJob {
  if (!bound) {
    bound = true;
    onBump((reason) => {
      if (reason !== 'switch' && reason !== 'fallback') endPlanJobs();
    });
  }
  const { target, realm } = at;
  const key = JSON.stringify([capture().account ?? '', target.project.id, target.container.id, target.container.server_name ?? '', realm, member]);
  const was = jobs.get(key);
  if (was) return was;
  const job = createPlanJob(member, {
    read: () => call(planRoutes.acp, { target, realm }),
    switchOn: () => call(member === AGY ? planRoutes.acpAgyEnabled : planRoutes.acpEnabled, { target, realm, body: { enabled: true }, recovers: true }, true),
    term: termApi(target, true),
    sleep: (ms) => new Promise((r) => { setTimeout(r, ms); }),
    hidden: hiddenNow,
    now: () => Date.now(),
  }, () => { for (const f of [...ready]) f(at, member); });
  jobs.set(key, job);
  return job;
}
