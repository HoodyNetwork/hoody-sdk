// PlanSignIn: signing in to a person's own plan (Claude's, Google's), drawn right where its model was picked: under the row in
// New Bot, in the model picker, in a Bot's settings, in a Bot's chat and on the Models page. One part for all of them.
//
// Contract:
//   - It draws core's one job (core/plan/job.ts) for this account, computer, realm and plan, and holds nothing of it: closed and
//     opened again, or drawn in two places, it shows the same link and the same code field. It starts nothing by itself:
//     the press that picked the model starts the job (startPlan), or this part's own one button does.
//   - What a person sees, one thing at a time: "Getting your sign-in link…", then the button to the sign-in page and the field
//     for the code, then "Signed in". What stands in the way is one sentence with one way on. "Signed in" is only ever this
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
import { hostEnv, plan, type Target } from '@core';
import { type ComponentType, type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '../controls/Button';
import { Link, TextButton } from '../controls/Link';
import { CopyButton, CopyField } from '../data/Ids';
import { TextField } from '../forms/fields';
import { Icon } from '../icons';
import { InlineActions } from '../layouts/anatomy/ActionBar';
import { Row, Stack } from '../layouts/Stack';
import { useRestartComputer } from '../states/RestartComputer';
import { Spinner } from '../states/Spinner';
import { OutcomeBanner } from '../states/States';
import { StatusLine } from '../states/StatusLine';
import { useStrings } from '../strings';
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
   *  `ended`, the sign-in ended at Claude and is made anew. */
  signedIn?: 'off' | 'ended';
}

/** The job of one plan, or null while its computer is not known. */
export function usePlanJob(member: plan.PlanMember, target: Target | null, realm: string): plan.PlanJob | null {
  const key = target ? `${target.project.id}|${target.container.id}|${target.container.server_name ?? ''}|${realm}` : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` is the target's identity
  return useMemo(() => (target ? plan.planJob({ target, realm }, member) : null), [key, member]);
}

const noJob = { subscribe: () => () => undefined, view: () => null };
/** What the job says now (null without one). `out`: when the caller learned that the plan cannot answer (epoch ms; null: it did
 *  not). A sign-in that was done, or could not be told, before that is over: the job forgets it, so every place offers the sign-in
 *  again. */
export function usePlanView(job: plan.PlanJob | null, out: number | null = null): plan.PlanView | null {
  const src = job ?? noJob;
  const v = useSyncExternalStore<plan.PlanView | null>(src.subscribe, src.view, src.view);
  const over = (v?.at === 'done' || v?.why === 'unsure') && out !== null && out > (v.doneAt ?? 0);
  useEffect(() => { if (over) job?.reset(); }, [over, job]);
  return over ? null : v;
}

/** The person's press on a plan's model: a plan that was signed in before is read again, then only what is missing is done.
 *  `anew`: signed in again though the computer reads signed in (core plan job `start`). */
export function startPlan(job: plan.PlanJob | null, anew = false): void {
  job?.reset();
  job?.start(anew);
}

/** After this long without a link the line says that the wait goes on. */
const SLOW_MS = 10_000;
/** This many characters at once are a paste. */
const PASTED = 8;

type Why = plan.PlanWhy;
/** The one way on, by what stands in the way. */
const AGAIN: Record<Why, 'again' | 'newLink' | 'look'> = {
  offline: 'again', agentOld: 'again', unread: 'again', byHand: 'again', noTerminal: 'again', maybeOpen: 'look', installFailed: 'again', installPassword: 'again', installSlow: 'again',
  noLink: 'again', expired: 'newLink', refused: 'newLink', unsure: 'newLink', switch: 'again', cantStart: 'again',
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

export function PlanSignIn({ member, target, realm, computer, onReady, screen: Screen, tooOld = false, needs, titled = false, signedIn }: PlanSignInProps) {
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
    ready.current?.();
  }, [doneAt]);
  // The terminal is drawn (or cannot be): the job types its command only after this.
  const box = useRef<HTMLDivElement>(null);
  const term = v?.term ?? null;
  useEffect(() => {
    if (job && term !== null) job.drawn(term, web && box.current?.querySelector('iframe') ? 'frame' : 'none');
  });

  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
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
  // How long the wait for the link has taken: the line then says that it goes on.
  const waiting = v?.at === 'working' && v.doing !== 'finish';
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!waiting) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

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
  const words = { computer, name };
  // Is a window drawn for the job's terminal? Without one (the terminal Hub, a page that gave no `screen`) no sentence names it: a
  // password is typed on the computer itself, and a code whose Enter was refused is waited for like any other.
  const windowed = web && Screen !== undefined && target !== null;
  const byHand = why === 'installPassword' && !windowed;
  // Nobody here can tell whether it worked: the window shows what the program said.
  const unsure = why === 'unsure';
  const mustSee = windowed && (why === 'installPassword' || unsure || v?.note === 'typed');
  const shown = open || mustSee;
  const sending = v?.code === 'sending' || v?.code === 'checking';

  const doing = v?.at === 'working' ? t(v.doing === 'install' ? 'work.install' : v.doing === 'finish' ? 'work.finish' : slow ? 'work.slow' : 'work.link', words) : null;
  const action = { id: 'plan-send', label: t('send'), onPress: () => void send(code), busy: sending, ...(v?.code === 'maybe' ? { disabledReason: t('maybe') } : {}) };
  const note = v?.note ?? null;
  const fieldError = wrong !== null ? t(wrong === 'key' ? 'wrong.key' : `shape.${member}`, words) : note === 'again' || note === 'failed' || note === 'notAsked' ? t(`note.${note}`, words) : undefined;

  return (
    <Stack gap={2}>
      {titled && v?.at !== 'done' && v?.doing !== 'finish' && why !== 'switch' && why !== 'cantStart' && !unsure && <p className={s.title}>{t(signedIn === 'off' ? `off.${member}` : `needs.${member}`)}</p>}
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
              onReady: () => startPlan(job, signedIn === 'ended'),
              again: <Button size="sm" onPress={() => void job?.start(signedIn === 'ended')}>{t(AGAIN.agentOld)}</Button>,
            })} />
          ) : <p className={s.line}>{t(byHand ? 'why.byHand' : unsure && !windowed ? 'why.unsureHere' : `why.${why}`, words)}</p>}
          {why !== 'agentOld' && (why !== 'installPassword' || byHand) && (
            <Row>
              <Button variant={unsure ? 'secondary' : 'primary'} size="sm" busy={looking} onPress={() => (why === 'maybeOpen' ? void look() : job?.start(signedIn === 'ended'))}>
                {t(AGAIN[why])}
              </Button>
            </Row>
          )}
        </>
      ) : v === null || v.at === 'idle' ? (
        <Row>
          <Button variant="primary" size="sm" isDisabled={!job} onPress={() => startPlan(job, signedIn === 'ended')}>
            {t(signedIn === 'off' ? `ready.${member}` : `sign.${member}`)}
          </Button>
        </Row>
      ) : v.at === 'link' && url !== null ? (
        <>
          <Row gap={2} wrap>
            <InlineActions actions={[]} primary={{ id: 'plan-open', label: t(`open.${member}`), href: url, icon: 'external' }} />
            <CopyButton text={url} label={t('copy')} withLabel />
          </Row>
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
          {v.code === 'checking' && <StatusLine>{t(note === 'typed' && windowed ? 'note.typed' : 'code.checking', words)}</StatusLine>}
          {v.code === 'maybe' && (
            <OutcomeBanner kind="pending" body={t('maybe')} onCheck={look} checking={looking} attempt={url} onDismiss={() => job?.drop()} /* noDetails: a write whose answer never came has no rejection; the check reads the sign-in */ />
          )}
        </>
      ) : v.at === 'done' ? (
        <p className={s.done}>
          <Icon name="check-circle" size="sm" tone="ok" />
          {t('done')}
        </p>
      ) : null}
      {term !== null && target && Screen && web && (
        <div ref={box} className={s.window} data-shown={shown || undefined} {...(shown ? {} : { inert: true, 'aria-hidden': true })}>
          <Screen term={term} target={target} title={t('window', words)} />
        </div>
      )}
      {shown && !unsure && url !== null && <CopyField label={t('address')} value={url} plain noCopy />}
      {v?.at !== 'done' && (
        <div className={s.foot}>
          <span>{t(`runs.${member}`, words)}</span>
          {member === 'claude' && <Link href={CLAUDE_TERMS} variant="inline">{t('terms')}</Link>}
          {term !== null && !mustSee && ((Screen && web) || url !== null) && <TextButton onPress={() => setOpen((x) => !x)}>{t(open ? 'details.hide' : 'details.show')}</TextButton>}
        </div>
      )}
    </Stack>
  );
}
