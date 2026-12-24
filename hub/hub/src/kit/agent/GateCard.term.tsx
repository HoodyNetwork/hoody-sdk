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
//      starts in that field. While the person types in the composer, focus stays there.
//   3. A new card ignores presses for GATE_ARM.ms (gateArm.ts) after it first draws, and after it can be decided again (the
//      approvals were taken over): a key already on its way (Enter typed into the composer a moment before, a second Enter meant
//      for Take over, a held key) cannot answer it. The card says so while it lasts.
// Keys on the card's buttons: y = Allow once, n = Deny (bare keys only; a held key's repeats never decide), Enter / Space
// press the focused button. Nothing else (the card itself, the composer, the transcript) answers it.
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { GateComputer } from './gateComputer';
import type * as Web from './GateCard';
import type { CardProps, GateChoice, DecidedView, GateView } from './GateCard';
import { Box, Text } from '@term/prim';
import { Pressable, focusInk, mergeRefs, useFocusable, useFocusControl, useSem, type Key } from '@term/kit';
import { TextButton } from '../controls/Link';
import { ConfirmDialog } from '../overlays/Dialog';
import { useStopQuestion } from '../states/stopQuestion';
import kitStrings from '../strings.en.json';
import { Checkbox, TextField } from '../forms/fields';
import { formatNumber } from '../format';
import { RadioGroup } from '../forms/more';
import { useStrings } from '../strings';
import { asLine, clean, gateInput, scrubSecrets, type InputPart, type WfName } from './code';
import { GATE_ARM, gateArmed } from './gateArm';
import { GateAskedContext } from './gateBring';
import { useDecline } from './useDecline';
import { ELSE, questionChoices } from './questionChoices';
import { FoldedCode, Prose } from './Reply';
import modeStrings from './ApprovalMode.strings.en.json';
import strings from './Conversation.strings.en.json';

export type { GateQuestionView, GateView, GateChoice, DecidedView, CardProps } from './GateCard';
// The web card's "Allow everything" context, from its shared module: the terminal card offers no such choice, but the kit
// barrel exports it from './agent/GateCard', which this file is in the terminal build.
export { GateAllowAll } from './gateAllowAll';
// The computer the card acts on, named in its heading as on the web (gateComputer.ts, shared with the web card).
export { GateComputer } from './gateComputer';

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

function Part({ p }: { p: InputPart }): ReactElement {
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
    case 'path': return <Text colour="acc">{p.text}</Text>;
    case 'code': return <FoldedCode text={clean(p.src, undefined, { code: true }).text.replace(/\n+$/, '')} lang={p.tag} path={p.path} whole={p.marked} />;
    case 'kv': return <Text><Text colour="muted">{p.name + ': '}</Text>{p.value}</Text>;
    case 'rich': return <Prose text={p.text} />;
    case 'diff': {
      const text = p.parts.rows.map((r) => (r.t === '=' ? ' ' : r.t) + ' ' + r.s).join('\n');
      return (
        <Box dir="column" shrink={0}>
          <FoldedCode text={text} lang="diff" whole={p.marked} />
          {p.cut > 0 ? <Text colour="muted">{t('agent.cutMore', { n: p.cut })}</Text> : null}
        </Box>
      );
    }
  }
}

/** A card button: `[Label k]`, on the focus plate while focused (focusInk; bold and underlined in mono), `…` while busy, faint when it cannot act. */
function CardButton({ label, keyHint, busy, disabled, primary, onPress, onKey }: {
  label: string; keyHint?: string; busy?: boolean; disabled?: boolean; primary?: boolean; onPress: () => void; onKey?: (k: Key) => boolean;
}): ReactElement {
  const off = !!disabled || !!busy;
  return (
    <Pressable
      // An answer to a waiting request: the keyboard never lands here by itself (a focus handed on from a removed control).
      guarded
      disabled={!!disabled}
      onPress={() => { if (!off) onPress(); }}
      onKey={onKey}
      sem={{ name: label, disabled: !!disabled, busy: !!busy }}
    >
      {({ focused }) => (
        <Text bold={primary} colour={disabled ? 'faint' : primary ? 'acc' : 'ink'} {...focusInk(focused)}>
          {'[' + (busy ? '… ' : '') + label + (keyHint ? ' ' + keyHint : '') + ']'}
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

/** When the card first drew, or could be decided again (`shut` ended), and whether it takes presses yet; re-renders once when the
 *  window ends. */
function useArm(shut: boolean): { armed: () => boolean; holding: boolean } {
  const since = useRef(GATE_ARM.now());
  const [holding, setHolding] = useState(!gateArmed(since.current));
  const was = useRef(shut);
  useLayoutEffect(() => {
    if (was.current && !shut) { since.current = GATE_ARM.now(); setHolding(!gateArmed(since.current)); }
    was.current = shut;
  }, [shut]);
  useEffect(() => {
    if (!holding) return undefined;
    const id = setTimeout(() => setHolding(false), Math.max(0, GATE_ARM.ms - (GATE_ARM.now() - since.current)));
    return () => clearTimeout(id);
  }, [holding]);
  return { armed: () => gateArmed(since.current), holding };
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

/** The first thing the question asks for is written in a field (no listed options). */
const startsInField = (g: GateView): boolean => (g.questions?.length ? (g.questions[0]?.options.length ?? 0) : (g.options?.length ?? 0)) === 0;

/** Terminal GateCard — collect a decision or answer and keep pending recovery actions available. */
export const GateCard: typeof Web.GateCard = (p) => {
  const t = useStrings(strings);
  const kt = useStrings(kitStrings);
  const blocked = p.gate.blocked === 'policy' || !!p.gate.invalid;
  const busy = p.pending || p.unknown;
  const idle = !p.addressing && !p.held && !busy && !blocked;
  const hold = p.unavailable && idle ? p.hold : undefined;
  // Stop tracking is a warned question, bound to the attempt the card was drawn for (dismissAttempt), as on the web.
  const stop = useStopQuestion(p.dismissAttempt, !!p.onDismiss);
  const dismiss = p.onDismiss;
  const asked = { ...p, onDismiss: dismiss ? () => stop.ask(dismiss) : undefined };
  const q = p.addressing || p.held ? { ...asked, pending: true } : asked;
  const confirm = p.gate.kind === 'confirm';
  const title = (p.helper ? t('agent.helperGate') : t('agent.needsYou'));
  // The card itself: a place for the keyboard that is no Tab stop and decides nothing.
  const self = useFocusable({ tabStop: false, onKey: character });
  const fc = useFocusControl();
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
    if (p.typing || inField || fc.fieldInUse()) return; // @guard:typing
    self.focus();
  }, [p.typing, inField, self, fc]);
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
      {confirm ? <Approval {...q} blocked={blocked} t={t} /> : <Question {...q} blocked={blocked} toCard={self.focus} t={t} />}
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

function Approval({ gate, pending, unknown, gone, sent, helper, unavailable, onDecide, onCheck, checkUnavailable, onDismiss, canStop, blocked, t }: CardProps & { blocked: boolean; t: T }) {
  const [reasonOpen, setReasonOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [pressed, setPressed] = useState<GateChoice | null>(null);
  const arm = useArm(!!unavailable);
  const ts = useStrings(modeStrings);
  const on = useContext(GateComputer);
  const tool = gate.tool ?? '';
  const cwd = gate.params && typeof gate.params.cwd === 'string' && gate.params.cwd ? asLine(gate.params.cwd, 600) : null;
  // The folder shows once, as its own "in <folder>" line: its "cwd" row is left out (the web card shows both).
  // Its as-written mark is kept through `cwd` below.
  const parts = gateInput({ tool, params: gate.params, detail: gate.detail }).filter((x) => !(cwd && x.k === 'kv' && x.name === 'cwd'));
  const dir = cwd ? cwd.text : '';
  const dirs = (gate.dirs ?? []).map((d) => ({ raw: d, ...asLine(d, 300) }));
  const asShown = [...parts.flatMap((x) => ((x.k === 'code' || x.k === 'path' || x.k === 'kv' || x.k === 'diff' || x.k === 'wfMore') && x.marked ? [x] : [])), ...(cwd?.marked ? [cwd] : []), ...dirs.filter((d) => d.marked)];
  const marked = asShown.length > 0, blind = asShown.some((x) => !!x.blind);
  const onlyLong = marked && asShown.every((x) => 'long' in x && !!x.long);
  const sig = JSON.stringify([tool, gate.risk, !!gate.offerSession, !!helper, parts, dir, dirs.map((d) => d.text)]);
  const [seenSig, setSeenSig] = useState<string | null>(null);
  const allowShut = blind || (marked && seenSig !== sig);
  const busy = pending || unknown || !!unavailable;
  const session = gate.offerSession;
  const busyOn = (c: GateChoice) => pending && (pressed ?? 'once') === c;
  // Every decision goes through here: the arming window and the card's own state are checked at the press.
  const decide = (c: GateChoice) => {
    if (!arm.armed() || busy || blocked) return; // @guard:arm
    if (c !== 'deny' && allowShut) return;
    setPressed(c);
    if (c === 'deny') onDecide(c, reason.trim() || undefined);
    else onDecide(c);
  };
  // y / n while the focus is on one of the card's buttons.
  const keys = (k: Key): boolean => {
    if (bare(k, 'y')) { decide('once'); return true; }
    if (bare(k, 'n')) { decide('deny'); return true; }
    return false;
  };
  return (
    <Box dir="column" shrink={0}>
      <Box dir="row" gapX={1} wrap>
        <Text bold inverse colour="warn">{' ' + (on ? t('agent.allowTitleOn', { computer: clean(on, 60).text }) : t('agent.allowTitle')) + ' '}</Text>
        <Text bold>{t(actionKey(tool))}</Text>
        {gate.risk ? <Text colour="warn">{'(' + clean(scrubSecrets(gate.risk), 60).text + ')'}</Text> : null}
      </Box>
      <Box dir="column" shrink={0} pad={{ top: 1 }}>
        {marked ? <Text colour="warn">{'! ' + t(blind ? (onlyLong ? 'agent.longBlind' : 'agent.asWrittenBlind') : onlyLong ? 'agent.longShown' : 'agent.asWritten')}</Text> : null}
        {parts.map((x, i) => <Part key={i} p={x} />)}
        {dir ? <Text colour="muted">{t('agent.inFolder', { dir })}</Text> : null}
        {dirs.length > 0 ? <Text colour="acc">{dirs.map((d) => d.text).join('  ')}</Text> : null}
        <AskedBy helper={helper} t={t} />
        {!blocked && !unknown ? <Text colour="muted">{t(session ? 'agent.coversSession' : 'agent.coversCall')}</Text> : null}
        {/* What the wider choice covers, said before the press as on the web card. */}
        {session && !blocked && !unknown ? (
          <Text colour="muted">
            {(tool === 'bash' ? ts('am.card.session.bash') : ts(tool.startsWith('exec_') ? 'am.card.session.action' : 'am.card.session.tool', { tool: clean(scrubSecrets(tool), 60).text.trim() })) + (helper ? ` ${t('agent.helperSession')}` : '')}
          </Text>
        ) : null}
      </Box>
      {unknown && gone ? <Lost question={false} sent={sent} onCheck={onCheck} checkUnavailable={checkUnavailable} onDismiss={onDismiss} t={t} /> : blocked ? <OnlyStarter canStop={canStop} t={t} /> : unknown ? <Unknown onCheck={onCheck} checkUnavailable={checkUnavailable} onDismiss={onDismiss} t={t} /> : (
        <Box dir="column" shrink={0}>
          {marked && !blind ? <Checkbox label={t(onlyLong ? 'agent.longSeen' : 'agent.asWrittenSeen')} isSelected={seenSig === sig} onChange={(v) => setSeenSig(v ? sig : null)} isDisabled={busy} /> : null}
          <Box dir="row" gapX={2} wrap>
            <CardButton label={t('agent.deny')} keyHint="n" busy={busyOn('deny')} disabled={busy} onPress={() => decide('deny')} onKey={keys} />
            <CardButton label={t('agent.allowOnce')} keyHint="y" primary busy={busyOn('once')} disabled={busy || allowShut} onPress={() => decide('once')} onKey={keys} />
            {session ? <CardButton label={t('agent.allowSession')} busy={busyOn('session')} disabled={busy || allowShut} onPress={() => decide('session')} onKey={keys} /> : null}
            {!reasonOpen ? <TextButton isDisabled={busy} onPress={() => setReasonOpen(true)}>{t('agent.addReason')}</TextButton> : null}
          </Box>
          {arm.holding && !busy ? <Text colour="faint">{t('agent.gateArming')}</Text> : null}
          {reasonOpen ? <TextField label={t('agent.reason')} multiline rows={2} maxLength={500} value={reason} onChange={setReason} isDisabled={busy} autoFocus /> : null}
        </Box>
      )}
    </Box>
  );
}

function Question({ gate, pending, unknown, gone, helper, unavailable, typing, onAnswer, onDecline, declineRefused, onCheck, checkUnavailable, onDismiss, canStop, blocked, toCard, t }: CardProps & { blocked: boolean; toCard: () => void; t: T }) {
  const kt = useStrings(kitStrings);
  const attempt = useDecline(unknown);
  const { comment, setComment } = attempt;
  const declining = comment !== null && (!!onDecline || pending || unknown || attempt.outcome === 'sending');
  const commentRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (declining) commentRef.current?.focus(); }, [declining]);
  // Arrival on a question that starts in a field: that field, unless the person is typing elsewhere.
  const fieldRef = useRef<HTMLInputElement>(null);
  const first = useRef(true);
  const fc = useFocusControl();
  const inField = startsInField(gate);
  useEffect(() => {
    if (!first.current) return;
    first.current = false;
    if (inField && !typing && !fc.fieldInUse()) fieldRef.current?.focus();
  }, [inField, typing, fc]);
  // Asked for while a decline is on its way: every field is off, so the card itself.
  useAsked(() => {
    if (!inField) return;
    if (attempt.outcome === 'sending') toCard();
    else (fieldRef.current ?? commentRef.current)?.focus();
  });
  const groups = gate.questions && gate.questions.length
    ? gate.questions.map((q) => ({ id: q.id, text: q.question, options: q.options }))
    : [{ id: '', text: gate.question ?? '', options: gate.options ?? [] }];
  const [picked, setPicked] = useState<ReadonlyMap<string, string>>(new Map());
  const [other, setOther] = useState<ReadonlyMap<string, string>>(new Map());
  const arm = useArm(!!unavailable);
  const put = (m: ReadonlyMap<string, string>, id: string, v: string): ReadonlyMap<string, string> => new Map(m).set(id, v);
  const value = (g: { id: string; options: string[] }): string => {
    const v = picked.get(g.id);
    if (g.options.length === 0 || v === ELSE) return (other.get(g.id) ?? '').trim();
    return v?.startsWith('o') ? v.slice(1) : '';
  };
  const ready = groups.every((g) => value(g));
  const busy = pending || unknown || !!unavailable || attempt.outcome === 'sending';
  const decline = () => {
    if (busy || blocked || !declining || !arm.armed()) return;
    if (onDecline) void attempt.send(onDecline);
  };
  const send = () => {
    if (!ready || busy || !arm.armed()) return;
    if (groups.length === 1 && !groups[0]?.id) onAnswer(value(groups[0] as { id: string; options: string[] }));
    else onAnswer(Object.fromEntries(groups.map((g) => [g.id, value(g)])));
  };
  return (
    <Box dir="column" shrink={0}>
      <Text bold inverse colour="warn">{' ' + t('agent.questionTitle') + ' '}</Text>
      <Box dir="column" shrink={0} gap={1} pad={{ top: 1, bottom: 1 }}>
        {declining ? <TextField label={t('agent.comment')} multiline rows={2} maxLength={500} value={comment} onChange={setComment} isDisabled={busy || blocked} inputRef={commentRef} /> : groups.map((g, gi) => (
          <Box key={g.id || gi} dir="column" shrink={0}>
            <Prose text={(groups.length > 1 ? `${gi + 1}. ` : '') + clean(scrubSecrets(g.text), 4000).text} />
            {g.options.length > 0 ? (
              <RadioGroup
                label={groups.length > 1 ? t('agent.questionN', { n: gi + 1 }) : t('agent.questionTitle')}
                isDisabled={busy || blocked}
                value={picked.get(g.id)}
                onChange={(v: string) => setPicked((m) => put(m, g.id, v))}
                options={questionChoices(g.options, (o) => clean(scrubSecrets(o), 300).text, t('agent.somethingElse'))}
              />
            ) : null}
            {g.options.length === 0 || picked.get(g.id) === ELSE ? (
              <TextField label={groups.length > 1 ? t('agent.somethingElseFieldN', { n: gi + 1 }) : t('agent.somethingElseField')} placeholder={gate.placeholder ? clean(scrubSecrets(gate.placeholder), 200).text : undefined} value={other.get(g.id) ?? ''} onChange={(v) => setOther((m) => put(m, g.id, v))} isDisabled={busy || blocked} {...(gi === 0 ? { inputRef: fieldRef } : {})} />
            ) : null}
          </Box>
        ))}
        <AskedBy helper={helper} t={t} />
      </Box>
      {(declineRefused || attempt.outcome === 'refused') && !unknown && !pending ? <Text colour="warn">{t('agent.declineRefused')}</Text> : null}
      {unknown && gone ? <Lost question onCheck={onCheck} checkUnavailable={checkUnavailable} onDismiss={onDismiss} t={t} /> : blocked ? <OnlyStarter canStop={canStop} t={t} /> : unknown ? <Unknown onCheck={onCheck} checkUnavailable={checkUnavailable} onDismiss={onDismiss} t={t} /> : (
        <Box dir="row" gap={1}>
          {onDecline ? <CardButton label={kt(declining ? 'action.back' : 'action.cancel')} disabled={busy} onPress={attempt.toggle} /> : null}
          {declining ? <CardButton label={t('agent.decline')} primary busy={pending || attempt.outcome === 'sending'} disabled={busy} onPress={decline} />
            : <CardButton label={t('agent.sendAnswer')} primary busy={pending} disabled={!ready || busy} onPress={send} />}
        </Box>
      )}
    </Box>
  );
}

const D_MARK = { once: '✓', session: '✓', deny: '✗', answered: '→', declined: '✗', elsewhere: '→', ended: '✗' } as const;
/** Terminal DecidedLine — summarise a completed approval or answer. */
export const DecidedLine: typeof Web.DecidedLine = ({ d }: { d: DecidedView }) => {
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
  return (
    <Text colour={d.kind === 'deny' ? 'danger' : 'muted'} truncate>
      {D_MARK[d.kind] + ' ' + bits.join(' · ')}
    </Text>
  );
};
