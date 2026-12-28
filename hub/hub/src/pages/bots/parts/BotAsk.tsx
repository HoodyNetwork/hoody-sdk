// A Bot's own question or approval, answered in a place of another page (Home): the Bots page's card with its call, its lock,
// its whole command and its rule against a press meant for another card (BotPane.tsx wires the same hooks beside a conversation).
//
//   - One card at a time. With more than one waiting it counts them, with the ways to the others.
//   - A card belongs to one request. When that one is gone, answered elsewhere or followed by the same Bot's next one, the card says
//     so and stays until the person goes on: no other request ever takes its place under a press or under words being typed.
//   - The next card takes no answer in its first moment (useGateArm `after`): a second press was meant for the one before it.
//   - What was decided here stays said in the card's place until the person goes on: it never turns back into a question, however
//     long the lists take to hear of it.
//   - The keyboard stays in this place when the control that had it goes with its card (useKeptFocus): after an answer sent from here
//     on the way to the next question, else on the line that says what became of it; on a new card on the card itself, never on a
//     button of it. Focus anywhere else is left alone.
//   - A second tap never presses what the first one brought under the finger: the card sees to that itself (kit useLatePress).
import { refreshWaitingBot, useCore } from '@core';
import { Button, DecidedLine, ErrorState, focusCard, GateDraftKey, GateDrafts, keepDrafts, LinkButton, Panel, Row, Skeleton, Stack, useGateArm, useStrings, type DecidedView, type GateDraftStore } from '@kit';
import { useCallback, useEffect, useRef, useState, type FocusEvent } from 'react';
import { useBotView, useComputers, useDecideGate, useGateWhole, type Gate } from '../data';
import { links } from '../links';
import { activityBotName, decisionWasOurs, gateStateOf } from '../logic';
import { gateShowOf, gateViewOf, type GateSent } from '../model-adapters';
import strings from '../strings.en.json';
import { useUnusedAnswers, type UnusedAnswers } from './gate-sent';
import { Decision, GateCard, KeptAnswer } from './GateCard';
import { focusLost, holdsFocus, overlayOpen } from './paneFocus';
import { useOnline } from './useBotActivity';

/** A Bot that waits, and the request it waits with (core useBotsAwaitingDecision `gates`). */
export interface BotAskRef {
  readonly key: string;
  readonly gate: string;
}
export interface BotAskProps {
  asks: readonly BotAskRef[];
  /** The words of the page around it. */
  words: { next: string; open: string; unread: string };
}
type Kind = DecidedView['kind'];
interface Decided { readonly kind: Kind; readonly bot: string }

const idOf = (a: BotAskRef): string => `${a.key}\n${a.gate}`;
const keyOf = (id: string): string => id.slice(0, id.indexOf('\n'));
/** Whether the request the Bot names now is the one of this card: its id and generation, as core's list writes them (botGateIdOf). */
const isAsked = (gate: Gate, id: string): boolean => [gate.id, `${gate.id}:`, `${gate.id}:${gate.generation}`].includes(id.slice(id.indexOf('\n') + 1));
const DraftStore = GateDrafts.Provider;
/** Under a name the page-anatomy walk reads as a provider, as GateCard.tsx's: it follows the card inside. */
const DraftKeyProvider = GateDraftKey.Provider;

/** Whether the control of this place that held the keyboard has left the page, and nothing holds it since. */
function useKeptFocus() {
  const box = useRef<HTMLDivElement>(null);
  const was = useRef<Element | null>(null);
  const onFocus = useCallback((e: FocusEvent) => { was.current = e.target; }, []);
  const onBlur = useCallback((e: FocusEvent) => {
    // Another window in front, or a field that waits for its answer: the person did not leave it.
    if (e.relatedTarget === null && (holdsFocus(e.target) || e.target.matches(':disabled'))) return;
    was.current = null;
  }, []);
  const fellOff = useCallback(() => was.current !== null && !was.current.isConnected && focusLost() && !overlayOpen(), []);
  return { box, onFocus, onBlur, fellOff };
}

function OneAsk({ id, listed, after, place, kept, words, onDecided, onHeld, onDrawn }: {
  id: string;
  /** The lists still name it. */
  listed: boolean;
  /** Another request stood in this place before it. */
  after: boolean;
  place: { n: number; of: number; onPrevious: () => void; onNext: () => void } | undefined;
  kept: UnusedAnswers;
  words: BotAskProps['words'];
  onDecided: (id: string, d: Decided) => void;
  /** Its answer is on its way, or may have gone through: the card stays, whatever the lists say. */
  onHeld: (id: string | null) => void;
  /** Its card, or the way to read it again, stands there now. */
  onDrawn: () => void;
}) {
  const t = useStrings(strings);
  const key = keyOf(id);
  const online = useOnline();
  const view = useBotView(key);
  const { bot, refetch } = view;
  // Another request of the same Bot is not this card's: it gets one of its own.
  const gate = bot?.gate && isAsked(bot.gate, id) ? bot.gate : null;
  const decide = useDecideGate({ botKey: key, gate }, [view]);
  const [sent, onSent] = useState<GateSent | null>(null);
  const whole = useGateWhole(key, gate, () => void refetch());
  // With its words: a conversation started anew counts from 1 again, so the number alone may be another one's.
  const card = gate ? `${id}:${gate.summary}` : '';
  const armed = useGateArm(encodeURIComponent(card), { ready: whole?.read.k !== 'loading', after });
  const { keep } = useUnusedAnswers(kept, key);
  const show = gateShowOf(gateStateOf(decide.outcome, decide.code, sent !== null), sent, decisionWasOurs(decide.details, decide.idem));
  const name = bot ? activityBotName(bot) : '';
  const held = show.k === 'unknown' || decide.running;
  useEffect(() => { onHeld(held ? id : null); }, [held, id, onHeld]);

  // An answer from before this card was drawn may not know the request yet: read once more before it says that none waits.
  const since = useRef(Date.now());
  const gone = bot != null && gate === null;
  const fresh = view.dataUpdatedAt >= since.current;
  useEffect(() => { if (gone && !fresh) void refetch(); }, [gone, fresh, refetch]);
  // The lists name it no more: the Bot itself says whether it still waits.
  useEffect(() => { if (!listed) void refetch(); }, [listed, refetch]);
  // An answer sent from here that may have gone through, and the request is gone: that read settles it. When it fails too, the person
  // gets the way to ask again; never by itself, that could read without an end.
  const readBack = useRef(decide.readBack);
  readBack.current = decide.readBack;
  const [unsettled, setUnsettled] = useState(false);
  const settle = useCallback(() => {
    setUnsettled(false);
    void readBack.current().then((ok) => setUnsettled(!ok), () => setUnsettled(true));
  }, []);
  const unsure = gone && show.k === 'unknown';
  useEffect(() => { if (unsure) settle(); }, [unsure, settle]);

  const applied: Kind = sent === null || decide.proved !== true ? 'elsewhere' : sent === 'answer' ? 'answered' : sent;
  const kind: Kind | null = show.k === 'decided' ? show.kind : gone && fresh && !held ? applied : null;
  useEffect(() => {
    if (kind === null) return;
    refreshWaitingBot(key);
    onDecided(id, { kind, bot: name });
  }, [kind, id, key, name, onDecided]);

  const failed = (!bot || !gate) && (unsure ? unsettled : bot ? view.isError && view.errorUpdatedAt >= since.current : !view.isPending);
  const drawn = gate ? card : failed ? 'failed' : '';
  useEffect(() => { if (drawn !== '') onDrawn(); }, [drawn, onDrawn]);

  if (!bot || !gate) {
    if (failed) return <ErrorState size="compact" title={words.unread} error={view.error} onRetry={unsure ? settle : () => void refetch()} />;
    return <Skeleton rows={3} />;
  }
  return (
    <DraftKeyProvider value={card}>
      <GateCard
        key={card}
        bot={bot}
        change={decide}
        sent={sent}
        onSent={onSent}
        armed={armed}
        whole={whole}
        place={place}
        unavailable={online ? undefined : t('gate.offline')}
        onNotUsed={(answer) => keep({ card: id, bot: key, gate: gateViewOf(gate), answer })}
      />
    </DraftKeyProvider>
  );
}

function Asks({ asks, words }: BotAskProps) {
  // The reads of a Bot need its computer's address, which this read gives them.
  useComputers();
  const [at, setAt] = useState('');
  const [held, setHeld] = useState<string | null>(null);
  const [done, setDone] = useState<ReadonlyMap<string, Decided>>(new Map());
  const [kept] = useState<UnusedAnswers>(() => new Map());
  const [drafts] = useState<GateDraftStore>(() => new Map());
  const open = asks.map(idOf).filter((id) => !done.has(id));
  const [next = ''] = open;
  // The first one comes by itself; from then on only the person goes to another.
  if (at === '' && next !== '') setAt(next);
  const shown = held ?? (at || next);
  // Whether another request stood here before this one, however long ago (as BotPane.tsx).
  const [stood, setStood] = useState({ id: '', before: false });
  if (shown !== stood.id) setStood({ id: shown, before: stood.before || stood.id !== '' });
  const { unused, close } = useUnusedAnswers(kept, keyOf(shown));
  const onDecided = useCallback((id: string, d: Decided) => {
    setDone((was) => new Map(was).set(id, d));
    setAt(id);
    // What was typed and not sent goes with its question: it may hold a secret.
    keepDrafts(drafts, (key) => !key.startsWith(`${id}:`));
  }, [drafts]);
  const { box, onFocus, onBlur, fellOff } = useKeptFocus();
  const line = useRef<HTMLDivElement>(null);
  const toNext = useRef<HTMLButtonElement>(null);
  const onDrawn = useCallback(() => { if (box.current && fellOff()) focusCard(box.current, 'card'); }, [box, fellOff]);
  const decided = done.get(shown);
  useEffect(() => {
    if (!decided || !fellOff()) return;
    // Decided elsewhere, a key may still be meant for the question that was there: the line takes it, no button does.
    (decided.kind === 'elsewhere' ? line.current : (toNext.current ?? line.current))?.focus();
  }, [decided, fellOff]);
  if (shown === '') return null;
  const n = open.indexOf(shown);
  const beside = (step: 1 | -1) => setAt(open[(n + step + open.length) % open.length] ?? '');
  // A question the lists name no more, whose Bot does not answer: the others are not held up by it.
  const goOn = next !== '' && (decided !== undefined || (n < 0 && held === null));
  return (
    <DraftStore value={drafts}><div ref={box} onFocus={onFocus} onBlur={onBlur}><Stack gap={2}>
      {unused.map((a) => <KeptAnswer key={a.n} gate={a.gate} answer={a.answer} onClose={() => close(a.n)} />)}
      {decided ? (
        <Panel>
          <div ref={line} role="status" tabIndex={-1}>{/* reason: holds the conversation's own decided line, said once in the card's place */}
            {decided.bot && <strong>{decided.bot}</strong>}
            {decided.kind === 'once' || decided.kind === 'deny' ? <Decision kind={decided.kind} /> : <DecidedLine d={{ kind: decided.kind, tool: '', text: '' }} />}
          </div>
        </Panel>
      ) : (
        <OneAsk key={shown} id={shown} listed={n >= 0} after={stood.before} kept={kept} words={words} onDecided={onDecided} onHeld={setHeld} onDrawn={onDrawn} place={open.length > 1 && n >= 0 ? { n: n + 1, of: open.length, onPrevious: () => beside(-1), onNext: () => beside(1) } : undefined} />
      )}
      <Row wrap gap={2}>
        {goOn && <Button ref={toNext} literal variant="secondary" size="toolbar" onPress={() => setAt(next)}>{words.next}</Button>}
        <LinkButton literal variant="ghost" size="sm" href={links.item(keyOf(shown))}>{words.open}</LinkButton>
      </Row>
    </Stack></div></DraftStore>
  );
}

export function BotAsk({ asks, words }: BotAskProps) {
  // Another account or realm: nothing of the one before it stays, neither its card nor what was typed.
  const { account, realm, gen } = useCore();
  return <Asks key={`${account ?? ''}|${realm}|${gen}`} asks={asks} words={words} />;
}
