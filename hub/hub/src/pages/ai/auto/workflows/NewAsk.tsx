// New workflow with AI: the drawer's first side. It starts an ordinary chat on the shipped workflow-editor agent, in
// the realm and computer the drawer opened on, with the person's words in its first message, then opens that chat. Nothing here saves
// anything: the agent saves through its own tool, on a card in the chat, and the chat owns everything after the press.
// The start follows the unknown-outcome rule, as New chat's (NewChat.tsx): it is sent once, a lost answer is unknown and never failed, Check again only reads, and
// only `opened` leaves this page. The start survives closing the drawer. While a start is unresolved the source form can't be opened (the
// drawer's switch holds it): the chat's opening closes the drawer, which would drop what was typed there. Only a New workflow drawer goes
// to a chat one started (New chat goes to its own, unless this drawer showed it unresolved). A chat an earlier start made that opens while
// this drawer holds words, on the form or in the ask box, waits behind Open it, which leaves through the drawer's guard, so it asks first;
// a start pressed here goes at once (the press set the form aside) until it ends without a chat.
import {
  Band, Button, Disclosure, Link, ReasonButton, Row, RowNote, Stack, TextField, useGo, useKeptWords, StartModel, useStartModel, useStarter, useStrings, type StartAt, type StartPhase, type Starter,
} from '@kit';
import { useEffect, useRef, useState } from 'react';
import { hostEnv } from '@core';
import { Lead } from '../../../../kit/calm';
import { useAgents } from '../../agents/data';
import { agentOwnModel, agentStartModel } from '../../agents/logic';
import { chatLink, links } from '../../links';
import { firstMessage, roomFor, WORKFLOW_AGENT } from './newAsk';
import { StarterBand, type StarterNote } from '../../settings/rules/StarterBand';
import strings from './New.strings.en.json';

type Note = StarterNote;
export interface NewAsk {
  model: ReturnType<typeof useStartModel>;
  text: string;
  setText(v: string): void;
  phase: StartPhase;
  starter: Starter | null;
  note: Note;
  setNote(n: Note): void;
  /** Why it can't start now, in words; '' when it can. */
  why: string;
  /** A start here is on its way or unresolved: the words are held. */
  busy: boolean;
  press(): void;
  /** The address of an earlier drawer's chat that opened while the source form held words; '' when none. */
  ready: string;
  /** Goes to `ready`, through the drawer's leave guard. */
  open(): void;
  /** Stop tracking an unknown start: settled, and no longer this drawer's. */
  stop(): void;
}

/** `at` null: nowhere to start from (the drawer moved off its computer or realm, or the computer isn't known). `stay`: the source form is
 *  showing (Make a copy… opened while an earlier drawer's start was on its way), so a chat that opens waits for the asking side.
 *  `formWords`: the source form holds what the person typed there. */
export function useNewAsk({ computer, at, stay, formWords, onLeave }: { computer: string; at: StartAt | null; stay: boolean; formWords: boolean; onLeave(href: string): void }): NewAsk {
  const t = useStrings(strings);
  const go = useGo();
  const { starter, state } = useStarter(at, 'workflow');
  const id = at?.computer.id;
  const phase = state.phase;
  // A start this drawer made, until it ends (its chat settled here, not sent, or Stop tracking): its chat is where the press goes, words or not.
  const mine = useRef(false);
  // The realm and computer the drawer opened on: showing another one moves nothing written here.
  const [on] = useState(() => `${at?.realm ?? ''}:${id ?? ''}`);
  const [text, setText] = useKeptWords(`workflow:new:${on}`, {
    form: true, sending: phase.k === 'waiting' || phase.k === 'starting' || phase.k === 'unknown' || (phase.k === 'opened' && mine.current),
  });
  const [said, setNote] = useState<Note>('none');
  // (stopped in another window: the same line as after Stop tracking here)
  const stopped = phase.k === 'none' && phase.stopped === true, note: Note = said === 'none' && stopped ? 'untracked' : said;
  const [ready, setReady] = useState('');
  useEffect(() => { if (phase.k === 'notSent' || stopped) mine.current = false; }, [phase, stopped]);
  // `opened` is the only phase that leaves, as New chat: settled first, so a phase that moved on does nothing.
  useEffect(() => {
    if (!starter || phase.k !== 'opened' || stay) return;
    const href = chatLink({ ...phase.ref, ...(id ? { id } : {}) });
    // A start not this drawer's while it holds words: going now would close this drawer and drop them unasked.
    const wait = !mine.current && (formWords || text.trim() !== '');
    if (!starter.settle(phase)) return;
    // Settled: this drawer's own start, if it was one, ended here.
    mine.current = false;
    if (wait) { if (href) setReady(href); else setNote('unlinked'); return; }
    setText('');
    if (href) onLeave(href); else setNote('unlinked');
  }, [starter, phase, stay, formWords, text, setText, id, go, onLeave]);
  const busy = phase.k === 'waiting' || phase.k === 'starting' || phase.k === 'unknown';
  const agents = useAgents(!stay && !!at, at?.realm);
  const start = agents.failed ? null : agentStartModel(agents.rows, WORKFLOW_AGENT);
  const model = useStartModel(stay ? null : at, { place: 'workflow', busy, start, own: agentOwnModel(agents.rows, WORKFLOW_AGENT) });
  const why = !starter ? t('new.start.unavailable', { computer })
    : !state.door.ok ? state.door.why || t('new.start.unavailable', { computer })
      : busy ? t('new.start.busy')
        : text.trim() === '' ? t('new.ai.empty')
          : roomFor(text) < 0 ? t('new.ai.long', { over: String(-roomFor(text)) }) : '';
  const press = () => {
    if (!starter || why !== '') return;
    model.request((now) => {
      setNote('none');
      setReady('');
      if (starter.start(firstMessage(text), { ...now.opts, agent: WORKFLOW_AGENT, strict: false, askFirst: true })) mine.current = true;
      else setNote('refused');
    });
  };
  // No onLeave: the drawer stays open until the page changes, so its guard asks about the form's words first.
  const open = () => { if (ready) go(ready); };
  const stop = () => { if (starter?.settle(phase)) { mine.current = false; setNote('untracked'); } };
  return { model, text, setText, phase, starter, note, setNote, why, busy, press, ready, open, stop };
}

export function AskPrimary({ ask, moved, computer }: { ask: NewAsk; moved: boolean; computer: string }) {
  const t = useStrings(strings);
  const why = moved ? t('new.moved', { computer }) : ask.why;
  if (why) return <ReasonButton variant="primary" reason={why}>{t('new.ai.write')}</ReasonButton>;
  return <Button variant="primary" onPress={ask.press}>{t('new.ai.write')}</Button>;
}

export function AskBody({ ask, computer, moved }: { ask: NewAsk; computer: string; moved: boolean }) {
  const t = useStrings(strings);
  // The dialog takes focus as it opens; the question is where the person starts, and where they land coming back from the form.
  const field = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // A web page: the textarea inside the field, a frame after the dialog's own focus. The terminal has no frames or DOM
    // query (both trapped there); its drawer focuses its first field itself.
    if (hostEnv().browserPage !== true) return;
    const f = window.requestAnimationFrame(() => field.current?.querySelector('textarea')?.focus());
    return () => window.cancelAnimationFrame(f);
  }, []);
  return (
    <Stack gap={4}>
      {moved && <Band tone="warn" size="table" /* noDetails: nothing was asked of the agent; the words say what changed */>{t('new.moved', { computer })}</Band>}
      <div ref={field}><Lead>
        <TextField
          label={t('new.ai.ask')}
          placeholder={t('new.ai.askEx')}
          value={ask.text}
          onChange={ask.setText}
          multiline
          rows={5}
          isDisabled={ask.busy}
          description={t('new.ai.body', { computer })}
        />
      </Lead></div>
      <StartModel labelled state={ask.model.controls} />
      {!moved && <StartBand ask={ask} computer={computer} />}
      <Disclosure title={t('new.ai.more')}>
        <Stack gap={2}>
          <RowNote>{t('new.ai.save')}</RowNote>
          <Row gap={1} wrap>
            <RowNote>{t('new.ai.agent', { agent: WORKFLOW_AGENT })}</RowNote>
            <Link href={links.agent(WORKFLOW_AGENT)}>{t('new.ai.agentEdit')}</Link>
          </Row>
        </Stack>
      </Disclosure>
    </Stack>
  );
}

/** What this start's phase says, in New chat's meanings (the AI tab's one starter band). */
function StartBand({ ask, computer }: { ask: NewAsk; computer: string }) {
  const t = useStrings(strings);
  return (
    <StarterBand
      phase={ask.phase}
      note={ask.note}
      why={ask.why}
      onPress={ask.press}
      onCheck={() => ask.starter?.check()}
      onStop={ask.stop}
      ready={ask.ready ? { text: t('new.start.ready', { computer }), open: t('new.open'), onOpen: ask.open } : null}
      words={{
        waiting: t('new.start.waiting', { computer }), starting: t('new.start.starting', { computer }),
        notSent: t('new.start.notSent'), notSentWhy: (why) => t('new.start.notSentWhy', { why }), again: t('new.start.again'),
        unknown: t('new.start.unknown', { computer }), unknownNoText: t('new.start.unknownNoText'),
        untracked: t('new.start.untracked'), unlinked: t('new.start.unlinked'), check: t('new.check'), stop: t('new.stop'),
      }}
    />
  );
}
