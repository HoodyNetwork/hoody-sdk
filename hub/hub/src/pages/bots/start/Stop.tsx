// Stop beside what runs. It always asks first. A Bot's Stop is for the reply that ran when the question opened (the Bots page's own
// rule and words); a chat is opened only for the question, so nothing is held for a row nobody stops.
import { Button, ConfirmDialog, formatDateTime, LinkButton, useActiveConversationHold, useStrings, type ActiveSource, type ConvRef, type OutcomeLike } from '@kit';
import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import { useBotView, useFrozenTurn, useStopTurn, type BotRow } from '../data';
import { botLinks } from '../links';
import { markStop, useStoppedTurn } from '../stopMarks';
import { conversationSaysState } from '../task.logic';
import botStrings from '../strings.en.json';
import type { Work, WorkItem } from './useWork';
import strings from './start.strings.en.json';
import s from './start.module.css';

export function StopIt({ item, work }: { item: WorkItem; work: Work }) {
  const t = useStrings(strings);
  if (item.chat) return <ChatStop item={item} work={work} />;
  const bot = item.bot!;
  if (bot.status === 'queued') return null;
  // Only its agents run, and their chats are not listed here: each has its own Stop there.
  if (bot.status !== 'working') return <LinkButton literal variant="ghost" size="sm" href={botLinks.tab(bot.key, 'work')}>{t('stop.tasks')}</LinkButton>;
  return <BotStop bot={bot} />;
}

function StopButton({ name, onPress }: { name: string; onPress: () => void }) {
  const t = useStrings(strings);
  return <Button variant="secondary" size="sm" chip={false} aria-label={t('stop.of', { name })} onPress={onPress}>{t('stop.go')}</Button>;
}

function BotStop({ bot }: { bot: BotRow }) {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  const stopped = useStoppedTurn(bot.key);
  if (stopped !== undefined && !open) return <span className={s.quiet} role="status">{/* reason: the Stop is on its way */}{t('stop.stopping')}</span>;
  return (
    <>
      <StopButton name={bot.name} onPress={() => setOpen(true)} />
      {open && <BotStopAsk bot={bot} onClose={() => setOpen(false)} />}
    </>
  );
}

function BotStopAsk({ bot, onClose }: { bot: BotRow; onClose: () => void }) {
  const t = useStrings(botStrings);
  const view = useBotView(bot.key).bot;
  const stop = useStopTurn({ botKey: bot.key });
  const frozen = useFrozenTurn(true, bot.key, view == null ? undefined : (view.turnId ?? null));
  const turn = frozen?.turn ?? null;
  const later = frozen !== null && turn === null && view?.turnId != null;
  const moved = frozen !== null && turn !== null && view != null && (view.turnId ?? null) !== turn;
  return (
    <ConfirmDialog
      sign="bot"
      isOpen
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={t('bot.stopTitle', { name: bot.name })}
      body={later ? t('bot.stopLater') : frozen && turn !== null ? t(moved ? 'bot.stopMoved' : 'bot.stopAt', { time: formatDateTime(frozen.at) }) : t('bot.stopBody')}
      confirmIcon="stop"
      confirmLabel={t('bot.stopGo')}
      confirmDisabled={turn === null}
      busy={stop.running}
      outcome={stop.outcome === 'failed' || stop.outcome === 'pending' ? { kind: stop.outcome } : undefined}
      onCheck={() => stop.readBack()}
      onConfirm={() => {
        if (turn === null) return;
        const ended = markStop(bot.key, turn);
        void stop.run({ turnId: turn }).then((r) => {
          ended(r.outcome === 'done' && r.data?.matched !== false);
          if (r.outcome === 'done') onClose();
        });
      }}
    />
  );
}

function ChatStop({ item, work }: { item: WorkItem; work: Work }) {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  /** The turn whose Stop was taken, by when it began: a later turn of the same chat can be stopped again. */
  const [taken, setTaken] = useState<number>();
  if (taken === item.at && !open) return <span className={s.quiet} role="status">{/* reason: the Stop is on its way */}{t('stop.stopping')}</span>;
  return (
    <>
      <StopButton name={item.name} onPress={() => setOpen(true)} />
      {open && <ChatStopAsk item={item} work={work} onClose={() => setOpen(false)} onTaken={() => setTaken(item.at)} />}
    </>
  );
}

const NO_MARK = (): void => undefined;

/** The question alone, for a page that has its own button. */
export function StopAsk({ item, work, onClose }: { item: WorkItem; work: Work; onClose: () => void }) {
  return item.chat ? <ChatStopAsk item={item} work={work} onClose={onClose} onTaken={NO_MARK} /> : <BotStopAsk bot={item.bot!} onClose={onClose} />;
}

const NEVER = (): (() => void) => () => {};
const NOTHING = (): null => null;

function ChatStopAsk({ item, work, onClose, onTaken }: { item: WorkItem; work: Work; onClose: () => void; onTaken: () => void }) {
  const t = useStrings(strings);
  const chat = item.chat!;
  const target = work.targetOf(chat.computer ?? '');
  const ref = useMemo<ConvRef | null>(() => (chat.handle ? { computer: chat.handle, realm: chat.realm, sid: chat.sid } : null), [chat.handle, chat.realm, chat.sid]);
  const project = target?.project.id, id = target?.container.id, server = target?.container.server_name;
  const at = useMemo(() => (project && id ? { project, id, name: item.computer, ...(server ? { server } : {}) } : null), [project, id, server, item.computer]);
  const { source, opening } = useActiveConversationHold(ref, at);
  const snap = useSyncExternalStore(useCallback((fn: () => void) => (source ? source.subscribe(fn) : NEVER()), [source]), source ? source.snapshot : NOTHING);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<OutcomeLike>();
  const can = source !== null && snap !== null && source.can('stopTurn').ok;
  const over = !can && !busy && !outcome && snap !== null && conversationSaysState(snap);
  const go = async (from: ActiveSource) => {
    setBusy(true);
    setOutcome(undefined);
    const o = await from.stop('turn').catch(() => ({ k: 'unknown' as const }));
    setBusy(false);
    // A Stop already on its way, or a turn that ended meanwhile, is what was asked for.
    if (o.k === 'done' || (o.k === 'refused' && (o.code === 'stop_pending' || o.code === 'no_turn'))) { onTaken(); onClose(); return; }
    setOutcome(o.k === 'refused' ? { kind: 'failed', code: o.code } : { kind: 'pending' });
  };
  return (
    <ConfirmDialog
      sign="chat"
      isOpen
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={t('stop.title', { name: item.name })}
      body={over ? t('stop.chatOver') : !source && !opening ? t('stop.chatUnread') : t('stop.chatBody')}
      confirmIcon="stop"
      confirmLabel={t('stop.now')}
      confirmDisabled={!can}
      busy={busy}
      outcome={outcome}
      onCheck={() => Promise.resolve(source !== null && snap !== null && conversationSaysState(snap) && !source.can('stopTurn').ok)}
      onConfirm={() => { if (source && can) void go(source); }}
    />
  );
}
