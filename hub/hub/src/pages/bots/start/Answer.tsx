// What waits for the person, answered outside its conversation by the very card the conversation has: an AI chat's and a task's by
// the kit's SourceGate, a Bot's own by the Bots page's BotAsk. A chat is held only while its card is the one shown; what may be
// allowed is the conversation's own word.
import { computerHandle } from '@core';
import { ChatLinkHost, DecidedLine, GateAsker, GateComputer, Link, LinkButton, Row, Skeleton, SourceGate, Stack, useActiveConversationHold, useGateArm, useGo, useStrings, type ActiveSource, type ConvRef } from '@kit';
import { Suspense, useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useBoardAdd } from '../../board/useBoardAdd';
import { computerTarget, useBotView, useDelegates, useTaskComputer } from '../data';
import { BotAsk } from '../links';
import type { BotAskRef } from '../parts/BotAsk';
import { cannotRead, conversationSaysState } from '../task.logic';
import type { Work, WorkItem } from './useWork';
import strings from './start.strings.en.json';
import s from './start.module.css';

/** Under plain names the page-anatomy walk reads as providers, as in the conversation. */
const ComputerProvider = GateComputer.Provider;
const AskerProvider = GateAsker.Provider;

/** The Bots' card is fetched with the page, not after the first question is known. */
void import('../parts/BotAsk').catch(() => undefined);

/** While a question is read its box says so: grey lines alone come late and leave it empty for a moment. */
function Coming() {
  const t = useStrings(strings);
  return <Stack gap={2}><p className={s.quiet} role="status">{/* reason: the box's one line until its question is there */}{t('waits.reading')}</p><Skeleton rows={3} /></Stack>;
}

/** The answer card of one waiting thing.`here`: the lists still name it. */
export function Answer({ item, here, work }: { item: WorkItem; here: boolean; work: Work }) {
  const t = useStrings(strings);
  if (item.chat) {
    const target = work.targetOf(item.chat.computer ?? '');
    return (
      <ConvAsk
        handle={item.chat.handle ?? ''} realm={item.chat.realm} sid={item.chat.sid} name={item.computer} href={item.href}
        id={target?.container.id ?? ''} project={target?.project.id ?? ''} server={target?.container.server_name ?? ''}
        {...(item.chat.origin?.ref ? { worksOn: null } : {})}
      />
    );
  }
  const bot = item.bot!;
  if (bot.status === 'waiting') return bot.ownStatus ? <TaskWait item={item} /> : <BotWait item={item} here={here} />;
  return <Plain why={t(bot.status === 'paused' ? 'waits.limitWhy' : 'waits.groupsWhy')} label={t(bot.status === 'paused' ? 'waits.write' : 'waits.letIn')} href={item.href} />;
}

function Plain({ why, label, href }: { why: string; label: string; href: string }) {
  return (
    <div className={s.plainAsk}>
      <p>{why}</p>
      <LinkButton literal variant="secondary" href={href}>{label}</LinkButton>
    </div>
  );
}

/** The Bot's own request. The list may not name it yet: the Bot itself does. */
function BotWait({ item, here }: { item: WorkItem; here: boolean }) {
  const t = useStrings(strings);
  const key = item.bot!.key;
  const view = useBotView(key);
  const g = view.bot?.gate;
  const now = item.ask ?? (g ? { key, gate: `${g.id}:${g.generation}` } : undefined);
  const [met, setMet] = useState<BotAskRef>();
  if (!met && now) setMet(now);
  if (!met) return view.isPending ? <Coming /> : <Plain why={t('waits.unread')} label={t('waits.open')} href={item.href} />;
  return (
    <Suspense fallback={<Coming />}>
      <BotAsk asks={here && now ? [now] : []} words={{ next: t('waits.next'), open: t('waits.open'), unread: t('waits.unread') }} />
    </Suspense>
  );
}

/** One of the Bot's tasks waits: its own conversation's card, with the Bot's name on it. */
function TaskWait({ item }: { item: WorkItem }) {
  const t = useStrings(strings);
  const bot = item.bot!;
  const { delegates, isPending } = useDelegates(bot.key, bot.uid);
  const waiting = delegates.find((d) => d.state === 'waiting');
  const [met, setMet] = useState(waiting);
  if (!met && waiting) setMet(waiting);
  if (!met) return isPending ? <Coming /> : <Plain why={t('waits.taskWhy')} label={t('waits.openTask')} href={item.href} />;
  const target = computerTarget(bot.computerId);
  return (
    <AskerProvider value={{ name: bot.name, task: met.title, why: t('waits.taskWhy') }}>
      <ConvAsk
        handle={computerHandle({ id: bot.computerId, name: item.computer })} realm={bot.realm} sid={met.sessionId} name={item.computer} href={item.href}
        id={bot.computerId} project={target.project.id} server={target.container.server_name ?? ''} worksOn={met.computerId}
      />
    </AskerProvider>
  );
}

/** `worksOn`: the computer a Bot's task runs on, when the conversation is a task's; '' or left out: the conversation's own; null: a
 *  task whose computer is not known here, so its paths are only copied. */
function ConvAsk({ handle, realm, sid, name, href, id, project, server, worksOn = '' }: { handle: string; realm: string; sid: string; name: string; href: string; id: string; project: string; server: string; worksOn?: string | null }) {
  const t = useStrings(strings);
  const go = useGo();
  const ref = useMemo<ConvRef | null>(() => (handle ? { computer: handle, realm, sid } : null), [handle, realm, sid]);
  const at = useMemo(() => (id && project ? { project, id, name, ...(server ? { server } : {}) } : null), [project, id, name, server]);
  const { source, opening } = useActiveConversationHold(ref, at);
  const taskAt = useTaskComputer(worksOn ?? '', at);
  const runs = worksOn === null ? null : taskAt;
  const boardAdd = useBoardAdd(runs);
  return (
    <Stack gap={2}>
      <ComputerProvider value={name}>
        {source && at
          ? <ChatLinkHost value={{ chat: at, runs, realm, openHub: go, boardAdd }}><Live source={source} /></ChatLinkHost>
          : opening ? <Coming /> : <p className={s.quiet}>{t('waits.chatUnread')}</p>}
      </ComputerProvider>
      <Row><Link variant="nav" href={href}>{t('waits.open')}</Link></Row>
    </Stack>
  );
}

function Live({ source }: { source: ActiveSource }) {
  const t = useStrings(strings);
  useEffect(() => { source.watch('stream', 'focused'); }, [source]);
  const snap = useSyncExternalStore(useCallback((fn: () => void) => source.subscribe(fn), [source]), source.snapshot);
  const armed = useGateArm(snap.gates.map((g) => `${g.ref.id}:${g.ref.generation}`).join(' '));
  const g = snap.gates[0];
  if (g) {
    return (
      <SourceGate
        key={g.ref.id} source={source} g={g} snap={snap} stopping={snap.activity?.phase === 'stopping'} canStop={false} typing armed={armed}
        onAnswer={(gate, a) => { void source.answer(gate.ref, a); }}
      />
    );
  }
  if (cannotRead(snap)) return <p className={s.quiet}>{t('waits.chatUnread')}</p>;
  if (!conversationSaysState(snap)) return <Coming />;
  const last = snap.blocks.findLast((b) => b.k === 'decided');
  return <div role="status">{/* reason: the conversation's own decided line, in the card's place */}{last?.k === 'decided' ? <DecidedLine d={last.d} /> : t('waits.answered')}</div>;
}
