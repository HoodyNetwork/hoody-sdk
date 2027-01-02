// GateCard.term: the approval and question cards in a terminal. Same props, same callbacks and the same rules as the web
// card (decisions stay pending until the agent answers; a lost answer offers only Check again / Stop tracking; a View request
// says who can answer it; a Strict chat's approvals held elsewhere can be taken over; text shown as written must be acknowledged before Allow), plus three terminal
// safety rules, because a terminal has no pointer hover and keys arrive in bursts:
//   1. Impossible to miss: a bordered card in the warning colour titled "! Needs you", the exact action in words, then
//      what runs (command, file, diff) whole or folded as on the web.
//   1b. Impossible to forge: its headline is drawn in reverse video, which nothing in a transcript can produce (agent text
//      reaches the screen through safeText, which strips every escape, and markdown styles are bold, italic, underline and
//      colour only), and SessionView.term draws the card in its own area below the transcript's scroll, never inside it. A
//      reply that prints a look-alike frame stays plain text in the transcript (hostile.term.test.tsx).
//   2. Typed text never decides. On arrival (the person is not typing) focus goes to the card itself, never to Deny or
//      Allow: characters typed there do nothing at all, here or on the page, so "yes, but ..." allows nothing (the web's rule,
//      focusCard.ts). Tab moves on to the card's controls; Deny is first in the row. A question that is answered in a field
//      starts in that field. While the person types in the composer, focus stays there. On the card's buttons a letter answers
//      only when it stands alone (useAnswerKeys): with letters around it, it is text.
//   3. A new card ignores presses for GATE_ARM.ms (gateArm.ts) after it first draws, and after it can be decided again (the
//      approvals were taken over): a key already on its way (Enter typed into the composer a moment before, a second Enter meant
//      for Take over, a held key) cannot answer it. Text typed or pasted at a card, outside its fields, starts that moment again,
//      and so does an Enter or Space it refused. The card says so while it lasts. At a question such text holds back Enter and
//      Space alone, never a click, and the card says so once it refused one.
// Keys on the card's buttons: y = Allow once, n = Deny (bare keys only, each without Enter; held down, it answers once, after it is
// let go), Enter / Space press the focused button. Nothing else (the card itself, the composer, the transcript) answers it.
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactElement, type ReactNode, type RefObject } from 'react';
import { GateAsker, type GateAskerView } from './gateAsker';
import { GateComputer } from './gateComputer';
import type * as Web from './GateCard';
import type { CardProps, GateChoice, DecidedView, GateView } from './GateCard';
import { Box, Text, useBoxSize } from '@term/prim';
import { Pressable, focusInk, mergeRefs, useFocusable, useFocusControl, useGlobalKey, useKeyScope, useKeySeen, usePaneSize, usePasteText, useSem, type BoxRenderable, type FocusId, type Key } from '@term/kit';
import { addWaitingCard, inEmptyBox, messageBox, messageBoxChanged, onMessageBox, type MessageBox } from './waitingCard.pure';
import { onceTime } from '../onceTimer';
import { Disclosure } from '../controls/Disclosure';
import { TextButton } from '../controls/Link';
import { ConfirmDialog } from '../overlays/Dialog';
import { useStopQuestion } from '../states/stopQuestion';
import { jumpTakes } from '../jumpWait';
import kitStrings from '../strings.en.json';
import { Checkbox, TextField } from '../forms/fields';
import { formatNumber } from '../format';
import { RadioGroup } from '../forms/more';
import { ScrollRegion } from '../layouts/ScrollRegion';
import { useStrings } from '../strings';
import { asLine, clean, gateInput, isLong, lineCount, scrubSecrets, type InputPart, type WfName } from './code';
import { liftWhy, programOf, whyOf } from './gateWhy';
import { partRuns } from './fileRuns';
import { FoldsContext, foldCounts, foldKey, useFoldReport, useFolds } from './folds';
import { GATE_ARM, gateArmed } from './gateArm';
import { onceDrawn } from '../../term/prim/drawn';
import { useRenderer } from '../../term/prim/engine';
import { GATE_SEND } from './gateSend';
import { GateAskedContext } from './gateBring';
import { typedAnswers } from './notUsed';
import { NotUsedCard } from './NotUsedCard';
import { useGateDraft } from './gateDraft';
import { useDecline } from './useDecline';
import { ELSE, questionChoices } from './questionChoices';
import { choiceValue, useChoices } from './useChoices';
import { FoldedCode, Prose } from './Reply';
import { saysWhy } from './whyRow';
import { gateRisk } from './gateRisk';
import modeStrings from './ApprovalMode.strings.en.json';
import strings from './Conversation.strings.en.json';

export type { GateQuestionView, GateChoiceView, GatePart, GateView, GateChoice, DecidedView, CardProps } from './GateCard';
// The web card's "Allow everything" context, from its shared module: the terminal card offers no such choice, but the kit
// barrel exports it from './agent/GateCard', which this file is in the terminal build.
export { GateAllowAll } from './gateAllowAll';
// The computer the card acts on, named in its heading as on the web (gateComputer.ts, shared with the web card).
export { GateComputer } from './gateComputer';
// Who asks, by name (gateAsker.ts, shared with the web card).
export { GateAsker, type GateAskerView } from './gateAsker';

type T = ReturnType<typeof useStrings<typeof strings>>;

/** Terminal CardFrame — draw the shared boundary around a card. */
export const CardFrame: typeof Web.CardFrame = ({ label, children }) => (
  <Box dir="column" border borderColour="lineStrong" padX={1} shrink={0} sem={{ role: 'region', name: label }}>{children}</Box>
);
/** Terminal CardHead — lay out a card title and its actions. */
export const CardHead: typeof Web.CardHead = ({ children }) => <Text bold>{children}</Text>;
/** Terminal CardBody — keep card content aligned with the heading. */
export const CardBody: typeof Web.CardBody = ({ children }) => <Box dir="column" shrink={0}>{children}</Box>;

const FILE_TOOLS = /^(write_file|write_minified_file|edit_file|edit_minified_file|delete_file)$/;
function actionKey(tool: string): 'agent.act.bash' | 'agent.act.file' | 'agent.act.workflow' | 'agent.act.tool' {
  return tool === 'bash' ? 'agent.act.bash' : FILE_TOOLS.test(tool) ? 'agent.act.file' : tool === 'upsert_workflow' ? 'agent.act.workflow' : 'agent.act.tool';
}
const ODD_KEY = { blank: 'agent.workflow.oddBlank', edge: 'agent.workflow.oddEdge', quote: 'agent.workflow.oddQuote' } as const;
function wfName(t: T, x: WfName): string {
  if (!x.odd) return x.text;
  return t(x.why ? ODD_KEY[x.why] : 'agent.workflow.odd', { text: x.text });
}

/** Whether the lines of a file are open: held by the card, so that a call that is read again leaves them as they are. `mode`: the rights
 *  the call gives the file, if it names any. */
type FileOpen = { open: boolean; turn: (open: boolean) => void; mode: unknown };

/** The changes to a file, or the whole text it gets: how many lines they are, and the lines themselves. A few lines stand open; more
 *  show once a person opens them, in a region of its own (one Tab stop, arrows and Page keys) as tall as they are and never taller than
 *  half the pane. `runs`: the file may run, or decide what runs (fileRuns.ts): a press that allows opens the lines first, once for each `text`. */
function FileLines({ lines, text, chars, left, runs, show, file, children }: { lines: string; text: string; chars: number; left: number; runs: boolean; show: 'agent.file.show' | 'agent.file.showAll'; file: FileOpen; children: ReactNode }): ReactElement {
  const t = useStrings(strings);
  const { rows } = usePaneSize();
  const [size, onText] = useBoxSize();
  const said = chars ? t('agent.file.chars', { lines, n: formatNumber(chars) }) : lines;
  const [seen, setSeen] = useState<string | null>(null);
  if (file.open && seen !== text) setSeen(text);
  const short = !isLong(text);
  useFoldReport(runs && !short && !file.open && seen !== text ? left : 0, () => file.turn(true));
  return (
    <Box dir="column" shrink={0}>
      {runs && left > 0 ? <Text colour="warn">{'! ' + t('agent.file.runs')}</Text> : null}
      <Box dir="row" gap={2} shrink={0}>
        <Text>{said}</Text>
        {short ? null : <TextButton aria-expanded={file.open} onPress={() => file.turn(!file.open)}>{(file.open ? '▾ ' : '▸ ') + t(file.open ? 'agent.file.hide' : show)}</TextButton>}
      </Box>
      {short ? (left > 0 ? children : null) : file.open ? (
        <Box dir="column" shrink={0} height={Math.max(3, Math.min(Math.floor(rows / 2), size?.height ?? 3))}>
          <ScrollRegion label={said}><Box dir="column" shrink={0} onSize={onText}>{children}</Box></ScrollRegion>
        </Box>
      ) : null}
    </Box>
  );
}

function Part({ p, file }: { p: InputPart; file: FileOpen }): ReactElement {
  const t = useStrings(strings);
  switch (p.k) {
    case 'wfNote': return <Text>{t(`agent.workflow.${p.note}`)}</Text>;
    case 'wfStep': return <Text><Text bold>{t('agent.workflow.stepName', { n: p.n, id: wfName(t, p.id) }) + '  '}</Text>{t(`agent.workflow.step.${p.kind}`, { arg: p.arg })}</Text>;
    case 'wfNext': {
      const to = p.end ? t('agent.workflow.end') : p.falls ? t('agent.workflow.falls') : p.n > 0 ? t('agent.workflow.stepName', { n: p.n, id: wfName(t, p.to) }) : wfName(t, p.to);
      const label = p.answer ? t(p.answer.odd ? 'agent.workflow.answerOdd' : 'agent.workflow.answer', { answer: wfName(t, p.answer) }) : t(p.otherwise ? 'agent.workflow.otherwise' : 'agent.workflow.next');
      return (
        <Text>
          <Text bold>{label + '  '}</Text>{to}
          {p.test.text ? <Text>{'  ' + t('agent.workflow.onlyIf') + ' '}<Text colour="acc">{wfName(t, p.test)}</Text></Text> : null}
        </Text>
      );
    }
    case 'wfMore': return <Text colour="muted">{t('agent.workflow.more', { n: p.n })}</Text>;
    case 'warn': return <Text colour="warn">{'! ' + p.text}</Text>;
    case 'once': return <><Text bold>{t('agent.once', { at: onceTime(p.due) })}</Text><Text colour="muted">{t('agent.once.why')}</Text></>;
    case 'path': return <Text colour="acc">{p.text}</Text>;
    // The long text of a file is closed until it is opened, unless it is marked (folds.ts foldCounts: it never counts at Allow once).
    // Blank lines at its end are lines of the file; the last break is not.
    case 'code': {
      const closes = p.key === 'content' && !p.marked;
      const text = clean(p.src, undefined, { code: true }).text.replace(closes ? /\n$/ : /\n+$/, '');
      const code = <FoldedCode text={text} lang={p.tag} path={p.path} whole={p.marked || closes} />;
      const n = text === '' ? 0 : lineCount(text);
      return closes ? <FileLines lines={t('agent.file.lines', { n: formatNumber(n) })} text={text} chars={p.size ?? 0} left={n} runs={partRuns(p, file.mode)} show="agent.file.showAll" file={file}>{code}</FileLines> : code;
    }
    case 'kv': return <Text><Text colour="muted">{(saysWhy(p.name) ? t('agent.row.why') : p.name) + ': '}</Text>{p.value}</Text>;
    case 'rich': return <Prose text={p.text} />;
    case 'diff': {
      const text = p.parts.rows.map((r) => (r.t === '=' ? ' ' : r.t) + ' ' + r.s).join('\n');
      if (p.key === 'edit' && !p.marked) return <FileLines lines={t('agent.file.changed', { added: formatNumber(p.parts.added), removed: formatNumber(p.parts.removed) })} text={text} chars={p.size ?? 0} left={p.parts.added + p.parts.removed} runs={partRuns(p, file.mode)} show="agent.file.show" file={file}><FoldedCode text={text} lang="diff" path={p.path} whole /></FileLines>;
      return (
        <Box dir="column" shrink={0}>
          <FoldedCode text={text} lang="diff" path={p.path} whole={p.marked} />
          {p.cut > 0 ? <Text colour="muted">{t('agent.cutMore', { n: p.cut })}</Text> : null}
        </Box>
      );
    }
  }
}

/** How a card button was pressed: by a click, by Enter or Space, or by one of those before the button was drawn focused (a key
 *  that arrived together with the Tab). */
type By = 'click' | 'key' | 'early';

/** A card button: `[Label k]`, on the focus plate while focused (focusInk; bold and underlined in mono), `…` while busy or while
 *  its own letter waits, faint when it cannot act. `closed`: it takes no press yet and looks so; it keeps its place for Tab. */
function CardButton({ label, keyHint, busy, waiting, disabled, closed, primary, onPress, onKey, onLeave }: {
  label: string; keyHint?: string; busy?: boolean; waiting?: boolean; disabled?: boolean; closed?: boolean; primary?: boolean; onPress: (by: By) => void; onKey?: (k: Key, early: boolean) => boolean; onLeave?: () => void;
}): ReactElement {
  const off = !!disabled || !!busy;
  const renderer = useRenderer();
  const drawn = useRef(false);
  const has = useRef(false);
  const callOff = useRef<(() => void) | null>(null);
  const focusSeen = useCallback((on: boolean): void => {
    callOff.current?.();
    has.current = on;
    drawn.current = false;
    callOff.current = on ? onceDrawn(renderer, () => { drawn.current = true; }) : null;
  }, [renderer]);
  // A page that is hidden and shown again is drawn again: what was called off with it is waited for anew.
  useEffect(() => {
    if (has.current && !drawn.current) focusSeen(true);
    return () => callOff.current?.();
  }, [focusSeen]);
  const early = (): boolean => !drawn.current;
  return (
    <Pressable
      // An answer to a waiting request: the keyboard never lands here by itself (a focus handed on from a removed control).
      guarded
      disabled={!!disabled}
      onFocusChange={(on) => { focusSeen(on); if (!on) onLeave?.(); }}
      onPress={(at) => { if (!off) onPress(at ? 'click' : early() ? 'early' : 'key'); }}
      onKey={onKey ? (k) => onKey(k, early()) : undefined}
      sem={{ name: label, disabled: !!disabled, busy: !!busy }}
    >
      {({ focused }) => (
        <Text bold={primary && !closed} colour={disabled || closed ? 'faint' : primary ? 'acc' : 'ink'} {...focusInk(focused)}>
          {'[' + (busy || waiting ? '… ' : '') + label + (keyHint ? ' ' + keyHint : '') + ']'}
        </Text>
      )}
    </Pressable>
  );
}

function Unknown({ onCheck, checkUnavailable, onDismiss, t }: { onCheck: () => void; checkUnavailable?: string; onDismiss?: () => void; t: T }) {
  return (
    <Box dir="row" gapX={1} wrap>
      <Text colour="warn">{'? ' + t('agent.decisionUnknown')}</Text>
      <CardButton label={t('agent.checkAgain')} disabled={!!checkUnavailable} onPress={onCheck} />
      {checkUnavailable ? <Text colour="muted">{checkUnavailable}</Text> : null}
      {onDismiss ? <CardButton label={t('agent.dismissDecision')} onPress={onDismiss} /> : null}
    </Box>
  );
}

const LOST = { once: 'agent.lost.allow', session: 'agent.lost.allow', deny: 'agent.lost.deny' } as const;
function Lost({ question, sent, onCheck, checkUnavailable, onDismiss, t }: { question: boolean; sent?: GateChoice; onCheck: () => void; checkUnavailable?: string; onDismiss?: () => void; t: T }) {
  return (
    <Box dir="column" shrink={0}>
      <Text colour="warn">{'? ' + t(question ? 'agent.lost.answer' : sent ? LOST[sent] : 'agent.lost.decision')}</Text>
      <Box dir="row" gap={2}>
        <CardButton label={t('agent.checkAgain')} disabled={!!checkUnavailable} onPress={onCheck} />
        {onDismiss ? <CardButton label={t('agent.dismissDecision')} onPress={onDismiss} /> : null}
      </Box>
      {checkUnavailable ? <Text colour="muted">{checkUnavailable}</Text> : null}
    </Box>
  );
}

function OnlyStarter({ canStop, t }: { canStop?: boolean; t: T }) {
  return <Text colour="muted">{t(canStop ? 'agent.onlyStarter' : 'agent.onlyStarterNoStop')}</Text>;
}

function AskedBy({ helper, t }: { helper: CardProps['helper']; t: T }) {
  if (!helper) return null;
  const name = clean(scrubSecrets(helper.name), 80).text.trim();
  return <Text colour="muted">{name ? t('agent.helperAsked', { name }) : t('agent.helperAskedAnon')}</Text>;
}

/** A card that comes sooner than this after another one went follows it (the web's rule, useLatePress.ts). */
const NEXT_MS = 10_000;
/** The card that went last: when, and whose request it was. Only one that could be answered counts: the card of a conversation still
 *  opening is none. */
let went: { at: number; request: string | undefined } | null = null;
/** When a card went that had the keyboard, and the control it was handed on to: from there, or from nowhere, the next card takes it. */
let keysAt: number | null = null;
let keysTo: FocusId | null = null;
/** What stood in the message box when it went there; null: it went somewhere else. */
let keysText: string | null = null;
/** Asked once by a card that arrives. True: the card before it had the keyboard, and the person has not moved it since, so it goes on to
 *  this one, also where the host says that they may be typing (a Bot's page says so of every card). */
export function keysGoOn(fc: ReturnType<typeof useFocusControl>, hasKeys: () => boolean, chatBox: () => { text: () => string } | null): boolean {
  const had = keysAt !== null && GATE_ARM.now() - keysAt < NEXT_MS && hasKeys() && (fc.current() === null || fc.handed() || fc.current() === keysTo);
  // In the message box since that card went, with nothing typed there since: no text of theirs is cut off. Asked of the focus itself:
  // the box may not have been drawn since it got it.
  const idleBox = keysText !== null && keysTo !== null && fc.current() === keysTo && chatBox()?.text() === keysText;
  keysAt = keysTo = keysText = null;
  return had && (idleBox || !fc.fieldInUse()); // @guard:typing
}
/** The person went on to another waiting request by its arrows: that one follows nothing. */
let turned = false;
/** `follow`: its lock as a next request starts now (useArm). */
interface Facts { request: string | undefined; open: boolean; answered: boolean; outsideAt: number; follow: () => void }

/** True when the card that comes after it, or stands in the same chat already, follows it. */
function noteWent(f: Facts, hadKeys: boolean): boolean {
  const at = GATE_ARM.now(), byArrow = turned;
  turned = false;
  if (hadKeys) { keysAt = at; keysTo = keysText = null; }
  // Not where a key pressed beside the card took it away (another Bot, another page), unless it was answered here.
  if (!f.open || (!f.answered && (byArrow || at - f.outsideAt < 1000))) return false;
  went = { at, request: f.request };
  return true;
}
const followsOne = (request: string | undefined): boolean =>
  went !== null && GATE_ARM.now() - went.at < NEXT_MS && (request === undefined || went.request !== request);

/** The cards on the screen, in the order they came; those of one chat have the same message box. The last one that can be answered
 *  stands nearest to it. */
interface Standing { box: () => MessageBox | null; can: () => boolean; take: () => void; follow: () => void }
const standing: Standing[] = [];
const inChat = (box: MessageBox | null, but?: Standing): Standing[] => (box ? standing.filter((c) => c !== but && c.can() && c.box() === box) : []);
/** The request that has the turn once `card` is gone: the one after it, else the one before it. */
function heirOf(card: Standing, box: MessageBox | null): Standing | undefined {
  const others = inChat(box, card), at = standing.indexOf(card);
  return others.find((c) => standing.indexOf(c) > at) ?? others.at(-1);
}

/** The row under a card's answers. It is always there, so what it says never moves an answer under a click: why no key counts yet, else
 *  the short way to the answers while that is true, else nothing. */
function AnswerNote({ holding, reach, t }: { holding: boolean; reach: boolean; t: T }): ReactElement {
  return holding ? <Text colour="faint">{t('agent.gateArming')}</Text> : <Text colour="muted" truncate>{reach ? t('agent.toAnswer') : ' '}</Text>;
}

interface Arm { armed: () => boolean; holding: boolean; next: boolean; text: () => void }
/** When the card was first drawn, or could be decided again (`shut` ended) and was drawn so, and whether it takes presses yet; re-renders
 *  once when the window ends. Until that frame is on the screen no press counts, however long a slow machine takes for it. `text`:
 *  something was typed at the card, or a key it refused came, so the window starts again, GATE_ARM.textMs long.
 *  `next`: the card has just taken the place of another request and its first window, GATE_ARM.nextMs long, still lasts: its answers
 *  look closed, and a click does not count either. */
function useArm(shut: boolean, facts?: RefObject<Facts>): Arm {
  const since = useRef(GATE_ARM.now());
  const [holding, setHolding] = useState(!gateArmed(since.current));
  const [next, setNext] = useState(false);
  /** It follows another request and has not been open yet. */
  const following = useRef(false);
  const renderer = useRenderer();
  /** What the window starts with is not on the screen yet: no press counts. */
  const undrawn = useRef(true);
  const callOff = useRef<(() => void) | null>(null);
  /** The window starts with the next frame, and lasts `more` ms longer than GATE_ARM.ms. */
  const fromFrame = useCallback((more: number): void => {
    callOff.current?.();
    undrawn.current = true;
    callOff.current = onceDrawn(renderer, () => {
      undrawn.current = false;
      since.current = Math.max(since.current, GATE_ARM.now() + more);
      setHolding(!gateArmed(since.current));
    });
  }, [renderer]);
  // Before the two below, which may start it again with a longer one.
  useLayoutEffect(() => { fromFrame(0); return () => callOff.current?.(); }, [fromFrame]);
  // Asked once the other card is out of the page, before anything is drawn. One that stood beside it already is told (OpenCard).
  useLayoutEffect(() => {
    if (!facts) return;
    const follow = (): void => {
      following.current = true;
      if (GATE_ARM.nextMs <= GATE_ARM.ms) {
        since.current = Math.max(since.current, GATE_ARM.now());
        setHolding(!gateArmed(since.current));
        fromFrame(0);
        return;
      }
      since.current = Math.max(since.current, GATE_ARM.now() + GATE_ARM.nextMs - GATE_ARM.ms);
      setHolding(true);
      setNext(true);
      fromFrame(GATE_ARM.nextMs - GATE_ARM.ms);
    };
    facts.current.follow = follow;
    if (followsOne(facts.current.request)) follow();
  }, [facts, fromFrame]);
  useEffect(() => { if (!holding) setNext(false); }, [holding]);
  const was = useRef(shut);
  useLayoutEffect(() => {
    // Never earlier than text typed a moment before has it.
    if (was.current && !shut) {
      // A next request whose conversation was still opening: nobody could see its answers before, so its whole moment starts here.
      if (following.current && facts) facts.current.follow();
      else { since.current = Math.max(since.current, GATE_ARM.now()); setHolding(!gateArmed(since.current)); fromFrame(0); }
    }
    was.current = shut;
  }, [shut, facts, fromFrame]);
  useEffect(() => {
    if (!holding) return undefined;
    let id: ReturnType<typeof setTimeout> | undefined;
    // Asked again when the time is up: letters typed meanwhile moved the end.
    const look = (): void => {
      const left = undrawn.current ? GATE_ARM.ms : GATE_ARM.ms - (GATE_ARM.now() - since.current);
      if (left > 0) id = setTimeout(look, left);
      else setHolding(false);
    };
    look();
    return () => clearTimeout(id);
  }, [holding]);
  const text = useCallback(() => {
    // Never sooner than the window that lasts already.
    since.current = Math.max(since.current, GATE_ARM.now() + GATE_ARM.textMs - GATE_ARM.ms);
    setHolding(!gateArmed(since.current));
  }, []);
  // Could be answered at some time: a card that comes after it follows it.
  useEffect(() => { if (facts && !holding && !shut) { facts.current.open = true; following.current = false; } }, [facts, holding, shut]);
  return { armed: () => !undrawn.current && gateArmed(since.current), holding, next: next && holding, text };
}

const LETTER = { y: 'once', n: 'deny' } as const;
type Letter = keyof typeof LETTER;
const isLetter = (name: string): name is Letter => name === 'y' || name === 'n';

/**
 * The keyboard on an approval's buttons. `y` and `n` answer only when they stand alone: nothing typed at the card in the moment
 * before, and nothing after them for GATE_ARM.ms. Any other letter, and `y` or `n` beside one, is text: it answers nothing, and
 * the card takes no answer (Enter and Space included) until the person has stopped typing for GATE_ARM.textMs. A letter that is
 * waiting is dropped by every other key, whoever takes that key (useKeySeen), by a paste, when the focus leaves the button and when
 * `shown`, what the card shows, changes. An Enter or Space the card refused starts the moment again too, so a key held down answers
 * nothing until it is let go. `alone` is the letter Enter came after: the card then says that it answers without one.
 * `keys` returns true for a letter the card keeps. The letters of a word that starts with another one go on to the shell, so its
 * own keys work from a button (`g`, then a page's letter).
 */
function useAnswerKeys(arm: Arm, shown: string, decide: (c: GateChoice) => void) {
  const fc = useFocusControl();
  const [waits, setWaits] = useState<GateChoice | null>(null);
  const [alone, setAlone] = useState<Letter | null>(null);
  const wait = useRef<{ key: Letter; at: FocusId | null; id: ReturnType<typeof setTimeout> } | null>(null);
  // Whose word is being typed: it starts with one of the card's letters, or with another key.
  const word = useRef<'card' | 'shell' | null>(null);
  const latest = useRef(decide);
  latest.current = decide;
  const drop = useCallback((): boolean => {
    if (!wait.current) return false;
    clearTimeout(wait.current.id);
    wait.current = null;
    setWaits(null);
    return true;
  }, []);
  useLayoutEffect(() => () => { drop(); setAlone(null); }, [shown, drop]);
  const { armed, text } = arm;
  const typed = (): void => { drop(); text(); setAlone(null); };
  /** The letter that waits, pressed again on its button (or held down). */
  const again = (k: Key): boolean => wait.current !== null && k.name === wait.current.key && !chord(k) && wait.current.at === fc.current();
  const start = (key: Letter): void => {
    const at = fc.current();
    if (wait.current) clearTimeout(wait.current.id);
    const due = GATE_ARM.now() + GATE_ARM.ms;
    const answer = (): void => {
      drop();
      // Long overdue, as after a stop from outside (SIGSTOP): nobody waits for this answer.
      if (GATE_ARM.now() - due > GATE_ARM.lateMs) return;
      if (at !== null && fc.active() && fc.current() === at) latest.current(LETTER[key]);
    };
    // One turn more when the time is up: after a busy moment a timer runs before the keys that arrived meanwhile are read.
    const w = { key, at, id: setTimeout(() => { w.id = setTimeout(answer, GATE_ARM.turnMs); }, GATE_ARM.ms) };
    wait.current = w;
    setWaits(LETTER[key]);
    setAlone(null);
  };
  useKeySeen((k) => {
    const w = wait.current;
    if (!w || again(k)) return;
    typed();
    if (k.name === 'return' || k.name === 'linefeed') setAlone(w.key);
  });
  const keys = (k: Key, early: boolean): boolean => {
    if (erases(k)) { typed(); return false; }
    if (!character(k)) { drop(); return false; }
    // The letter after `g` is the jump's, however late it comes.
    if (jumpTakes(k.name)) { typed(); word.current = 'shell'; return false; }
    // The same letter again, or the key held down: still the one answer.
    if (wait.current && !early && again(k)) { start(wait.current.key); return true; }
    if (!wait.current && armed()) {
      word.current = null;
      if (!early && isLetter(k.name) && bare(k, k.name)) {
        if (GATE_ARM.ms <= 0) { decide(LETTER[k.name]); return true; }
        word.current = 'card';
        start(k.name);
        return true;
      }
    }
    word.current ??= isLetter(k.name) ? 'card' : 'shell';
    typed();
    return word.current === 'card';
  };
  /** Enter, Space or a click on the button for `c`. */
  const press = (c: GateChoice, by: By): void => {
    // Enter or Space right after a letter ends a word; one that came with the Tab was typed before the button was in view.
    const waited = drop();
    if (by !== 'click' && (waited || by === 'early' || !armed())) { text(); return; }
    decide(c);
  };
  return { keys, press, typed, drop, waits, alone };
}

/** Runs `go` each time the card is asked for again after it was drawn (GateAskedContext). A number that falls is another
 *  card being asked for: this one stays out of it. */
function useAsked(go: () => void): void {
  const asked = useContext(GateAskedContext);
  const was = useRef(asked);
  useEffect(() => {
    const more = asked > was.current;
    was.current = asked;
    if (more) go();
  });
}

/** A key with Ctrl, Alt or Cmd held (`super`: Cmd, in terminals that report it). */
const chord = (k: Key): boolean => k.ctrl || k.meta || !!(k as { option?: boolean }).option || !!(k as { super?: boolean }).super;

/** A bare letter (no Ctrl, Alt, Cmd), not a held key's repeat. */
const bare = (k: Key, ch: string): boolean => k.name === ch && !chord(k) && !(k as { repeated?: boolean }).repeated;

/** A character typed on the card itself is taken and does nothing; Space, Enter, Tab, Esc, arrows and Ctrl, Alt or Cmd keys go on. */
const character = (k: Key): boolean => {
  if (chord(k)) return false;
  const c = k.name || k.sequence;
  return [...c].length === 1 && c > ' ' && c !== '\u007f';
};

/** Backspace and Delete: a person who takes text back is still typing. */
const erases = (k: Key): boolean => k.name === 'backspace' || k.name === 'delete';

/** The first thing the question asks for is written in a field (no listed options, no choices of its own). */
const startsInField = (g: GateView): boolean => !g.choices && (g.questions?.length ? (g.questions[0]?.options.length ?? 0) : (g.options?.length ?? 0)) === 0;

/** Terminal GateCard — collect a decision or answer and keep pending recovery actions available. */
export const GateCard: typeof Web.GateCard = (p) =>
  p.notUsed ? <NotUsedCard typed={typedAnswers(p.gate, p.notUsed.answer)} typing={p.typing} onClose={p.notUsed.onClose} />
    : p.asked === undefined ? <OpenCard {...p} />
    : <GateAskedContext.Provider value={p.asked}><OpenCard {...p} /></GateAskedContext.Provider>;

const OpenCard = (p: CardProps): ReactElement => {
  const t = useStrings(strings);
  const kt = useStrings(kitStrings);
  const blocked = p.gate.blocked === 'policy' || !!p.gate.invalid;
  const busy = p.pending || p.unknown;
  const idle = !p.addressing && !p.held && !busy && !blocked;
  const hold = p.unavailable && idle ? p.hold : undefined;
  // Stop tracking is a warned question, bound to the attempt the card was drawn for (dismissAttempt), as on the web.
  const stop = useStopQuestion(p.dismissAttempt, !!p.onDismiss);
  const dismiss = p.onDismiss;
  const facts = useRef<Facts>({ request: p.request, open: false, answered: false, outsideAt: Number.NEGATIVE_INFINITY, follow: () => {} });
  // An answer goes from this card. The keyboard leaves the button for the card itself, where keys decide nothing: a second press of the
  // same key reaches neither the page nor the control beside it.
  const answered = (): void => { facts.current.answered = facts.current.open = true; if (fc.containsFocus(self.ref.current)) self.focus(); };
  const decline = p.onDecline;
  const asked = {
    ...p,
    onDismiss: dismiss ? () => stop.ask(dismiss) : undefined,
    onDecide: (...said: Parameters<CardProps['onDecide']>) => { answered(); p.onDecide(...said); },
    onAnswer: (v: Parameters<CardProps['onAnswer']>[0]) => { answered(); p.onAnswer(v); },
    onDecline: decline ? (text: string) => { answered(); return decline(text); } : undefined,
  };
  const q = p.addressing || p.held ? { ...asked, pending: true } : asked;
  const confirm = p.gate.kind === 'confirm';
  const place = useContext(GateAsker)?.place;
  const title = (p.helper ? t('agent.helperGate') : t('agent.needsYou'));
  // Text typed or pasted at the card, outside its fields (Approval and Question set it).
  const typedAt = useRef<(() => void) | null>(null);
  // The card itself: a place for the keyboard that is no Tab stop and decides nothing.
  const self = useFocusable({ tabStop: false, onKey: (k) => { if (!character(k) && !erases(k)) return false; typedAt.current?.(); return character(k); } });
  const fc = useFocusControl();
  const { scope, hasKeys } = useKeyScope();
  /** The message box of this card's chat. */
  const chatBox = useCallback(() => messageBox(scope, self.ref.current), [scope, self.ref]);
  usePasteText(true, () => { if (fc.active() && !fc.inField() && fc.containsFocus(self.ref.current)) typedAt.current?.(); });
  // While the keyboard is in the card, a printed key is not the page's (its `n` for New), as on the web.
  useEffect(() => addWaitingCard(() => fc.active() && fc.containsFocus(self.ref.current)), [fc, self.ref]);
  const semRef = useSem({ name: confirm ? t('agent.needsApproval') : t('agent.needsAnswer') }, { role: 'region', focus: self });
  const boxRef = useMemo(() => mergeRefs(self.ref, semRef), [self.ref, semRef]);
  // Arrival: the card takes the focus unless the person is typing. A question that starts in a field gives it to that (Question);
  // a field that is off cannot take it, so the card does.
  const first = useRef(true);
  const fieldOff = q.pending || p.unknown || !!p.unavailable || blocked;
  const inField = !confirm && startsInField(p.gate) && !fieldOff;
  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    // In a text field anywhere on the screen (a search beside the chat, a page's field beside the Ask pane): the keyboard stays there.
    if (keysGoOn(fc, hasKeys, chatBox)) { self.focus(); return; } // @guard:typing
    if (p.typing || inField || fc.fieldInUse()) return; // @guard:typing
    self.focus();
  }, [p.typing, inField, self, fc, hasKeys, chatBox]);
  useKeySeen(() => { if (!fc.containsFocus(self.ref.current)) facts.current.outsideAt = GATE_ARM.now(); });
  // The short way to the answers and back. On the card itself Tab goes to the message box and Shift+Tab to the first answer (Deny); from
  // the empty box Shift+Tab goes there too. Only for the card that stands nearest to the box, where several wait.
  const answers = useRef<BoxRenderable | null>(null);
  const can = idle && !p.unavailable;
  const canNow = useRef(can);
  useLayoutEffect(() => { canNow.current = can; }, [can]);
  const toCard = useRef(self.focus);
  toCard.current = self.focus;
  const mine = useMemo<Standing>(() => ({ box: chatBox, can: () => canNow.current, take: () => toCard.current(), follow: () => facts.current.follow() }), [chatBox]);
  // One that can be answered now, or no more, may give another card of the chat the short way.
  useEffect(messageBoxChanged, [can]);
  const fromBox = (): boolean => { const box = chatBox(); return inEmptyBox(box) && inChat(box).at(-1) === mine; };
  const inBox = useSyncExternalStore(onMessageBox, fromBox);
  const reach = can && hasKeys() && (self.focused || inBox);
  useGlobalKey((k) => {
    if (k.name !== 'tab' || k.ctrl || k.meta || !hasKeys()) return false;
    const here = self.focused && fc.containsFocus(self.ref.current);
    if (!k.shift) {
      // A card that cannot be answered now has other things to press (Take over, Check again): Tab goes to them as ever.
      const box = here && can ? chatBox() : null;
      if (!box) return false;
      box.focus();
      return true;
    }
    return can && (here || fromBox()) && fc.tabInto(answers.current);
  });
  // The card goes: what the one after it needs to know. Asked while its controls are still there, and before it leaves `standing`.
  useLayoutEffect(() => () => {
    const had = fc.containsFocus(self.ref.current), byArrow = turned;
    const follows = noteWent(facts.current, had);
    const box = byArrow ? null : chatBox();
    // Requests that wait in the same chat already: one of them moves up to where this one stood.
    if (follows) for (const c of inChat(box, mine)) c.follow();
    if (!had) return;
    // To the request that has the turn now, else to the message box: never to the control that happens to stand next (the turn's Stop).
    // A card that comes later takes it from the box. An Enter still on its way does not send what is written there. Not where the keys
    // are somewhere else (a dialog, the Ask pane beside the page): the focus of this place is handed on as ever.
    const heir = hasKeys() ? heirOf(mine, box) : undefined;
    if (heir) { keysAt = null; heir.take(); return; }
    if (box && hasKeys()) {
      box.focus();
      fc.arrived(GATE_ARM.nextMs);
      keysTo = fc.current();
      keysText = box.text();
      return;
    }
    // No box here. The store hands a lost focus on a few frames later.
    setTimeout(() => { if (fc.handed()) keysTo = fc.current(); }, 100);
  }, [fc, self.ref, hasKeys, chatBox, mine]);
  // After the one above: a card that goes still has its place in the row there.
  useLayoutEffect(() => {
    standing.push(mine);
    messageBoxChanged();
    return () => { standing.splice(standing.indexOf(mine), 1); messageBoxChanged(); };
  }, [mine]);
  // Asked for (Show): the same place, also while the person was typing elsewhere: they asked to go to it.
  useAsked(() => { if (!inField) self.focus(); });
  // Take over goes once the Hub holds the approvals: the keyboard it had stays on the card, never on a choice.
  const takeFocused = useRef(false);
  const taking = hold?.take ? () => { takeFocused.current = true; hold.take!.onPress(); } : undefined;
  const holding = !!hold;
  useEffect(() => {
    if (holding || !takeFocused.current) return;
    takeFocused.current = false;
    if (!p.typing && !fc.fieldInUse()) self.focus(); // @guard:typing
  }, [holding, p.typing, fc, self]);
  return (
    <Box
      dir="column"
      border
      borderColour={self.focused ? 'focus' : 'warn'}
      title={' ! ' + title + ' '}
      padX={1}
      shrink={0}
      boxRef={boxRef}
    >
      {/* In a row of its own: a frame too narrow for a longer title drops the whole title. */}
      {p.waits && idle ? <Text colour="muted">{p.waits}</Text> : null}
      {place ? <GatePlace place={place} /> : null}
      {confirm ? <Approval {...q} blocked={blocked} typedAt={typedAt} facts={facts} reach={reach} answers={answers} t={t} />
        : <Box dir="column" shrink={0} boxRef={answers}><Question {...q} blocked={blocked} typedAt={typedAt} toCard={self.focus} facts={facts} reach={reach} t={t} /></Box>}
      {p.addressing && !blocked ? <Text colour="muted">{t('agent.gateAddressing')}</Text> : null}
      {!p.addressing && p.held === 'full' && !blocked ? <Text colour="muted">{t('agent.gateHeldFull')}</Text> : null}
      {hold ? (
        <Box dir="column" shrink={0}>
          <Text colour="muted">{hold.text}</Text>
          {hold.take && taking ? <Box dir="row"><CardButton label={hold.take.label} busy={hold.take.busy} disabled={hold.take.busy} onPress={taking} /></Box> : null}
        </Box>
      ) : p.unavailable && idle ? <Text colour="muted">{p.unavailable}</Text> : null}
      <ConfirmDialog
        isOpen={stop.open}
        onOpenChange={(o) => !o && stop.close()}
        title={kt('held.dismissTitle')}
        body={kt('held.dismissBody')}
        confirmLabel={kt('held.dismissGo')}
        onConfirm={stop.confirm}
      />
    </Box>
  );
};

/** Which of several requests this is, and the ways to the others (the web's row). */
export function GatePlace({ place }: { place: NonNullable<GateAskerView['place']> }): ReactElement {
  const t = useStrings(strings);
  return (
    <Box dir="row" gapX={2} wrap>
      <Text colour="muted">{t('agent.asker.place', { n: formatNumber(place.n), of: formatNumber(place.of) })}</Text>
      <TextButton onPress={() => { turned = true; went = null; place.onPrevious(); }}>{t('agent.asker.previous')}</TextButton>
      <TextButton onPress={() => { turned = true; went = null; place.onNext(); }}>{t('agent.asker.next')}</TextButton>
    </Box>
  );
}

/** A name the host gives, as the card shows it (the web's rule). */
const askerName = (raw: string): string => clean(scrubSecrets(raw), 80).text.replace(/\s+/g, ' ').trim();
const WANTS = { 'agent.act.bash': 'agent.asker.bash', 'agent.act.file': 'agent.asker.file', 'agent.act.workflow': 'agent.asker.workflow', 'agent.act.tool': 'agent.asker.tool' } as const;

/** The task a named asker asks for. */
function AskedFor({ asker, t }: { asker: GateAskerView; t: T }): ReactElement | null {
  const task = askerName(asker.task ?? '');
  return task ? <Text colour="muted">{t('agent.asker.task', { task })}</Text> : null;
}

function Approval({ gate, pending, unknown, gone, sent, helper, unavailable, part, onDecide, onCheck, checkUnavailable, onDismiss, canStop, blocked, typedAt, facts, reach, answers, t }: CardProps & { blocked: boolean; typedAt: RefObject<(() => void) | null>; facts: RefObject<Facts>; reach: boolean; answers: RefObject<BoxRenderable | null>; t: T }) {
  const [reasonOpen, setReasonOpen] = useGateDraft('reasonOpen', false);
  const [reason, setReason] = useGateDraft('reason', '');
  const [fileOpen, setFileOpen] = useGateDraft('fileOpen', false);
  const file: FileOpen = { open: fileOpen, turn: setFileOpen, mode: gate.params?.mode };
  const [pressed, setPressed] = useState<GateChoice | null>(null);
  const arm = useArm(!!unavailable || !!part, facts);
  const ts = useStrings(modeStrings);
  const riskWords = gateRisk(gate.risk, ts);
  const on = useContext(GateComputer);
  const asker = useContext(GateAsker);
  const tool = gate.tool ?? '';
  const cwd = gate.params && typeof gate.params.cwd === 'string' && gate.params.cwd ? asLine(gate.params.cwd, 600) : null;
  // The folder shows once, as its own "in <folder>" line: its "cwd" row is left out (the web card shows both).
  // Its as-written mark is kept through `cwd` below.
  const { why, parts } = liftWhy(gateInput({ tool, params: gate.params, detail: gate.detail, text: gate.text }).filter((x) => !(cwd && x.k === 'kv' && x.name === 'cwd')), gate.params);
  const command = !why && !parts.some((x) => x.k === 'rich') && tool === 'bash' && typeof gate.params?.command === 'string' && !whyOf(gate.params) ? gate.params.command : null;
  const program = command === null ? '' : programOf(command);
  const dir = cwd ? cwd.text : '';
  const dirs = (gate.dirs ?? []).map((d) => ({ raw: d, ...asLine(d, 300) }));
  const asShown = [...parts.flatMap((x) => ((x.k === 'code' || x.k === 'path' || x.k === 'kv' || x.k === 'diff' || x.k === 'wfMore') && x.marked ? [x] : [])), ...(cwd?.marked ? [cwd] : []), ...dirs.filter((d) => d.marked)];
  const marked = asShown.length > 0, blind = asShown.some((x) => !!x.blind);
  const onlyLong = marked && asShown.every((x) => 'long' in x && !!x.long);
  const sig = JSON.stringify([tool, gate.risk, !!gate.offerSession, !!helper, why, parts, dir, dirs.map((d) => d.text)]);
  const [seenSig, setSeenSig] = useState<string | null>(null);
  const allowShut = !!part || blind || (marked && seenSig !== sig);
  const busy = pending || unknown || !!unavailable;
  const session = gate.offerSession;
  const covers = t(session ? 'agent.coversSession' : 'agent.coversCall');
  const busyOn = (c: GateChoice) => pending && (pressed ?? 'once') === c;
  const folds = useFolds();
  const [openedSig, setOpenedSig] = useState<string | null>(null);
  // A file that may run says its number of lines, and why they are asked for, in its own row.
  const fileAsks = parts.some((x) => partRuns(x, file.mode));
  const foldLine = allowShut || (fileAsks && folds.left > 0) ? null : folds.left > 0 ? t('agent.linesLeft', { n: folds.left }) : openedSig === sig && !pending ? t('agent.openedAll') : null;
  // Every decision goes through here: the arming window and the card's own state are checked at the press.
  const decide = (c: GateChoice) => {
    if (!arm.armed() || busy || blocked) return; // @guard:arm
    if (c !== 'deny' && allowShut) return;
    // While a command is folded, the first press on a choice that allows opens it; only one after the card's moment allows.
    if (c !== 'deny' && folds.left > 0) {
      setOpenedSig(sig);
      folds.openAll();
      arm.text();
      return;
    }
    setPressed(c);
    if (c === 'deny') onDecide(c, reason.trim() || undefined);
    else onDecide(c);
  };
  // y / n while the focus is on one of the card's buttons.
  const { keys, press, typed, drop, waits, alone } = useAnswerKeys(arm, `${sig} ${busy} ${blocked} ${allowShut} ${folds.left}`, decide);
  typedAt.current = typed;
  return (
    <Box dir="column" shrink={0}>
      <Box dir="row" gapX={1} wrap>
        <Text bold inverse colour="warn">{' ' + (asker ? t(tool ? WANTS[actionKey(tool)] : 'agent.asker.any', { who: askerName(asker.name) }) : on ? t('agent.allowTitleOn', { computer: clean(on, 60).text }) : t('agent.allowTitle')) + ' '}</Text>
        {asker ? null : <Text bold>{t(actionKey(tool))}</Text>}
        {riskWords ? <Text colour="warn">{'(' + riskWords + ')'}</Text> : null}
      </Box>
      {asker ? <AskedFor asker={asker} t={t} /> : null}
      <Box dir="column" shrink={0} pad={{ top: 1 }}>
        {marked ? <Text colour="warn">{'! ' + t(blind ? (onlyLong ? 'agent.longBlind' : 'agent.asWrittenBlind') : onlyLong ? 'agent.longShown' : 'agent.asWritten')}</Text> : null}
        {why ? <Text>{t('agent.itsReason', { why })}</Text> : command !== null ? <Text>{program ? t('agent.noReasonRuns', { program }) : t('agent.noReason')}</Text> : null}
        {/* What is folded is counted at Allow once, a file's text is not (foldCounts). */}
        {parts.map((x, i) => <FoldsContext.Provider key={foldKey(x, i)} value={foldCounts(x) || partRuns(x, file.mode) ? folds.put : null}><Part p={x} file={file} /></FoldsContext.Provider>)}
        {dir ? <Text colour="muted">{t('agent.inFolder', { dir })}</Text> : null}
        {dirs.length > 0 ? <Text colour="acc">{dirs.map((d) => d.text).join('  ')}</Text> : null}
        <AskedBy helper={helper} t={t} />
        {!asker && !blocked && !unknown ? <Text colour="muted">{covers}</Text> : null}
        {/* What the wider choice covers, said before the press as on the web card. */}
        {session && !blocked && !unknown ? (
          <Text colour="muted">
            {(tool === 'bash' ? ts('am.card.session.bash') : ts(tool.startsWith('exec_') ? 'am.card.session.action' : 'am.card.session.tool', { tool: clean(scrubSecrets(tool), 60).text.trim() })) + (helper ? ` ${t('agent.helperSession')}` : '')}
          </Text>
        ) : null}
      </Box>
      {unknown && gone ? <Lost question={false} sent={sent} onCheck={onCheck} checkUnavailable={checkUnavailable} onDismiss={onDismiss} t={t} /> : blocked ? <OnlyStarter canStop={canStop} t={t} /> : unknown ? <Unknown onCheck={onCheck} checkUnavailable={checkUnavailable} onDismiss={onDismiss} t={t} /> : (
        <Box dir="column" shrink={0}>
          {part ? <Text colour="warn">{'! ' + part.text}</Text> : null}
          {part?.ways?.length ? <Box dir="row" gapX={2} wrap>{part.ways.map((w) => <TextButton key={w.label} onPress={w.onPress}>{w.label}</TextButton>)}</Box> : null}
          {marked && !blind && !part ? <Checkbox label={t(onlyLong ? 'agent.longSeen' : 'agent.asWrittenSeen')} isSelected={seenSig === sig} onChange={(v) => setSeenSig(v ? sig : null)} isDisabled={busy} /> : null}
          {foldLine ? <Text colour="muted">{foldLine}</Text> : null}
          <Box dir="row" gapX={2} wrap boxRef={answers}>
            <CardButton label={t('agent.deny')} keyHint="n" busy={busyOn('deny')} waiting={waits === 'deny'} disabled={busy} closed={arm.next} onPress={(by) => press('deny', by)} onKey={keys} onLeave={drop} />
            <CardButton label={t('agent.allowOnce')} keyHint="y" primary busy={busyOn('once')} waiting={waits === 'once' && !allowShut} disabled={busy || allowShut} closed={arm.next} onPress={(by) => press('once', by)} onKey={keys} onLeave={drop} />
            {session ? <CardButton label={t('agent.allowSession')} busy={busyOn('session')} disabled={busy || allowShut} closed={arm.next} onPress={(by) => press('session', by)} onKey={keys} onLeave={drop} /> : null}
            {!reasonOpen ? <TextButton isDisabled={busy} onPress={() => setReasonOpen(true)}>{t('agent.addReason')}</TextButton> : null}
          </Box>
          {alone && !busy && !(alone === 'y' && allowShut) ? <Text colour="warn">{t('agent.gateAlone', { key: alone })}</Text> : null}
          <AnswerNote holding={arm.holding && !busy} reach={reach} t={t} />
          {reasonOpen ? <TextField label={t('agent.reason')} multiline rows={2} maxLength={500} value={reason} onChange={setReason} isDisabled={busy} autoFocus /> : null}
          {asker ? (
            <Disclosure title={t('agent.asker.why')} heading={false}>
              {asker.why ? <Text colour="muted">{asker.why}</Text> : null}
              <Text colour="muted">{covers}</Text>
            </Disclosure>
          ) : null}
        </Box>
      )}
    </Box>
  );
}

function Question({ gate, pending, unknown, gone, helper, unavailable, typing, onAnswer, answerRefused, onDecline, declineRefused, onCheck, checkUnavailable, onDismiss, canStop, blocked, typedAt, toCard, facts, reach, t }: CardProps & { blocked: boolean; typedAt: RefObject<(() => void) | null>; toCard: () => void; facts: RefObject<Facts>; reach: boolean; t: T }) {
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
  // Arrival on a question that starts in a field: that field, unless the person is typing elsewhere.
  const fieldRef = useRef<HTMLInputElement>(null);
  const first = useRef(true);
  const fc = useFocusControl();
  const inField = startsInField(gate);
  // A kept answer may stand in the field: the Enter that led here, held or pressed twice, must not send it.
  const toField = (): void => { fieldRef.current?.focus(); fc.arrived(GATE_SEND.heldKeyMs); };
  const intoField = useRef(toField);
  intoField.current = toField;
  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    if (inField && !typing && !fc.fieldInUse() && fieldRef.current) intoField.current();
  }, [inField, typing, fc]);
  // Asked for while a decline is on its way: every field is off, so the card itself.
  useAsked(() => {
    if (!inField) return;
    if (attempt.outcome === 'sending') toCard();
    else if (fieldRef.current) toField();
    else commentRef.current?.focus();
  });
  const groups = gate.questions && gate.questions.length
    ? gate.questions.map((q) => ({ id: q.id, text: q.question, options: q.options }))
    : [{ id: '', text: gate.question ?? '', options: gate.options ?? [] }];
  const [picked, setPicked] = useGateDraft<ReadonlyMap<string, string>>('picked', new Map());
  const [other, setOther] = useGateDraft<ReadonlyMap<string, string>>('other', new Map());
  const arm = useArm(!!unavailable, facts);
  const put = (m: ReadonlyMap<string, string>, id: string, v: string): ReadonlyMap<string, string> => new Map(m).set(id, v);
  const value = (g: { id: string; options: string[] }): string => {
    const v = picked.get(g.id);
    if (g.options.length === 0 || v === ELSE) return (other.get(g.id) ?? '').trim();
    return v?.startsWith('o') ? v.slice(1) : '';
  };
  // A question that takes only its own choices has no Something else, as on the web.
  const own = gate.choices ?? null;
  const chosen = useChoices(own ?? []);
  const ready = own ? chosen.answer !== null : groups.every((g) => value(g));
  const busy = pending || unknown || !!unavailable || attempt.outcome === 'sending';
  // Why the last answer was refused.
  const reason = clean(scrubSecrets(answerRefused ?? ''), 300).text.trim();
  const refusal = answerRefused !== undefined && !declining && !unknown && !pending ? <Text colour="warn">{'! ' + (reason ? t('agent.answerRefusedWhy', { why: reason }) : t('agent.answerRefused'))}</Text> : null;
  const decline = () => {
    if (busy || blocked || !declining || !arm.armed()) return;
    if (onDecline) void attempt.send(onDecline);
  };
  const send = () => {
    if (!ready || busy || !arm.armed()) return;
    if (chosen.answer) onAnswer(chosen.answer);
    else if (groups.length === 1 && !groups[0]?.id) onAnswer(value(groups[0] as { id: string; options: string[] }));
    else onAnswer(Object.fromEntries(groups.map((g) => [g.id, value(g)])));
  };
  // The buttons take Enter and Space as an approval's do (useAnswerKeys): one that ends text typed at the card, or came with
  // the Tab, presses nothing. Text in the answer's own field is no such text: Tab and Enter after it send the answer. Text
  // holds back the keys alone, never a click, so it has a moment of its own beside the card's first one.
  const after = useArm(false);
  const [refused, setRefused] = useState(false);
  useEffect(() => { if (!after.holding) setRefused(false); }, [after.holding]);
  typedAt.current = after.text;
  const keys = (k: Key): boolean => { if (character(k) || erases(k)) after.text(); return false; };
  const press = (go: () => void) => (by: By): void => {
    if (by === 'click' || (by === 'key' && arm.armed() && after.armed())) { go(); return; }
    after.text();
    setRefused(true);
  };
  return (
    <Box dir="column" shrink={0}>
      <Text bold inverse colour="warn">{' ' + (asker ? t('agent.asker.question', { who: askerName(asker.name) }) : t('agent.questionTitle')) + ' '}</Text>
      {asker ? <AskedFor asker={asker} t={t} /> : null}
      <Box dir="column" shrink={0} gap={1} pad={{ top: 1, bottom: 1 }}>
        {declining ? <TextField label={t('agent.comment')} multiline rows={2} maxLength={500} value={comment} onChange={setComment} isDisabled={busy || blocked} inputRef={commentRef} /> : groups.map((g, gi) => (
          <Box key={g.id || gi} dir="column" shrink={0}>
            <Prose text={(groups.length > 1 ? `${gi + 1}. ` : '') + clean(scrubSecrets(g.text), 4000).text} />
            {own && gi === 0 ? (
              <RadioGroup
                label={t('agent.questionTitle')}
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
            ) : null}
            {!own && g.options.length > 0 ? (
              <RadioGroup
                label={groups.length > 1 ? t('agent.questionN', { n: gi + 1 }) : t('agent.questionTitle')}
                isDisabled={busy || blocked}
                value={picked.get(g.id)}
                onChange={(v: string) => setPicked((m) => put(m, g.id, v))}
                options={questionChoices(g.options, (o) => clean(scrubSecrets(o), 300).text, t('agent.somethingElse'))}
              />
            ) : null}
            {!own && (g.options.length === 0 || picked.get(g.id) === ELSE) ? (
              <TextField label={groups.length > 1 ? t('agent.somethingElseFieldN', { n: gi + 1 }) : t('agent.somethingElseField')} placeholder={gate.placeholder ? clean(scrubSecrets(gate.placeholder), 200).text : undefined} value={other.get(g.id) ?? ''} onChange={(v) => setOther((m) => put(m, g.id, v))} onEnter={send} isDisabled={busy || blocked} {...(gi === 0 ? { inputRef: fieldRef } : {})} />
            ) : null}
          </Box>
        ))}
        <AskedBy helper={helper} t={t} />
      </Box>
      {(declineRefused || attempt.outcome === 'refused') && !unknown && !pending ? <Text colour="warn">{t('agent.declineRefused')}</Text> : null}
      {refusal}
      {unknown && gone ? <Lost question onCheck={onCheck} checkUnavailable={checkUnavailable} onDismiss={onDismiss} t={t} /> : blocked ? <OnlyStarter canStop={canStop} t={t} /> : unknown ? <Unknown onCheck={onCheck} checkUnavailable={checkUnavailable} onDismiss={onDismiss} t={t} /> : (
        <Box dir="column" shrink={0}>
          <Box dir="row" gap={1}>
            {onDecline ? <CardButton label={kt(declining ? 'action.back' : 'action.cancel')} disabled={busy} onPress={press(attempt.toggle)} onKey={keys} /> : null}
            {declining ? <CardButton label={t('agent.decline')} primary busy={pending || attempt.outcome === 'sending'} disabled={busy} closed={arm.next} onPress={press(decline)} onKey={keys} />
              : <CardButton label={t('agent.sendAnswer')} primary busy={pending} disabled={!ready || busy} closed={arm.next} onPress={press(send)} onKey={keys} />}
          </Box>
          <AnswerNote holding={!busy && (arm.next || (refused && after.holding))} reach={reach} t={t} />
        </Box>
      )}
    </Box>
  );
}

const D_MARK = { once: '✓', session: '✓', deny: '✗', answered: '→', declined: '✗', elsewhere: '→', notUsed: '✗', ended: '✗' } as const;
/** Terminal DecidedLine — summarise a completed approval or answer. With `next` (what happens now) it wraps: that is its last word. */
export const DecidedLine: typeof Web.DecidedLine = ({ d, next }: { d: DecidedView; next?: string }) => {
  const t = useStrings(strings);
  const act = d.tool ? t(actionKey(d.tool)) : '';
  const text = d.text ? clean(scrubSecrets(d.text), 200).text.split('\n')[0] : '';
  const bits: ReactNode[] = [t(`agent.d.${d.kind}`)];
  if (act && d.kind !== 'deny') bits.push(act);
  if (text) bits.push(text);
  // An answered question names its question, then the option sent; an answer the person typed is never shown (it may hold a secret).
  if (d.kind === 'answered') {
    if (d.answer !== undefined) { const a = clean(scrubSecrets(d.answer), 200).text.split('\n')[0]; if (a) bits.push(a); }
    else if (d.typed) bits.push(t('agent.d.ownAnswer'));
    if (d.more) bits.push(t('agent.d.moreAnswers', { count: d.more, n: formatNumber(d.more) }));
  }
  if (next) bits.push(next);
  return (
    <Text colour={d.kind === 'deny' ? 'danger' : 'muted'} truncate={!next}>
      {D_MARK[d.kind] + ' ' + bits.join(' · ')}
    </Text>
  );
};
