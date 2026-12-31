// GateCard.tsx: the one place that needs the person. An approval or a question arrives as an inline
// card with the accent bar; Allow once is the only accent while it is open (key Y, or N for Deny, while one of those two buttons
// has the keyboard; the card takes the keyboard itself, never onto a button: focusCard.ts). A decision stays pending until the agent answers; a lost answer replaces the buttons with "may have
// gone through · Check again" and nothing can be decided again meanwhile; once the gate no longer waits and no evidence
// says what happened, it says the answer was lost and offers only Check again or Dismiss. A helper's card is answered here
// like the main agent's and says who asked. In a Strict chat whose approvals this page does not hold, the card says so and offers
// to take them (`hold`). A View request, which only the program that started the chat can answer, has no buttons and says that.
// Decided cards fold to one muted line.
import { useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { GateAllowAll } from './gateAllowAll';
import { GateAsker, type GateAskerView } from './gateAsker';
import { GateComputer } from './gateComputer';
import { Button, IconButton } from '../controls/Button';
import { Lamp } from '../chat/Lamp';
import { ConfirmDialog } from '../overlays/Dialog';
import { Tooltip } from '../overlays/Popover';
import { useStopQuestion } from '../states/stopQuestion';
import kitStrings from '../strings.en.json';
import { Disclosure } from '../controls/Disclosure';
import { TextButton } from '../controls/Link';
import { Tag } from '../data/Display';
import { Checkbox, TextField } from '../forms/fields';
import { RadioGroup } from '../forms/more';
import { formatNumber } from '../format';
import { Icon } from '../icons';
import { onceTime } from '../onceTimer';
import { ScrollRegion } from '../layouts/ScrollRegion';
import { useContainerNarrow } from '../media';
import { jumpTakes } from '../jumpWait';
import { useStrings } from '../strings';
import { asLine, clean, gateInput, isLong, lineCount, scrubSecrets, type InputPart, type WfName } from './code';
import { useFileRoom } from './fileRoom';
import { partRuns } from './fileRuns';
import { focusCard, swallowTyping } from './focusCard';
import { FoldsContext, foldCounts, foldKey, useFoldReport, useFolds } from './folds';
import { gateToEnd } from './gateEnd';
import { LineFold } from './LineFold';
import { liftWhy, programOf, whyOf } from './gateWhy';
import { useLinkHost } from './linkHost';
import { typedAnswers } from './notUsed';
import { NotUsedCard } from './NotUsedCard';
import { PathMark, pressable } from './PathMark';
import type { Answer, SendOutcome } from './source';
import type { ApprovalHold } from './useApprovalHold';
import { useGateDraft } from './gateDraft';
import { useDecline } from './useDecline';
import { turnedCard, useLatePress, type CardFacts } from './useLatePress';
import { useNextCard } from './useNextCard';
import { STANDING, useStandingPress } from './useStandingPress';
import { ELSE, questionChoices } from './questionChoices';
import { choiceValue, useChoices } from './useChoices';
import { useTextAtButton } from './textAtButton';
import { keyboardInUse, windowLeft } from './takesText';
import { FoldedCode, Prose } from './Reply';
import { saysWhy } from './whyRow';
import strings from './Conversation.strings.en.json';
import { gateRisk } from './gateRisk';
import { Late } from './Late';
import modeStrings from './ApprovalMode.strings.en.json';
import slimStrings from './slim/slim.strings.en.json';
import slim from './slim/slim.module.css';
import s from './Conversation.module.css';

/** What a card needs of a gate (ask/logic.ts Gate is assignable). */
export interface GateQuestionView { id: string; question: string; options: string[] }
/** One of a question's own choices: `input`, that the person's words go with it. */
export interface GateChoiceView { title: string; description: string; input: boolean }
export interface GateView {
  kind: 'confirm' | 'question';
  invalid?: true;
  blocked?: 'policy';
  risk: string;
  // confirm
  tool?: string;
  params?: Record<string, unknown> | null;
  detail?: string;
  /** The whole call written out by the agent, where no params are known (a Bot's own read). */
  text?: string;
  dirs?: string[];
  offerSession?: boolean;
  // question
  question?: string;
  options?: string[];
  /** The only answers the question takes. */
  choices?: GateChoiceView[];
  placeholder?: string;
  questions?: GateQuestionView[];
}
export type GateChoice = 'once' | 'session' | 'deny';
/** A decided card folded to one line (ask/conv.ts Decided is assignable). An answered question: `text` is its question, `answer` the
 *  listed option sent, `typed` an answer the person wrote (shown only as "your own answer", never its words), `more` how many further
 *  questions the card asked. A `deny` with `typed`: `text` is the person's reason, else what was refused. `notUsed`: an answer the agent did not take, the question (`text`) was already answered. */
export interface DecidedView { kind: 'once' | 'session' | 'deny' | 'answered' | 'declined' | 'elsewhere' | 'notUsed' | 'ended'; tool: string; text: string; answer?: string; typed?: true; more?: number }

type T = ReturnType<typeof useStrings<typeof strings>>;

/** "Allow everything in this chat…" on the card: the host's context (gateAllowAll.ts, shared with the terminal build). */
export { GateAllowAll } from './gateAllowAll';
/** The computer the card acts on, named in its heading: the host's context (gateComputer.ts, shared with the terminal build). */
export { GateComputer } from './gateComputer';
/** Who asks, by name: the host's context (gateAsker.ts, shared with the terminal build). */
export { GateAsker, type GateAskerView } from './gateAsker';

/** The card's frame and its parts, for the other cards an agent surface draws (a held-hooks notice). */
export function CardFrame({ label, children }: { label: string; children: ReactNode }) {
  return <section className={s.card} aria-label={label}>{children}</section>;
}
/** Lay out a card title and its actions. */
export function CardHead({ children }: { children: ReactNode }) {
  return <div className={s.cardHead}><h3 className={s.cardTitle}>{children}</h3></div>;
}
/** Keep card content aligned with the heading. */
export function CardBody({ children }: { children: ReactNode }) {
  return <div className={s.cardBody}>{children}</div>;
}

const FILE_TOOLS = /^(write_file|write_minified_file|edit_file|edit_minified_file|delete_file)$/;
function actionKey(tool: string): 'agent.act.bash' | 'agent.act.file' | 'agent.act.workflow' | 'agent.act.tool' {
  return tool === 'bash' ? 'agent.act.bash' : FILE_TOOLS.test(tool) ? 'agent.act.file' : tool === 'upsert_workflow' ? 'agent.act.workflow' : 'agent.act.tool';
}

/** A name as the save card shows it: one shown as written says why (codes for what can't be seen, nothing to see, an edge space,
 *  a quote mark). */
const ODD_KEY = { blank: 'agent.workflow.oddBlank', edge: 'agent.workflow.oddEdge', quote: 'agent.workflow.oddQuote' } as const;
function wfName(t: T, x: WfName): string {
  if (!x.odd) return x.text;
  return t(x.why ? ODD_KEY[x.why] : 'agent.workflow.odd', { text: x.text });
}

/** Whether the lines of a file are open: held by the card, so that a call that is read again leaves them as they are. `mode`: the rights
 *  the call gives the file, if it names any. */
type FileOpen = { open: boolean; turn: (open: boolean) => void; mode: unknown };

/** The changes to a file, or the whole text it gets: how many lines they are, and the lines themselves. A few lines stand open; more
 *  show once a person opens them, in a box that scrolls by itself (fileRoom.ts). `runs`: the file may run, or decide what runs
 *  (fileRuns.ts): a press that allows opens the lines first, once for each `text`. */
function FileLines({ lines, text, chars, left, runs, show, file, children }: { lines: string; text: string; chars: number; left: number; runs: boolean; show: 'agent.file.show' | 'agent.file.showAll'; file: FileOpen; children: ReactNode }) {
  const t = useStrings(strings);
  const { ref, reveal } = useFileRoom(file.open);
  const said = chars ? t('agent.file.chars', { lines, n: formatNumber(chars) }) : lines;
  const [seen, setSeen] = useState<string | null>(null);
  if (file.open && seen !== text) setSeen(text);
  const short = !isLong(text);
  useFoldReport(runs && !short && !file.open && seen !== text ? left : 0, () => { reveal(); file.turn(true); });
  return (
    <>
      {runs && left > 0 && <p className={s.cardWarn}>{t('agent.file.runs')}</p>}
      <div className={s.fileLines}>
        <span>{said}</span>
        {!short && <TextButton aria-expanded={file.open} onPress={() => { if (!file.open) reveal(); file.turn(!file.open); }}>{t(file.open ? 'agent.file.hide' : show)}</TextButton>}
      </div>
      {short && left > 0 && children}
      {!short && file.open && <div ref={ref}><ScrollRegion label={said} className={s.fileText}>{children}</ScrollRegion></div>}
    </>
  );
}

/** A path of the call, with its menu where the card knows the computer it is on. `can`: the call names no other computer, and the path
 *  is shown exactly. Its menu only looks: it answers nothing, and Y and N count on their own buttons alone. */
function GatePath({ text, can }: { text: string; can: boolean }) {
  const host = useLinkHost();
  return can && host?.runs && pressable(text) ? <PathMark target={text} exact /> : text;
}

function Part({ p, file, here, noHeader = false }: { p: InputPart; file: FileOpen; here: boolean; noHeader?: boolean }) {
  const t = useStrings(strings);
  switch (p.k) {
    case 'wfNote': return <p className={s.kv}>{t(`agent.workflow.${p.note}`)}</p>;
    case 'wfStep': return <p className={s.kvFlow}><span className={s.kvStep} translate="no">{t('agent.workflow.stepName', { n: p.n, id: wfName(t, p.id) })}</span><span className={s.kvText}>{t(`agent.workflow.step.${p.kind}`, { arg: p.arg })}</span></p>;
    case 'wfNext': {
      // The end and Otherwise are the model's flags (read from the saved id), never a match on shown text; an answer always reads as one.
      const to = p.end ? t('agent.workflow.end') : p.falls ? t('agent.workflow.falls') : p.n > 0 ? t('agent.workflow.stepName', { n: p.n, id: wfName(t, p.to) }) : wfName(t, p.to);
      const label = p.answer ? t(p.answer.odd ? 'agent.workflow.answerOdd' : 'agent.workflow.answer', { answer: wfName(t, p.answer) }) : t(p.otherwise ? 'agent.workflow.otherwise' : 'agent.workflow.next');
      // A condition is its own element with its own label, so no step name can read as one.
      const test = p.test.text && <span className={s.kvIf}><span className={s.kvIfName}>{t('agent.workflow.onlyIf')}</span> <code className={s.icode} translate="no">{wfName(t, p.test)}</code></span>;
      return <p className={s.kvFlow}><span className={s.kvStep}>{label}</span><span className={s.kvText}>{to}{test}</span></p>;
    }
    case 'wfMore': return <p className={s.kv}>{t('agent.workflow.more', { n: p.n })}</p>;
    case 'warn': return <p className={s.cardWarn}>{p.text}</p>;
    case 'once': return <><p className={s.kvFlow}><strong>{t('agent.once', { at: onceTime(p.due) })}</strong></p><p className={s.kv}>{t('agent.once.why')}</p></>;
    case 'path': return <p className={s.cardPath} translate="no"><bdi dir="ltr"><GatePath text={p.text} can={here && !p.marked} /></bdi></p>;
    // An approval command and any marked input stay whole here; a narrow card folds a long command by its drawn lines (LineFold).
    // The long text of a file is closed until it is opened, unless it is marked (folds.ts foldCounts: it never counts at Allow once).
    // Blank lines at its end are lines of the file; the last break is not.
    case 'code': {
      const closes = p.key === 'content' && !p.marked;
      const text = clean(p.src, undefined, { code: true }).text.replace(closes ? /\n$/ : /\n+$/, '');
      const code = <FoldedCode text={text} lang={p.tag} path={p.path} noHeader={noHeader} whole={p.wrap || p.marked || closes} />;
      const n = text === '' ? 0 : lineCount(text);
      return closes ? <FileLines lines={t('agent.file.lines', { n: formatNumber(n) })} text={text} chars={p.size ?? 0} left={n} runs={partRuns(p, file.mode)} show="agent.file.showAll" file={file}>{code}</FileLines> : code;
    }
    case 'kv': return <p className={s.kv}><span className={s.kvName}>{saysWhy(p.name) ? t('agent.row.why') : p.name}</span><span className={s.kvValue} translate="no">{p.value}</span></p>;
    case 'rich': return <Prose text={p.text} />;
    case 'diff': {
      const text = p.parts.rows.map((r) => (r.t === '=' ? ' ' : r.t) + ' ' + r.s).join('\n');
      if (p.key === 'edit' && !p.marked) return <FileLines lines={t('agent.file.changed', { added: formatNumber(p.parts.added), removed: formatNumber(p.parts.removed) })} text={text} chars={p.size ?? 0} left={p.parts.added + p.parts.removed} runs={partRuns(p, file.mode)} show="agent.file.show" file={file}><FoldedCode text={text} lang="diff" path={p.path} whole /></FileLines>;
      return (
        <>
          <FoldedCode text={text} lang="diff" path={p.path} whole={p.marked} />
          {p.cut > 0 && <p className={s.kv}>{t('agent.cutMore', { n: p.cut })}</p>}
        </>
      );
    }
  }
}

function Unknown({ onCheck, checkUnavailable, onDismiss, t }: { onCheck: () => void; checkUnavailable?: string; onDismiss?: () => void; t: T }) {
  return (
    <div className={s.recovery}>
      <span>{t('agent.decisionUnknown')}</span>
      <Button size="sm" variant="ghost" isDisabled={!!checkUnavailable} onPress={onCheck}>{t('agent.checkAgain')}</Button>
      {checkUnavailable && <span>{checkUnavailable}</span>}
      {onDismiss && <Button size="sm" variant="ghost" onPress={onDismiss}>{t('agent.dismissDecision')}</Button>}
    </div>
  );
}

const LOST = { once: 'agent.lost.allow', session: 'agent.lost.allow', deny: 'agent.lost.deny' } as const;
/** The answer was lost and the gate no longer waits: nothing says what happened, so only a read or Stop tracking. */
function Lost({ question, sent, onCheck, checkUnavailable, onDismiss, t }: { question: boolean; sent?: GateChoice; onCheck: () => void; checkUnavailable?: string; onDismiss?: () => void; t: T }) {
  return (
    <>
      <p className={s.cardUnknown}>{t(question ? 'agent.lost.answer' : sent ? LOST[sent] : 'agent.lost.decision')}</p>
      <div className={s.cardActions}>
        <Button variant="secondary" isDisabled={!!checkUnavailable} onPress={onCheck}>{t('agent.checkAgain')}</Button>
        {onDismiss && <TextButton onPress={onDismiss}>{t('agent.dismissDecision')}</TextButton>}
      </div>
      {checkUnavailable && <p className={s.cardUnknown}>{checkUnavailable}</p>}
    </>
  );
}

/** No answer from here at all: who can give it, and what the person still can do (stop the reply, only where a Stop is drawn). */
function OnlyStarter({ canStop, t }: { canStop?: boolean; t: T }) {
  return <p className={s.cardUnknown}>{t(canStop ? 'agent.onlyStarter' : 'agent.onlyStarterNoStop')}</p>;
}

/** What the card says above its choices while it does not hold the whole call, and what the host offers for the rest (read it
 *  again, open the conversation it is in). `cut`: what the card shows is a part of the call and the rest is not on its way, so
 *  none of it is folded: "Show all" would promise more than there is. */
export interface GatePart { text: string; cut?: true; ways?: readonly { label: string; onPress: () => void }[] }

export interface CardProps {
  /** Decision the agent needs before continuing. */
  gate: GateView;
  /** Which request this is, the same however often its card is built anew: shown again it is not the next one (useNextCard). Absent:
   *  every new card counts as another request. */
  request?: string;
  /** A decision is in progress. */
  pending: boolean;
  /** The last decision has no confirmed result. */
  unknown: boolean;
  /** Reported by the agent before its answerable identity: shown, not answerable yet. */
  addressing?: boolean;
  /** A helper's gate, answered here like the main agent's: `name` says who asked, or what it was asked to do ('' when unknown). */
  helper?: false | { name: string };
  /** With `unknown`: the gate no longer waits and no evidence settled the decision: the answer was lost. */
  gone?: boolean;
  /** The decision this page sent, for the lost-answer words. */
  sent?: GateChoice;
  /** No decision can go yet: one is waiting for the other tabs (claiming), or earlier decisions still settle (full). */
  held?: 'claiming' | 'full' | null;
  /** The words for why this source cannot decide (read-only, a missing lease): the buttons wait and the line says why. */
  unavailable?: string;
  /** `unavailable` is over in a moment as a rule (the conversation is being read): its line comes only when it lasts. */
  passing?: boolean;
  /** With `unavailable`, in a Strict chat whose approvals this page does not hold: these words in its place, and the way to get them
   *  (useApprovalHold). */
  hold?: ApprovalHold;
  /** An approval whose call is not all on the card (its whole text is still being read, or could not be): the choices that allow
   *  wait, Deny answers at once. */
  part?: GatePart;
  /** The host draws a Stop for this turn beside the card: only then the card says the reply can be stopped instead. */
  canStop?: boolean;
  /** The host's words for what else waits for this decision (the Bots page: a message the Bot reads after it), beside the card's
   *  first line while the card can be answered. Absent: nothing more is said. */
  waits?: string;
  /** Counted up each time the person asks to go to the card (the host's Show): in a terminal the card then takes the keyboard, on
   *  its answer field or itself, never on a choice. In a browser the host does that with focusCard. */
  asked?: number;
  /** Which of several waiting requests this card is, and the ways to the others: for a host that names nobody (GateAsker has its own). */
  place?: NonNullable<GateAskerView['place']>;
  /** The person is typing in the composer: the card does not take focus. */
  typing: boolean;
  /** Send the selected permission decision. */
  onDecide: (c: GateChoice, reason?: string) => void;
  /** Send an answer to the agent. */
  onAnswer: (v: Answer) => void;
  /** The agent did not take this answer, the question was already answered: the card keeps the words the person typed until they
   *  close it (NotUsedCard), and nothing on it answers any more. For a host that holds one question; SessionView draws it by itself. */
  notUsed?: { answer: Answer; onClose: () => void };
  /** Decline the request. */
  onDecline?: (text: string) => void | Promise<SendOutcome>;
  /** The last attempt to decline did not succeed. */
  declineRefused?: boolean;
  /** The agent refused the last answer and still waits for one: its reason, '' when it gave none. */
  answerRefused?: string;
  /** Read the latest result of the outstanding operation. */
  onCheck: () => void;
  /** Why Check again cannot run (the source refuses the check): the control is disabled and the line says why. */
  checkUnavailable?: string;
  /** The person gives up on a decision no read could settle: the card is answerable again, nothing is sent. Only an
   *  active source offers it; without it the card has no Dismiss. The card asks the kit Stop question first (a
   *  warned Stop tracking), and runs it only on the yes. */
  onDismiss?: () => void;
  /** The attempt onDismiss frees (a primitive identity, e.g. its key and tok): the question belongs to it and is dropped
   *  when another attempt takes the card (kit/states/stopQuestion.ts). */
  dismissAttempt?: unknown;
}

/** The open gate's card, or what is left of a question that was already answered: the words typed for it. */
export function GateCard(p: CardProps) {
  return p.notUsed ? <NotUsedCard typed={typedAnswers(p.gate, p.notUsed.answer)} typing={p.typing} onClose={p.notUsed.onClose} /> : <OpenCard {...p} />;
}

function OpenCard(p: CardProps) {
  const t = useStrings(strings);
  const ref = useRef<HTMLElement>(null);
  const narrow = useContainerNarrow(600, ref);
  const facts = useRef<CardFacts>({ request: p.request, open: false, answered: false });
  useLatePress(ref, facts);
  // A press on a card that has just taken the place of an answered one counts for nothing yet, and is said.
  const [tooSoon, setTooSoon] = useState(false);
  const can = !p.addressing && !p.held && !p.pending && !p.unknown && !p.unavailable && !p.gate.invalid && p.gate.blocked !== 'policy';
  useNextCard(ref, can, facts, () => setTooSoon(true));
  /** An answer goes from this card: the next one follows it, and "too soon" is over. */
  const answered = () => { facts.current.answered = true; setTooSoon(false); };
  const first = useRef(true);
  useEffect(() => {
    // Arrival: focus moves to the card (the shared rule: its answer field, else the card itself, never a button) unless the
    // person is typing. While the window is in the background it is always the card itself: the browser gives focus back
    // there on return.
    if (!first.current) return;
    first.current = false;
    if (p.typing || !ref.current || keyboardInUse(ref.current)) return;
    focusCard(ref.current, windowLeft() ? 'card' : 'field');
  }, [p.typing]);
  const kt = useStrings(kitStrings);
  const blocked = p.gate.blocked === 'policy' || p.gate.invalid;
  const busy = p.pending || p.unknown;
  const idle = !p.addressing && !p.held && !busy && !blocked;
  const hold = p.unavailable && idle ? p.hold : undefined;
  // Take over goes once the page holds the approvals: the keyboard it had stays on this card, never on a choice.
  const holding = !!hold;
  const held = useRef(false);
  useEffect(() => {
    if (held.current && !holding && ref.current && (document.activeElement === null || document.activeElement === document.body)) focusCard(ref.current, 'card');
    held.current = holding;
  }, [holding]);
  // Stop tracking is a warned question, bound to the attempt the card was drawn for (dismissAttempt).
  const stop = useStopQuestion(p.dismissAttempt, !!p.onDismiss);
  const dismiss = p.onDismiss, decline = p.onDecline;
  const asked = {
    ...p,
    onDismiss: dismiss ? () => stop.ask(dismiss) : undefined,
    onDecide: (...said: Parameters<CardProps['onDecide']>) => { answered(); p.onDecide(...said); },
    onAnswer: (v: Answer) => { answered(); p.onAnswer(v); },
    onDecline: decline ? (text: string) => { answered(); return decline(text); } : undefined,
  };
  // Not answerable yet: the buttons wait (as for a decision on its way) and a line says why. `unavailable` (the source
  // cannot decide) disables the controls without a spinner: nothing is on its way.
  const q = p.addressing || p.held ? { ...asked, pending: true } : asked;
  const confirm = p.gate.kind === 'confirm';
  // While a question can be answered: an Enter or Space that ends text typed at its buttons presses none of them.
  const typed = useTextAtButton();
  const asker = useContext(GateAsker);
  // A card that names who asks says so in its heading; its first line is left for what else there is to say.
  const place = asker ? asker.place : p.place;
  const waits = p.waits && idle ? p.waits : null;
  return (
    <>
    {/* Letters typed while the card itself has the keyboard do nothing. */}
    {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
    <section ref={ref} className={s.card} aria-label={confirm ? t('agent.needsApproval') : t('agent.needsAnswer')} data-ask-gate onKeyDown={swallowTyping} {...(!confirm && idle && !p.unavailable ? typed.handlers : {})}>
      {asker || place ? (place || waits || p.helper) && (
        <div className={s.askTop}>
          {place && <GatePlace place={place} />}
          {(waits || p.helper) && <span className={s.needsYou}>{waits ?? t('agent.helperGate')}</span>}
        </div>
      ) : (
        <span className={s.needsYou} data-gate-says={p.helper || waits ? '' : 'plain'}>
          {t(p.helper ? 'agent.helperGate' : 'agent.needsYou')}
          {waits && <span className={s.waits}>{waits}</span>}
        </span>
      )}
      {confirm ? <Approval {...q} blocked={!!blocked} narrow={narrow} tooSoon={tooSoon} t={t} /> : <Question {...q} blocked={!!blocked} t={t} />}
      {!confirm && tooSoon && idle && !p.unavailable && <p role="status" className={s.cardUnknown}>{t('agent.pressEarly')}</p>}
      {!confirm && typed.refused && idle && !p.unavailable && <p role="status" className={s.cardUnknown}>{t('agent.gateArming')}</p>}
      {/* `data-gate-besides`: what the card says besides its answers, over them in the dock (GateDock.module.css). */}
      {p.addressing && !blocked && <p className={s.cardUnknown} data-gate-besides="">{t('agent.gateAddressing')}</p>}
      {!p.addressing && p.held === 'full' && !blocked && <p className={s.cardUnknown} data-gate-besides="">{t('agent.gateHeldFull')}</p>}
      {hold ? (
        <div className={`${s.recovery} ${s.holdRow}`} role="status" data-gate-besides="">
          <span>{hold.text}</span>
          {hold.take && <Button size="sm" variant="secondary" busy={hold.take.busy} onPress={hold.take.onPress}>{hold.take.label}</Button>}
        </div>
      ) : p.unavailable && idle && (p.passing
        ? <Late><p className={s.cardUnknown} data-gate-besides="">{p.unavailable}</p></Late>
        : <p className={s.cardUnknown} data-gate-besides="">{p.unavailable}</p>)}
    </section>
    <ConfirmDialog
      isOpen={stop.open}
      onOpenChange={(o) => !o && stop.close()}
      title={kt('held.dismissTitle')}
      body={kt('held.dismissBody')}
      confirmLabel={kt('held.dismissGo')}
      onConfirm={stop.confirm}
    />
    </>
  );
}

/** Which of several requests this is, and the ways to the others: one card at a time, never a stack. */
export function GatePlace({ place }: { place: NonNullable<GateAskerView['place']> }) {
  const t = useStrings(strings);
  const at = useRef<HTMLSpanElement>(null);
  return (
    <span ref={at} className={s.askPlace}>
      <IconButton size="sm" icon="chevron-left" label={t('agent.asker.previous')} onPress={() => { turnedCard(at.current); place.onPrevious(); }} />
      <span role="status" /* reason: which request the card now shows, said when the arrows or an answer change it */>{t('agent.asker.place', { n: formatNumber(place.n), of: formatNumber(place.of) })}</span>
      <IconButton size="sm" icon="chevron-right" label={t('agent.asker.next')} onPress={() => { turnedCard(at.current); place.onNext(); }} />
    </span>
  );
}

/** A name the host gives, as the card shows it: keys hidden, cleaned, on one line. */
const askerName = (raw: string): string => clean(scrubSecrets(raw), 80).text.replace(/\s+/g, ' ').trim();

const WANTS = { 'agent.act.bash': 'agent.asker.bash', 'agent.act.file': 'agent.asker.file', 'agent.act.workflow': 'agent.asker.workflow', 'agent.act.tool': 'agent.asker.tool' } as const;

/** The task a named asker asks for. */
function AskedFor({ asker, t }: { asker: GateAskerView; t: T }) {
  const task = askerName(asker.task ?? '');
  return task ? <p className={s.cardUnknown}>{t('agent.asker.task', { task })}</p> : null;
}

/** "Why am I asked?": closed by default, so the card reads who, what, the call, the choices. Open, it says so on the card
 *  (`data-why-open`): the card's lower edge depends on it (a Bot's pane.module.css). */
function WhyAsked({ asker, covers, t }: { asker: GateAskerView; covers: string; t: T }) {
  const press = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const card = press.current?.closest('[data-ask-gate]');
    card?.toggleAttribute('data-why-open', open);
    return () => card?.removeAttribute('data-why-open');
  }, [open]);
  return (
    <Disclosure title={t('agent.asker.why')} heading={false} className={s.askWhy} triggerRef={press} onExpandedChange={setOpen}>
      {asker.why && <p className={s.scope}>{asker.why}</p>}
      <p className={s.scope}>{covers}</p>
    </Disclosure>
  );
}

/** Who asked, for a helper's gate. */
function AskedBy({ helper, t }: { helper: CardProps['helper']; t: T }) {
  if (!helper) return null;
  const name = clean(scrubSecrets(helper.name), 80).text.trim();
  return <p className={s.cardUnknown}>{name ? t('agent.helperAsked', { name }) : t('agent.helperAskedAnon')}</p>;
}

function Approval({ gate, pending, unknown, gone, sent, helper, unavailable, part, onDecide, onCheck, checkUnavailable, onDismiss, canStop, blocked, narrow, tooSoon, t }: CardProps & { blocked: boolean; narrow: boolean; tooSoon: boolean; t: T }) {
  const [reasonOpen, setReasonOpen] = useGateDraft('reasonOpen', false);
  const [reason, setReason] = useGateDraft('reason', '');
  // Everything but Allow once and Deny stands behind one arrow; a card that comes back with a reason written shows it.
  const [more, setMore] = useGateDraft('more', false);
  const sl = useStrings(slimStrings);
  const [fileOpen, setFileOpen] = useGateDraft('fileOpen', false);
  const file: FileOpen = { open: fileOpen, turn: setFileOpen, mode: gate.params?.mode };
  // The choice this card sent: while it is on its way that button is the busy one (it keeps focus), the others wait disabled.
  const [pressed, setPressed] = useState<GateChoice | null>(null);
  const decide = (c: GateChoice) => { setPressed(c); setEarly(false); if (c === 'deny') onDecide(c, reason.trim() || undefined); else onDecide(c); };
  const busyOn = (c: GateChoice) => pending && (pressed ?? 'once') === c;
  const tool = gate.tool ?? '';
  // `ts`: a translation call the literal ratchet reads, so a label made only of its keys needs no `literal`.
  const ts = useStrings(modeStrings);
  const offer = useContext(GateAllowAll);
  const allowAll = typeof offer === 'function' ? offer : offer?.onPress ?? null;
  const hostOffer = offer !== null && typeof offer === 'object';
  const allowAllLabel = hostOffer ? offer.label : ts('am.card.all');
  const covers = t(gate.offerSession || (hostOffer && !helper) ? 'agent.coversSession' : 'agent.coversCall');
  const on = useContext(GateComputer);
  const asker = useContext(GateAsker);
  const act = actionKey(tool);
  // The tool's own name, for a tool the card has no words for, and in what "for this session" covers (the agent keeps that
  // rule by tool name; by tool and action for the exec_ tools).
  const toolName = clean(scrubSecrets(tool), 60).text.trim();
  const riskWords = gateRisk(gate.risk, ts);
  // The folder line and the folders granted: keys hidden as the card's own parts do, then as written on one line (asLine): the command
  // runs in that folder, so it is approved as written too.
  const cwd = gate.params && typeof gate.params.cwd === 'string' && gate.params.cwd ? asLine(gate.params.cwd, 600) : null;
  // The folder shows once: on its line, never again as a "cwd" row.
  const { why, parts } = liftWhy(gateInput({ tool, params: gate.params, detail: gate.detail, text: gate.text }).filter((x) => !(cwd && x.k === 'kv' && x.name === 'cwd')), gate.params);
  // Without a reason the card says so, with the program where one name says it all. Not where words of its own came with the call (`rich`),
  // and not for a call read as a text alone, which may have had a reason.
  const command = !why && !parts.some((x) => x.k === 'rich') && tool === 'bash' && typeof gate.params?.command === 'string' && !whyOf(gate.params) ? gate.params.command : null;
  const program = command === null ? '' : programOf(command);
  const dir = cwd ? cwd.text : '';
  // A call that names a computer may mean another one than the chat's: its paths stay text.
  const here = !gate.params?.computer;
  const dirs = (gate.dirs ?? []).map((d) => ({ raw: d, ...asLine(d, 300) }));
  // A command or path holding what a screen would hide or change shows as written, with marks: the card says so,
  // and Allow waits for the person to say they read that text. Y does not allow before that; Deny is always open. The tick holds for
  // the text it was given on: new text under the same card needs a new one. A blind part (marked, and still not shown exactly) cannot
  // be allowed here at all.
  const asShown = [...parts.flatMap((x) => ((x.k === 'code' || x.k === 'path' || x.k === 'kv' || x.k === 'diff' || x.k === 'wfMore') && x.marked ? [x] : [])), ...(cwd?.marked ? [cwd] : []), ...dirs.filter((d) => d.marked)];
  const marked = asShown.length > 0, blind = asShown.some((x) => !!x.blind);
  // Shown only because it is long (gateBounds.test.tsx): the card says that instead of naming hidden characters.
  const onlyLong = marked && asShown.every((x) => 'long' in x && !!x.long);
  // Signed on everything the card shows of the call, marked or not: no shown part can change under a tick.
  const sig = JSON.stringify([tool, gate.risk, !!gate.offerSession, !!helper, why, parts, dir, dirs.map((d) => d.text)]);
  const [seenSig, setSeenSig] = useState<string | null>(null);
  const allowShut = !!part || blind || (marked && seenSig !== sig);
  const busy = pending || unknown || !!unavailable;
  // Only where this approval offers it, a helper's too: the agent then allows it in the whole chat, as the line beside it says.
  const session = gate.offerSession;
  const rootRef = useRef<HTMLDivElement>(null);
  // The buttons marked data-allows take a pointer only once they have stood still for a moment; Deny and the keys always do.
  // A press before that is said.
  const [early, setEarly] = useState(false);
  useStandingPress(rootRef, () => setEarly(true));
  // While a command is folded, the first press on a choice that allows opens it; only the next one allows, and not one that was
  // already on its way (a second tap, a key pressed twice).
  const folds = useFolds();
  const openedAt = useRef(Number.NEGATIVE_INFINITY);
  const [openedSig, setOpenedSig] = useState<string | null>(null);
  // The end of the call comes into view with that first press, and a press while it is out of sight, folded before or not, goes there
  // instead of allowing (gateEnd.ts). A file's text that stays folded is not all shown: then nothing is said.
  const opened = openedSig === sig && folds.left === 0;
  useLayoutEffect(() => { if (opened) gateToEnd(rootRef.current); }, [opened, early]);
  const allowing = (go: () => void) => {
    if (folds.left > 0) {
      openedAt.current = performance.now();
      setOpenedSig(sig);
      folds.openAll();
    } else if (gateToEnd(rootRef.current)) {
      openedAt.current = performance.now();
      if (parts.every((x) => (x.k !== 'code' && x.k !== 'diff') || foldCounts(x) || partRuns(x, file.mode))) setOpenedSig(sig);
    } else if (performance.now() - openedAt.current >= STANDING.ms) go();
  };
  // A command shows its first lines and Show all with their number (LineFold); on a narrow card a call told in words does too. Text shown
  // as written (`marked`) stays whole, and so does a part of a command.
  const lineFolds = (x: InputPart): boolean => !part?.cut && ((x.k === 'code' && !!x.wrap && !x.marked) || (narrow && x.k === 'rich'));
  // A file that may run says its number of lines, and why they are asked for, in its own row, and so does a folded command; on a narrow
  // card every folded block does, right above the buttons. Never a second time here.
  const counted = parts.filter((x) => x.k === 'code' && foldCounts(x));
  const fileAsks = parts.some((x) => partRuns(x, file.mode)) || (counted.length > 0 && counted.every(lineFolds));
  const foldLine = allowShut || ((fileAsks || narrow) && folds.left > 0) ? null : folds.left > 0 ? t('agent.linesLeft', { n: folds.left }) : openedSig === sig && !pending ? t('agent.openedAll') : null;
  // Add a reason removes the button that had focus: the new field takes it, so the keyboard does not fall back to the page. A card
  // that comes back with its field open takes nothing: the person may be writing a message.
  const reasonAsked = useRef(false);
  useEffect(() => {
    if (!reasonOpen || !reasonAsked.current) return;
    reasonAsked.current = false;
    rootRef.current?.querySelector('textarea')?.focus({ preventScroll: true });
  }, [reasonOpen]);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (busy || blocked || e.defaultPrevented || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
    // Y and N are bare keys: a browser or app shortcut (Ctrl, Alt, Meta), a held key and an IME composition never decide.
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    // Only on the two buttons that name them: never on Copy, a link, the tick or Add a reason, which are no choice.
    if (!(e.target as Element).closest('[aria-keyshortcuts="Y"], [aria-keyshortcuts="N"]')) return;
    // `g n` goes to Notifications from here too, and never denies: the letter after `g` is the jump's, whatever it is.
    if (jumpTakes(e.key)) return;
    if (e.key === 'y' || e.key === 'Y') { e.preventDefault(); if (!allowShut) allowing(() => decide('once')); }
    else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); decide('deny'); }
  };
  return (
    // The card's own keys (Y, N) while focus is on Allow once or Deny.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div ref={rootRef} onKeyDown={onKey}>
      <div className={`${s.cardHead} ${slim.gateHead}`} data-asker="">
        <Lamp state="needs" size={12} />
        {/* What and where, in one line. */}
        <h3 className={s.cardTitle}>{asker ? t(tool ? WANTS[act] : 'agent.asker.any', { who: askerName(asker.name) }) : on ? sl('gate.what', { what: t(act), computer: on }) : `${t(act)}?`}</h3>
        {act === 'agent.act.tool' && toolName && <span className={s.cardAct} translate="no">{toolName}</span>}
        {riskWords && <Tag tone="warn">{riskWords}</Tag>}
      </div>
      {asker && <AskedFor asker={asker} t={t} />}
      <AskedBy helper={helper} t={t} />
      <div className={s.cardBody}>
        {marked && <p className={s.cardWarn}>{t(blind ? (onlyLong ? 'agent.longBlind' : 'agent.asWrittenBlind') : onlyLong ? 'agent.longShown' : 'agent.asWritten')}</p>}
        {why ? <p className={s.cardWhy} dir="auto">{t('agent.itsReason', { why })}</p>
          : command !== null && <p className={s.cardWhy}>{program ? t('agent.noReasonRuns', { program }) : t('agent.noReason')}</p>}
        {/* What counts at Allow once: foldCounts. */}
        {parts.map((x, i) => (
          <FoldsContext.Provider key={foldKey(x, i)} value={foldCounts(x) || partRuns(x, file.mode) ? folds.put : null}>
            {lineFolds(x)
              ? <LineFold code={x.k === 'code'}><Part p={x} file={file} here={here} noHeader /></LineFold>
              : <Part p={x} file={file} here={here} />}
          </FoldsContext.Provider>
        ))}
        {dir && <p className={s.cardDir}>{t('agent.inFolder', { dir })}</p>}
        {gate.dirs && gate.dirs.length > 0 && (
          <ul className={s.chips} aria-label={t('agent.folders')}>
            {dirs.map((d) => <li key={d.raw} className={s.pathChip} translate="no"><GatePath text={d.text} can={here && !d.marked} /></li>)}
          </ul>
        )}
      </div>
      {/* A lost answer stays in front: a gate this Hub cannot decide now still owes the person what happened to the earlier decision. */}
      {unknown && gone ? <Lost question={false} sent={sent} onCheck={onCheck} checkUnavailable={checkUnavailable} onDismiss={onDismiss} t={t} /> : blocked ? <OnlyStarter canStop={canStop} t={t} /> : unknown ? <Unknown onCheck={onCheck} checkUnavailable={checkUnavailable} onDismiss={onDismiss} t={t} /> : (
        <>
          {part && (
            <div className={`${s.recovery} ${s.partRow}`} role="status" /* reason: why Allow once waits, said again when that changes; the card's focus stays where it is */>
              <span>{part.text}</span>
              {part.ways?.map((w) => <TextButton literal key={w.label} onPress={w.onPress}>{w.label}</TextButton>)}
            </div>
          )}
          {marked && !blind && !part && <Checkbox label={t(onlyLong ? 'agent.longSeen' : 'agent.asWrittenSeen')} isSelected={seenSig === sig} onChange={(v) => setSeenSig(v ? sig : null)} isDisabled={busy} />}
          {/* Keep both messages above the buttons so they do not lift the buttons under a finger. */}
          {(early || tooSoon) && !busy && <p className={s.foldLine} role="status" /* reason: a press that did not count is said; the keyboard stays where it is */>{t('agent.pressEarly')}</p>}
          {foldLine && <p className={s.foldLine} role="status" /* reason: what the last press did instead of allowing, said as its words change; the keyboard stays on the button */>{foldLine}</p>}
          {/* One row answers this call: Allow once, Deny. Everything wider or slower stands behind the one arrow. */}
          <div className={slim.gateRow} data-gate-row="">
            <Tooltip content={t('agent.coversCall')}>
              <Button variant="primary" {...(narrow && { chip: false })} shortcut={narrow ? undefined : 'Y'} aria-keyshortcuts="Y" data-allows=""
                busy={busyOn('once')} isDisabled={busy || allowShut} onPress={() => allowing(() => decide('once'))}>{t('agent.allowOnce')}</Button>
            </Tooltip>
            <Button variant="secondary" {...(narrow && { chip: false })} shortcut={narrow ? undefined : 'N'} aria-keyshortcuts="N"
              busy={busyOn('deny')} isDisabled={busy} onPress={() => decide('deny')}>{t('agent.deny')}</Button>
            <Button variant="ghost" icon={more ? 'chevron-up' : 'chevron-down'} aria-label={sl(more ? 'gate.less' : 'gate.more')} onPress={() => setMore(!more)}>{sl(more ? 'gate.lessWord' : 'gate.moreWord')}</Button>
          </div>
          {more && (
            <div className={slim.gateMore}>
              {session && (
                <div className={slim.gateWide}>
                  <Button variant="secondary" data-allows="" busy={busyOn('session')} isDisabled={busy || allowShut} onPress={() => allowing(() => decide('session'))}>{t('agent.allowSession')}</Button>
                  <p className={s.scope}>
                    {tool === 'bash' ? ts('am.card.session.bash') : ts(tool.startsWith('exec_') ? 'am.card.session.action' : 'am.card.session.tool', { tool: toolName })}
                    {helper ? ` ${t('agent.helperSession')}` : null}
                  </p>
                </div>
              )}
              {/* The widest choice only asks: the host's confirm or its setting names what it covers, and only that sends. It
                  waits for the "I read this text" tick as Allow once does, since it would allow this very call. */}
              {allowAll && !helper && <TextButton className={slim.gateAll} data-allows="" isDisabled={busy || allowShut} onPress={() => allowing(allowAll)}>{allowAllLabel}</TextButton>}
              {reasonOpen
                ? <TextField label={t('agent.reason')} multiline rows={2} maxLength={500} value={reason} onChange={setReason} isDisabled={busy} />
                : <TextButton isDisabled={busy} onPress={() => { reasonAsked.current = true; setReasonOpen(true); }}>{t('agent.addReason')}</TextButton>}
            </div>
          )}
          {asker && <WhyAsked asker={asker} covers={covers} t={t} />}
        </>
      )}
    </div>
  );
}

// A radio's value names the choice without ever equalling another (questionChoices.ts). The picks and typed texts are Maps
// keyed by question id: a question id is any string, `constructor` included, and a plain object would answer it from its prototype.
function Question({ gate, pending, unknown, gone, helper, unavailable, onAnswer, answerRefused, onDecline, declineRefused, onCheck, checkUnavailable, onDismiss, canStop, blocked, t }: CardProps & { blocked: boolean; t: T }) {
  const kt = useStrings(kitStrings);
  const asker = useContext(GateAsker);
  const attempt = useDecline(unknown);
  const { comment, setComment } = attempt;
  const declining = comment !== null && (!!onDecline || pending || unknown || attempt.outcome === 'sending');
  const commentRef = useRef<HTMLTextAreaElement>(null);
  const { opened } = attempt;
  useEffect(() => {
    if (!declining || !opened.current) return;
    opened.current = false;
    commentRef.current?.focus();
  }, [declining, opened]);
  const groups = gate.questions && gate.questions.length
    ? gate.questions.map((q) => ({ id: q.id, text: q.question, options: q.options }))
    : [{ id: '', text: gate.question ?? '', options: gate.options ?? [] }];
  const [picked, setPicked] = useGateDraft<ReadonlyMap<string, string>>('picked', new Map());
  const [other, setOther] = useGateDraft<ReadonlyMap<string, string>>('other', new Map());
  const put = (m: ReadonlyMap<string, string>, id: string, v: string): ReadonlyMap<string, string> => new Map(m).set(id, v);
  // The answer is what the card shows: the text field while it is shown (Something else picked, or no options), else the picked option.
  // Text typed under Something else and left behind by a later pick is hidden, so it is never sent.
  const value = (g: { id: string; options: string[] }): string => {
    const v = picked.get(g.id);
    if (g.options.length === 0 || v === ELSE) return (other.get(g.id) ?? '').trim();
    return v?.startsWith('o') ? v.slice(1) : '';
  };
  // A question that takes only its own choices has no Something else: the agent refuses any other answer.
  const own = gate.choices ?? null;
  const chosen = useChoices(own ?? []);
  const ready = own ? chosen.answer !== null : groups.every((g) => value(g));
  const inlineSend = !own && !declining && !blocked && !unknown && !onDecline && groups.length === 1 && groups[0]?.options.length === 0;
  const busy = pending || unknown || !!unavailable || attempt.outcome === 'sending';
  const why = clean(scrubSecrets(answerRefused ?? ''), 300).text.trim();
  const refusal = answerRefused !== undefined && !declining && !unknown && !pending && <p role="status" className={s.answerRefused}>{why ? t('agent.answerRefusedWhy', { why }) : t('agent.answerRefused')}</p>;
  const decline = () => {
    if (busy || blocked || !declining) return;
    if (onDecline) void attempt.send(onDecline);
  };
  const send = () => {
    if (!ready || busy) return;
    if (chosen.answer) onAnswer(chosen.answer);
    else if (groups.length === 1 && !groups[0]?.id) onAnswer(value(groups[0] as { id: string; options: string[] }));
    else onAnswer(Object.fromEntries(groups.map((g) => [g.id, value(g)])));
  };
  return (
    <div>
      <div className={s.cardHead}><h3 className={s.cardTitle}>{asker ? t('agent.asker.question', { who: askerName(asker.name) }) : t('agent.questionTitle')}</h3></div>
      {asker && <AskedFor asker={asker} t={t} />}
      <AskedBy helper={helper} t={t} />
      <div className={s.cardBody}>
        {groups.map((g, gi) => (
          <div key={g.id || gi} className={s.qGroup}>
            <Prose text={(groups.length > 1 ? `${gi + 1}. ` : '') + clean(scrubSecrets(g.text), 4000).text} />
            {!declining && own && gi === 0 && (
              <RadioGroup
                label={t('agent.questionTitle')}
                className={s.qRadios}
                isDisabled={busy || blocked}
                value={chosen.value}
                onChange={chosen.pick}
                options={own.map((c, i) => ({
                  value: choiceValue(i),
                  label: clean(scrubSecrets(c.title), 300).text,
                  description: clean(scrubSecrets(c.description), 600).text.trim() || undefined,
                  reveal: c.input ? <TextField label={t('agent.somethingElseField')} multiline rows={3} value={chosen.text} onChange={chosen.setText} isDisabled={busy || blocked} /> : undefined,
                }))}
              />
            )}
            {!declining && !own && g.options.length > 0 && (
              <RadioGroup
                label={groups.length > 1 ? t('agent.questionN', { n: gi + 1 }) : t('agent.questionTitle')}
                className={s.qRadios}
                isDisabled={busy || blocked}
                value={picked.get(g.id)}
                onChange={(v: string) => setPicked((m) => put(m, g.id, v))}
                options={questionChoices(g.options, (o) => clean(scrubSecrets(o), 300).text, t('agent.somethingElse'))}
              />
            )}
            {!declining && !own && (g.options.length === 0 || picked.get(g.id) === ELSE) && (
              <TextField suffix={inlineSend ? <IconButton icon="arrow-up" label={t('agent.sendAnswer')} busy={pending} isDisabled={!ready || busy} onPress={send} /> : undefined} label={groups.length > 1 ? t('agent.somethingElseFieldN', { n: gi + 1 }) : t('agent.somethingElseField')} placeholder={gate.placeholder ? clean(scrubSecrets(gate.placeholder), 200).text : undefined} value={other.get(g.id) ?? ''} onChange={(v) => setOther((m) => put(m, g.id, v))} isDisabled={busy || blocked} />
            )}
          </div>
        ))}
        {declining && <TextField label={t('agent.comment')} multiline rows={2} maxLength={500} value={comment} onChange={setComment} isDisabled={busy || blocked} inputRef={commentRef} />}
      </div>
      {(declineRefused || attempt.outcome === 'refused') && !unknown && !pending && <p role="status" className={s.cardUnknown}>{t('agent.declineRefused')}</p>}
      {refusal}
      {unknown && gone ? <Lost question onCheck={onCheck} checkUnavailable={checkUnavailable} onDismiss={onDismiss} t={t} /> : blocked ? <OnlyStarter canStop={canStop} t={t} /> : unknown ? <Unknown onCheck={onCheck} checkUnavailable={checkUnavailable} onDismiss={onDismiss} t={t} /> : (
        !inlineSend && <div className={s.cardActions} data-gate-answers="">
          {onDecline && <Button chip={false} isDisabled={busy} onPress={attempt.toggle}>{kt(declining ? 'action.back' : 'action.cancel')}</Button>}
          {declining ? <Button variant="primary" busy={pending || attempt.outcome === 'sending'} isDisabled={busy} onPress={decline}>{t('agent.decline')}</Button>
            : <Button variant="primary" busy={pending} isDisabled={!ready || busy} onPress={send}>{t('agent.sendAnswer')}</Button>}
        </div>
      )}
    </div>
  );
}

const D_ICON = { once: 'check', session: 'check', deny: 'x', answered: 'arrow-right', declined: 'x', elsewhere: 'arrow-right', notUsed: 'x', ended: 'x' } as const;
/** A decided card, folded to one muted line. `next`: what happens now, in the host's words, at its end. */
export function DecidedLine({ d, next }: { d: DecidedView; next?: string }) {
  const t = useStrings(strings);
  const act = d.tool ? t(actionKey(d.tool)) : '';
  const text = d.text ? clean(scrubSecrets(d.text), 200).text.split('\n')[0] : '';
  // An answered question names its question, then the option sent; an answer the person typed is never shown (it may hold a secret).
  const said = d.kind !== 'answered' ? '' : d.answer !== undefined ? clean(scrubSecrets(d.answer), 200).text.split('\n')[0] : d.typed ? t('agent.d.ownAnswer') : '';
  const more = d.kind === 'answered' && d.more ? t('agent.d.moreAnswers', { count: d.more, n: formatNumber(d.more) }) : '';
  return (
    <p className={s.decided} data-decision={d.kind}>
      <Icon name={D_ICON[d.kind]} size="sm" />
      <span className={s.decidedWhat}>{t(`agent.d.${d.kind}`)}</span>
      {act && d.kind !== 'deny' && <><span aria-hidden="true">·</span><span>{act}</span></>}
      {/* A command stands in the letters of code; the person's own reason for a No is a sentence. */}
      {text && <><span aria-hidden="true">·</span><span className={d.kind === 'deny' && d.typed ? undefined : s.decidedText} translate="no">{text}</span></>}
      {said && <><span aria-hidden="true">·</span><span translate={d.answer !== undefined ? 'no' : undefined}>{said}</span></>}
      {more && <><span aria-hidden="true">·</span><span>{more}</span></>}
      {next && <><span aria-hidden="true">·</span><span>{next}</span></>}
    </p>
  );
}
