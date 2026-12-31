// An agent's question, answered in the bar's window, and the Stop of its turn. Both go through the chat's own source, held only while
// the window shows them: the same card, the same rules and the same one answer as in the chat itself.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useCore } from '@core';
import { ChatLinkHost, GateAsker, SourceGate, Spinner, attemptTarget, useActiveConversationHold, useConvComposer, useGateArm, useGo, type ActiveSource, type ShownComputer } from '@kit';
import { NotUsedCard } from '@kit/agent/NotUsedCard';
import { useNotUsed } from '@kit/agent/notUsed';
import { gateIdOf } from '@kit/agent/source';
import { useStrings } from '@kit/strings';
import type { ChatAt } from './useNow';
import { useServer } from './useServer';
import type { StopSays } from './parts';
import { StopLine } from './StopLine';
import strings from './strings.en.json';
import s from './now.module.css';

/** The chat's source, held while this is shown; nothing is opened before its computer's server is known (useServer.ts). */
function useChatSource(chat: ChatAt): ReturnType<typeof useActiveConversationHold> & { at: ShownComputer | null } {
  const { server, reading } = useServer(chat.at);
  const at = useMemo<ShownComputer | null>(() => (server ? { project: chat.at.project, id: chat.at.id, name: chat.at.name, server } : null), [server, chat.at.project, chat.at.id, chat.at.name]);
  const { source, opening } = useActiveConversationHold(at ? chat.ref : null, at);
  return { source, opening: opening || (!at && reading), at };
}

const Asker = GateAsker.Provider;

function Cards({ source, chat, at }: { source: ActiveSource; chat: ChatAt; at: ShownComputer | null }) {
  const t = useStrings(strings);
  const go = useGo();
  const snap = useSyncExternalStore(source.subscribe, source.snapshot);
  useEffect(() => { source.watch('stream', 'visible'); }, [source]);
  const unused = useNotUsed(source, snap.blocks);
  // One card gone and another in its place: a press meant for the first answers nothing.
  const armed = useGateArm([...unused.cards.map((k) => `unused:${k.key}`), ...snap.gates.map(gateIdOf)].join(' '));
  const had = useRef(false);
  if (snap.gates.length > 0) had.current = true;
  if (!snap.gates.length && !unused.cards.length) {
    if (!had.current && !snap.meta) return <Spinner />;
    return <p className={s.said} role="status">{t(had.current ? 'sent' : 'gone')}</p>;
  }
  return <ChatLinkHost value={{ chat: at, sid: chat.ref.sid, realm: chat.ref.realm, openHub: go }}>
    {unused.cards.map((k) => <NotUsedCard key={k.key} typed={k.typed} typing={false} onClose={() => { if (armed()) unused.close(k.key); }} />)}
    {/* One at a time, as everywhere: the next one comes when this one is answered. */}
    {/* The row above names the chat and the group says that it needs the person: the card says only what is asked. */}
    <Asker value={{ name: t('agent.who') }}>{snap.gates.slice(0, 1).map((g) => <SourceGate key={gateIdOf(g)} source={source} g={g} snap={snap} stopping={false} canStop={false} typing={false} armed={armed} onAnswer={unused.answer} />)}</Asker>
  </ChatLinkHost>;
}

export function ChatAnswer({ chat }: { chat: ChatAt }) {
  const t = useStrings(strings);
  const { source, opening, at } = useChatSource(chat);
  if (source) return <Cards source={source} chat={chat} at={at} />;
  return opening ? <Spinner /> : <p className={s.said}>{t('unread')}</p>;
}

function Stopping({ source, chat, name, onClose }: { source: ActiveSource; chat: ChatAt; name: string; onClose: () => void }) {
  const account = useCore().account ?? '';
  const c = useConvComposer(source, attemptTarget(account, chat.at.id, chat.ref.realm, chat.ref.sid));
  const [pressed, setPressed] = useState(false);
  const running = !!source.snapshot().facts.turn;
  const k = c.attempts.stop?.k;
  const says: StopSays = k === 'refused' ? 'failed' : k === 'unknown' ? 'unknown' : pressed ? (running ? 'sending' : 'done') : running ? 'ask' : source.snapshot().meta ? 'ended' : 'reading';
  return <StopLine name={name} says={says} can={c.stopCap.ok && !c.stopHeld} onStop={() => { setPressed(true); c.stop(); }} onClose={onClose} />;
}

export function ChatStop({ chat, name, onClose }: { chat: ChatAt; name: string; onClose: () => void }) {
  const { source, opening } = useChatSource(chat);
  if (source) return <Stopping source={source} chat={chat} name={name} onClose={onClose} />;
  return <StopLine name={name} says={opening ? 'reading' : 'failed'} can={false} onStop={() => {}} onClose={onClose} />;
}
