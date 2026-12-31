// PlanSignIn: signing in to a person's own plan (Claude's, Google's), drawn right where its model was picked: under the row in
// New Bot, in the model picker, in a Bot's settings, in a Bot's chat and on the Models page. One part for all of them.
//
// Contract:
//   - It draws core's one job (core/plan/job.ts) for this account, computer, realm and plan, and holds nothing of it: closed and
//     opened again, or drawn in two places, it shows the same link and the same code field. It starts nothing by itself:
//     the press that picked the model starts the job (startPlan), or this part's own one button does.
//   - What a person sees, one thing at a time: "Getting your sign-in link…", then the button to the sign-in page and the field
//     for the code, then "Signing you in…", then "Signed in to Claude" with "Getting your Claude models…" under it until the list has
//     them (`step`, usePlanStep). What stands in the way is one sentence with one way on. "Signed in" is only ever this
//     sign-in's own: made anew and not told by its program, the sentence says that nobody can tell, with its window open.
//   - The program that runs behind it is named once, small, and asks nothing. Its terminal is drawn before a command is typed
//     into it (so the program prints at the width the person would see) but stays out of sight until "Show details", or until
//     the computer asks for something only a person can type. `screen` draws it; without one, or in the terminal Hub, no
//     frame is drawn and the command is typed at once.
//   - The code: the kit's secret entry (masked, emptied on lock), handed to the job once and emptied here. It is kept nowhere. A
//     pasted code is sent by itself; Enter and Send do the same for one typed by hand.
//   - The link opens another tab or app. Coming back while the code is asked for puts the keyboard in its field (never out of
//     another text field the person is in). What is on the clipboard is never read: a paste is the person's own.
//   - Anthropic's terms stand beside Claude's sign-in, where the person decides.
//   - `use`: a Claude Code too old for a Bot is updated by the same press, said as that ("Updating Claude Code on atlas"); an
//     ordinary chat runs on it and is left alone.
import { hostEnv, plan, type Target } from '@core';
import { type ComponentType, type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '../controls/Button';
import { Link, TextButton } from '../controls/Link';
import { OutLink } from '../controls/OutLink';
import { CopyField } from '../data/Ids';
import { TextField } from '../forms/fields';
import { Icon } from '../icons';
import { InlineActions } from '../layouts/anatomy/ActionBar';
import { Row, Stack } from '../layouts/Stack';
import { useRestartComputer } from '../states/RestartComputer';
import { Spinner } from '../states/Spinner';
import { OutcomeBanner } from '../states/States';
import { StatusLine } from '../states/StatusLine';
import { useStrings } from '../strings';
import { SignInSteps } from './SignInSteps';
import type { PlanStep } from './usePlanStep';
import strings from './PlanSignIn.strings.en.json';
import s from './PlanSignIn.module.css';

/** Anthropic's own page about Claude Code in other products: linked, never paraphrased. */
export const CLAUDE_TERMS = 'https://code.claude.com/docs/en/legal-and-compliance';

/** Draws terminal `term` of `target` (the Board's program frame); null where it cannot. */
export type PlanScreen = ComponentType<{ term: number; target: Target; title: string }>;

export interface PlanSignInProps {
  /** Whose plan. */
  member: plan.PlanMember;
  /** The computer it is signed in on; null while its address is not known. */
  target: Target | null;
  /** The realm it is switched on for ('global' or a realm id): where the Bot or chat lives, never a question to the person. */
  realm: string;
  /** The computer's name. */
  computer: string;
  /** Signed in and ready to answer: called once each time. */
  onReady?: () => void;
  /** Draws the sign-in's terminal (its details). */
  screen?: PlanScreen;
  /** The computer's agent cannot run this plan here at all: said as that, nothing is started. */
  tooOld?: boolean;
  /** With `tooOld`: the capability of the agent (GET /version) the caller judged it by. Absent where it judged by something else
   *  (the agent's own list of plans): then that is read again after a restart (`onReady`), and no capability is taken for it. */
  needs?: string;
  /** Say what this is about until it is done ("Claude needs you to sign in."): where it does not stand under the model's own
   *  row (a Bot's chat, a Bot just made). */
  titled?: boolean;
  /** The computer reads signed in, and the plan still does not answer: `off`, it is only not on here (one press sees to it);
   *  `ended`, the sign-in ended at Claude and is made anew; `old`, Claude Code there is too old for the Bot (one press updates it). */
  signedIn?: 'off' | 'ended' | 'old';
  /** What the plan is wanted for (core plan job `start`); left out, an ordinary chat. */
  use?: plan.PlanUse;
  /** What the page still waits for once it is done here (usePlanStep). */
  step?: PlanStep | null;
}

/** The job of one plan, or null while its computer is not known. */
export function usePlanJob(member: plan.PlanMember, target: Target | null, realm: string): plan.PlanJob | null {
  const key = target ? `${target.project.id}|${target.container.id}|${target.container.server_name ?? ''}|${realm}` : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the target's identity
  return useMemo(() => (target ? plan.planJob({ target, realm }, member) : null), [key, member]);
}

const noJob = { subscribe: () => () => undefined, view: () => null };
/** What a page's read of the computer says of the plan. */
export interface PlanSaw {
  /** When that read began (epoch ms). */
  from: number;
  /** The plan can answer; null: it could not tell. */
  can: boolean | null;
  /** The plan is wanted for a Bot, and its program is too old for one. */
  old?: boolean;
  /** When a turn failed on the plan (epoch ms), if one did. */
  failed?: number | null;
}
/** What the job says now (null without one). `out`: what the caller's read of the computer says of the plan, or, as a number, when a
 *  turn failed on it (epoch ms; with a read beside it, `failed`). A sign-in that was done here, or could not be told, before that turn
 *  is over: the job forgets it, so every place offers the sign-in again. A read ends one only as core `planOver` has it: not one that
 *  began before the sign-in was done, nor one that only lags behind it. So a number is never the time of a read. */
export function usePlanView(job: plan.PlanJob | null, out: number | PlanSaw | null = null): plan.PlanView | null {
  const src = job ?? noJob;
  const v = useSyncExternalStore<plan.PlanView | null>(src.subscribe, src.view, src.view);
  const failed = typeof out === 'number' ? out : out?.failed ?? null;
  const over = v !== null && ((failed !== null && (v.at === 'done' || v.why === 'unsure') && failed > (v.doneAt ?? 0))
    || (out !== null && typeof out === 'object' && out.can === false && plan.planOver(v, out.from, out.old)));
  const heard = typeof out === 'object' && out?.can === true && v?.at === 'done' ? out.from : null;
  useEffect(() => {
    if (over) job?.reset();
    else if (heard !== null) job?.heard(heard);
  }, [over, heard, job]);
  return over ? null : v;
}

/** The person's press on a plan's model: a plan that was signed in before is read again, then only what is missing is done.
 *  `anew`: signed in again though the computer reads signed in (core plan job `start`). `saw`: when the page's read of the computer
 *  began; a sign-in that was done here and is not over by it stands, and the press starts nothing. `use`: what the plan is wanted
 *  for: one that was only made ready for a chat is made ready for a Bot, too. */
export function startPlan(job: plan.PlanJob | null, anew = false, saw?: number, use: plan.PlanUse = 'chat'): void {
  if (!anew && saw !== undefined && job?.view().at === 'done' && !plan.planOver(job.view(), saw, use !== 'chat')) return;
  job?.reset();
  job?.start(anew, use);
}

/** What a page's own button waits for while the sign-in's line says what goes on (usePlanStep); undefined without one. */
export function usePlanWait(step: PlanStep | null): string | undefined {
  const t = useStrings(strings);
  return step === null ? undefined : t(`wait.${step.member}`);
}

/** After this long without a link the line says that the wait goes on. */
const SLOW_MS = 10_000;
/** The same for an update of the plan's program (26 to 34 s on our test computer, 26 December 2026). */
const LONG_MS = 60_000;
/** This many characters at once are a paste. */
const PASTED = 8;

/** The program each plan runs with, by its maker's name for it (never translated). */
const PROGRAM: Readonly<Record<plan.PlanMember, string>> = { claude: 'Claude Code', antigravity: 'Antigravity' };

type Why = plan.PlanWhy;
/** The one way on, by what stands in the way. */
const AGAIN: Record<Why, 'again' | 'newLink' | 'look'> = {
  offline: 'again', agentOld: 'again', unread: 'again', byHand: 'again', noTerminal: 'again', maybeOpen: 'look', installFailed: 'again', installPassword: 'again', installSlow: 'again',
  ownCopy: 'again', inWay: 'again', noLink: 'again', expired: 'newLink', refused: 'newLink', unsure: 'newLink', switch: 'again', cantStart: 'again',
};

/** The computer's agent is too old for this plan: a restart brings the one its server has. Told by the page (`tooOld`), the page
 *  reads again and the plan's own button stands here afterwards. Said by the job, the job goes on:
 *  the person started it. `again`: the job's own next try, which finds an agent that somebody else renewed meanwhile. */
function TooOld({ target, computer, words, needs, onReady, again }: { target: Target; computer: string; words: string; needs?: string; onReady?: () => void; again?: ReactNode }) {
  const says = useRestartComputer({ computer: { id: target.container.id, name: computer }, target, look: 'sm', ...(needs ? { needs } : {}), ...(onReady ? { onReady } : {}) });
  return (
    <>
      <p className={s.line} role="status">{says.words(words)}</p>
      {(says.action !== null || again) && <Row gap={2} wrap>{says.action}{says.at !== 'working' && again}</Row>}
    </>
  );
}

export function PlanSignIn({ member, target, realm, computer, onReady, screen: Screen, tooOld = false, needs, titled = false, signedIn, use = 'chat', step = null }: PlanSignInProps) {
  const t = useStrings(strings);
  const job = usePlanJob(member, target, realm);
  const v = usePlanView(job);
  const name = t(`name.${member}`);
  const web = hostEnv().browserPage === true;

  useEffect(() => job?.watch(), [job]);
  // Told once per finished job, also one that finished while this part was away.
  const told = useRef<number | null>(null);
  const ready = useRef(onReady);
  ready.current = onReady;
  const doneAt = v?.at === 'done' ? v.doneAt : null;
  useEffect(() => {
    if (doneAt === null || told.current === doneAt) return;
    told.current = doneAt;
    // A waiting step owns the refresh even if this panel goes away.
    if (!step) ready.current?.();
  }, [doneAt, step]);
  // The terminal is drawn (or cannot be): the job types its command only after this.
  const box = useRef<HTMLDivElement>(null);
  const term = v?.term ?? null;
  useEffect(() => {
    if (job && term !== null) job.drawn(term, web && box.current?.querySelector('iframe') ? 'frame' : 'none');
  });

  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  // The address that was opened or copied here: a new sign-in has a new one, and begins at the first step again.
  const [taken, setTaken] = useState<string | null>(null);
  const [wrong, setWrong] = useState<'shape' | 'key' | null>(null);
  const [looking, setLooking] = useState(false);
  const url = v?.url ?? null;
  // Another link is another sign-in: what was pasted for the last one is not its code.
  useEffect(() => { setCode(''); setWrong(null); }, [url]);
  // Away while the code is asked for, then back: the field has the keyboard.
  const field = useRef<HTMLInputElement>(null);
  const asked = web && v?.at === 'link' && v.code === 'open';
  useEffect(() => {
    if (!asked) return;
    let went = false;
    const leave = () => {
      if (document.visibilityState === 'hidden' || !document.hasFocus()) went = true;
    };
    const back = () => {
      if (!went || document.visibilityState === 'hidden') return;
      went = false;
      const at = document.activeElement;
      const typing = at instanceof HTMLTextAreaElement || (at instanceof HTMLInputElement && at.type !== 'radio' && at.type !== 'checkbox');
      if (!typing) field.current?.focus();
    };
    const seen = () => (document.visibilityState === 'hidden' ? leave() : back());
    document.addEventListener('visibilitychange', seen);
    window.addEventListener('blur', leave);
    window.addEventListener('focus', back);
    return () => {
      document.removeEventListener('visibilitychange', seen);
      window.removeEventListener('blur', leave);
      window.removeEventListener('focus', back);
    };
  }, [asked]);
  // How long the wait for the link has taken, or the install or update before it: the line then says that it goes on.
  const installs = v?.doing === 'install' || v?.doing === 'update';
  const waits = installs ? 'program' : v?.at === 'working' && v.doing !== 'finish' ? 'link' : null;
  const [slowAt, setSlowAt] = useState<'program' | 'link' | null>(null);
  useEffect(() => {
    setSlowAt(null);
    if (waits === null) return;
    const timer = setTimeout(() => setSlowAt(waits), waits === 'program' ? LONG_MS : SLOW_MS);
    return () => clearTimeout(timer);
  }, [waits]);
  const slow = waits !== null && slowAt === waits;

  const send = async (text: string) => {
    if (!job || v?.code !== 'open' || text.trim() === '') return;
    const r = await job.send(text);
    if (r === 'shape' || r === 'key') setWrong(r);
    else if (r === 'taken') setCode('');
  };
  const look = async () => {
    if (!job || looking) return false;
    setLooking(true);
    return job.check().finally(() => setLooking(false));
  };

  const why: Why | null = tooOld ? 'agentOld' : v?.at === 'problem' ? v.why : null;
  // What is put on the computer is a program with a name of its own: its install and the end of it name that one.
  const installing = v?.doing === 'install' || (v?.at === 'problem' && (v.why === 'installFailed' || v.why === 'installSlow'));
  const words = { computer, name: installing ? PROGRAM[member] : name, version: v?.version ?? '?' };
  const anew = signedIn === 'ended';
  // Is a window drawn for the job's terminal? Without one (the terminal Hub, a page that gave no `screen`) no sentence names it: a
  // password is typed on the computer itself, and a code whose Enter was refused is waited for like any other.
  const windowed = web && Screen !== undefined && target !== null;
  const byHand = why === 'installPassword' && !windowed;
  // Nobody here can tell whether it worked: the window shows what the program said.
  const unsure = why === 'unsure';
  // An install that failed: what the program printed is the reason.
  const mustSee = windowed && (why === 'installPassword' || why === 'installFailed' || unsure || v?.note === 'typed');
  const shown = open || mustSee;
  const sending = v?.code === 'sending' || v?.code === 'checking';
  // Once a code was given, the page was open: also while it is looked at, after a refusal and where its answer was lost. The third step
  // is never the one of now: somebody who is done sees that, not the steps.
  const stepAt = (taken !== null && taken === url) || code !== '' || wrong !== null || (v?.note ?? null) !== null || (v !== null && v.code !== 'open') ? 2 : 1;

  // The job looks at the computer first. Where the page knows already that somebody is signed in there, no link is on its way: the
  // line says from the first moment what comes.
  const now = v?.doing !== 'check' ? v?.doing : signedIn === 'old' ? 'update' : signedIn === 'off' ? 'finish' : 'check';
  // Nothing runs with Claude while its program is too old or being updated: what it runs with and on whose terms is said again once
  // somebody signs in. An update and what comes after it, up to its end, are one.
  const [updates, setUpdates] = useState(false);
  const inUpdate = v?.at === 'working' && (now === 'update' || (updates && now === 'finish'));
  if (updates !== inUpdate) setUpdates(inUpdate);
  const tooOldNow = inUpdate || (signedIn === 'old' && v?.at !== 'link');
  const details = term !== null && !mustSee && ((Screen && web) || url !== null);
  const doing = v?.at === 'working' ? t(now === 'install' ? 'work.install' : now === 'update' ? (slow && installs ? 'work.updateSlow' : 'work.update') : now === 'finish' ? 'work.finish' : slow ? 'work.slow' : 'work.link', words) : null;
  const action = { id: 'plan-send', label: t('send'), onPress: () => void send(code), busy: sending, ...(v?.code === 'maybe' ? { disabledReason: t('maybe') } : {}) };
  const note = v?.note ?? null;
  const fieldError = wrong !== null ? t(wrong === 'key' ? 'wrong.key' : `shape.${member}`, words) : note === 'again' || note === 'failed' || note === 'notAsked' ? t(`note.${note}`, words) : undefined;

  return (
    <Stack gap={2}>
      {(titled || signedIn === 'old') && v?.at !== 'done' && v?.doing !== 'finish' && !(signedIn === 'old' && v?.at === 'working') && why !== 'switch' && why !== 'cantStart' && why !== 'ownCopy' && why !== 'inWay' && !unsure && <p className={s.title}>{signedIn === 'old' ? t('old', words) : t(signedIn === 'off' ? `off.${member}` : `needs.${member}`)}</p>}
      {/* One line for what goes on now, kept in place so a screen reader hears it change. */}
      {(doing !== null || web) && (
        <div className={s.now} data-empty={doing === null || undefined}>
          {doing !== null && <Spinner />}
          <StatusLine>{doing}</StatusLine>
        </div>
      )}
      {why !== null ? (
        <>
          {why === 'agentOld' && target ? (
            <TooOld target={target} computer={computer} words={t('why.agentOld', words)} {...(tooOld ? { ...(needs !== undefined ? { needs } : {}), ...(onReady ? { onReady } : {}) } : {
              onReady: () => startPlan(job, anew, undefined, use),
              again: <Button size="sm" onPress={() => void job?.start(anew, use)}>{t(AGAIN.agentOld)}</Button>,
            })} />
          ) : <p className={s.line}>{t(byHand ? 'why.byHand' : unsure && !windowed ? 'why.unsureHere' : `why.${why}`, words)}</p>}
          {(why === 'ownCopy' || why === 'inWay') && v?.path && <p className={s.quiet} dir="ltr">{v.path}</p>}
          {why !== 'agentOld' && (why !== 'installPassword' || byHand) && (
            <Row>
              <Button variant={unsure ? 'secondary' : 'primary'} size="sm" busy={looking} onPress={() => (why === 'maybeOpen' ? void look() : job?.start(anew, use))}>
                {t(AGAIN[why])}
              </Button>
            </Row>
          )}
        </>
      ) : v === null || v.at === 'idle' ? (
        <Row>
          <Button variant="primary" size="sm" isDisabled={!job} onPress={() => startPlan(job, anew, undefined, use)}>
            {t(signedIn === 'old' ? 'update' : signedIn === 'off' ? `ready.${member}` : `sign.${member}`)}
          </Button>
        </Row>
      ) : v.at === 'link' && url !== null ? (
        <>
          {/* Two things to do, in their order: the page first, then what it gives. */}
          {web && <div className={s.steps}><SignInSteps then="paste" at={stepAt} /></div>}
          {/* The one strong button is the thing to do now: the page is only offered again once it was opened. */}
          <OutLink url={url} size={web ? 'md' : 'sm'} variant={web && stepAt > 1 ? 'secondary' : 'primary'} onTaken={() => setTaken(url)}>{t(`open.${member}`)}</OutLink>
          <div className={web ? s.step : undefined}>
          <TextField
            label={t(`code.${member}`)}
            value={code}
            onChange={(x) => {
              setCode(x);
              setWrong(null);
              // Pasted, not typed: it is the whole code, and it goes by itself.
              if (x.length - code.length >= PASTED) void send(x);
            }}
            mono
            // A one-time code: masked, emptied when the Hub locks or its context ends, kept out of screen reads and Undo.
            type="password"
            autoComplete="one-time-code"
            onEnter={() => void send(code)}
            isReadOnly={sending}
            errorMessage={fieldError}
            {...(web ? { action, inputRef: field } : {})}
          />
          {!web && <InlineActions actions={[action]} />}
          {/* A phone may drop a page nobody looks at, and the sign-in with it. */}
          {web && v.code === 'open' && <p className={s.quiet}>{t('keep')}</p>}
          </div>
          {sending && (
            <div className={s.now}>
              {!(note === 'typed' && windowed) && <Spinner />}
              <StatusLine>{t(note === 'typed' && windowed ? 'note.typed' : 'code.checking', words)}</StatusLine>
            </div>
          )}
          {v.code === 'maybe' && (
            <OutcomeBanner kind="pending" body={t('maybe')} onCheck={look} checking={looking} attempt={url} onDismiss={() => job?.drop()} /* noDetails: a write whose answer never came has no rejection; the check reads the sign-in */ />
          )}
        </>
      ) : v.at === 'done' ? (
        <>
          <p className={s.done}>
            <Icon name="check-circle" size="sm" tone="ok" />
            {t(`done.${member}`)}
          </p>
          {(step?.at === 'models' || step?.at === 'slow') && (
            <div className={s.now}>
              <Spinner />
              <StatusLine>{t(`models.${member}`)}</StatusLine>
            </div>
          )}
          {step?.at === 'slow' && <p className={s.quiet} role="status">{t('models.slow')}</p>}
          {step?.at === 'late' && (
            <>
              <p className={s.line} role="status">{t('late', words)}</p>
              <Row gap={3} wrap>
                <Button variant="primary" size="sm" onPress={step.look}>{t('look')}</Button>
                <TextButton onPress={() => startPlan(job, false, undefined, use)}>{t('anew')}</TextButton>
              </Row>
            </>
          )}
        </>
      ) : null}
      {term !== null && target && Screen && web && (
        <div ref={box} className={s.window} data-shown={shown || undefined} {...(shown ? {} : { inert: true, 'aria-hidden': true })}>
          <Screen term={term} target={target} title={t('window', words)} />
        </div>
      )}
      {shown && !unsure && url !== null && <CopyField label={t('address')} value={url} plain noCopy />}
      {v?.at !== 'done' && (!tooOldNow || details) && (
        <div className={s.foot}>
          {!tooOldNow && <span>{t(`runs.${member}`, words)}</span>}
          {!tooOldNow && member === 'claude' && <Link href={CLAUDE_TERMS} variant="inline">{t('terms')}</Link>}
          {details && <TextButton onPress={() => setOpen((x) => !x)}>{t(open ? 'details.hide' : 'details.show')}</TextButton>}
        </div>
      )}
    </Stack>
  );
}
