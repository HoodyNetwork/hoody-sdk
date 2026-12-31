// "Message a task": words for one of the Bot's running tasks. The agent has no way to reach a task itself, so the words go to the Bot, led
// by the task's name; the Bot passes them on at the task's next step. Sent once: a lost answer reads "may have been sent", and the
// drawer then offers only to look again or to dismiss, never a second send. A message the Bot dropped unposted is not
// delivered: the drawer says so in the voice page's words and the form stays, so a new send is a new message. While the Bot
// waits on its own approval, sending declines it (the agent declines a waiting approval for any message), and on its own
// question, sending skips it: the drawer says which before Send, in the main composer's words (Say.tsx gateNote). A request
// that arrives while the form is open holds the first Send back, as in every message box (kit gateSend). While the open list's last
// refresh failed, the task may have ended, and while the Bot's failed, such a request may not be shown: Send waits, said so, and
// what is written stays.
import { Band, Drawer, GATE_SEND, OutcomeBanner, TextField, useGateSend, useKeptWords, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
export { openTaskOf } from './MessageTask.pure';
import { heldAttempt, useHeldMessageTasks, useMessageTask, type Change, type Delegate, type TaskMessageAnswer } from '../data';
import { TASK_MESSAGE_MAX, plainLine, scrubSecrets, taskMessageText } from '../logic';
import strings from '../strings.en.json';
import { voiceWords } from '../voice/voiceWords';
import { DrawerFooter } from './Bits';
import s from './pane.module.css';

interface Props {
  /** The task the drawer is about; undefined = closed. */
  task: Delegate | undefined;
  onClose: () => void;
  send: Change<TaskMessageAnswer, { sessionId: string; text: string }>;
  /** The Bot waits on its own request: a message ends it (an approval is declined, a question skipped; `question`). */
  declines?: boolean;
  /** The request the Bot waits on is a question (a message skips it), not an approval. */
  question?: boolean;
  /** Which request that is, or null: one that arrives while the form is open holds the first Send back. */
  gateId?: string | null;
  /** The task comes from an open list whose last refresh failed (it may have ended since): Send waits, said so; what is
   *  written stays. */
  stale?: boolean;
  /** The Bot's own last refresh failed (a request it waits on now may not be shown, and a message ends it): the same, in the
   *  Bot's words. */
  botStale?: boolean;
  /** Why Send waits, as the main chat box says it (the browser is offline); said in place of the two above, which it causes. */
  waitWhy?: string | undefined;
  /** The task left the open list while this form held a message: it can't be sent any more (said), only read, copied or let go. */
  gone?: boolean;
  /** Whether the form holds words of the person's (not sent, on their way, or just sent), told as that changes. */
  onHolds?: (holds: boolean) => void;
}

type HostProps = {
  botKey: string;
  /** The Bot's identity: a message kept for a task that ended is that Bot's only. */
  uid?: string | undefined;
  task: Delegate | undefined;
  /** The task the address names (`msg`), open or not. */
  asked?: string | undefined;
  /** The open tasks were read and nothing is on its way: an address naming none of them, with no words kept, is let go. */
  settled?: boolean;
  onClose: () => void;
  reads: ReadonlyArray<{ refetch: () => unknown }>;
  declines?: boolean;
  question?: boolean;
  gateId?: string | null;
  stale?: boolean;
  botStale?: boolean;
  waitWhy?: string | undefined;
};
export function MessageTaskHost({ uid, asked, settled = false, ...props }: HostProps) {
  const { botKey, task, onClose } = props;
  const owner = `${botKey}|${uid ?? ''}`;
  // The task whose form holds the person's words: if it leaves the open list, the form stays with them until they are let go.
  const [held, setHeld] = useState<{ owner: string; task: Delegate } | null>(null);
  const gone = !task && held && held.owner === owner && held.task.sessionId === asked ? held.task : undefined;
  const shown = task ?? gone;
  // An address that names no open task opens nothing: let go, so it does not keep the task's own view hidden.
  const dead = asked !== undefined && !shown && settled;
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (dead) close.current();
  }, [dead]);
  return <TaskMessage key={`${owner}|${shown?.sessionId ?? ''}`} {...props} task={shown} gone={gone !== undefined} onHolds={(holds) => setHeld(holds && shown ? { owner, task: shown } : null)} />;
}

function TaskMessage({ botKey, task, onClose, reads, declines, question, gateId, stale, botStale, waitWhy, gone, onHolds }: Omit<HostProps, 'uid' | 'asked' | 'settled'> & Pick<Props, 'gone' | 'onHolds'>) {
  const send = useMessageTask(botKey, task?.sessionId ?? '', reads);
  return <MessageTaskDrawer task={task} onClose={onClose} send={send} declines={declines} question={question} gateId={gateId} stale={stale} botStale={botStale} waitWhy={waitWhy} gone={gone} onHolds={onHolds} />;
}

/** One unresolved message, shown on its own change so Stop tracking frees exactly this task's hold. Nothing when it is not unresolved. */
function PendingMessage({ botKey, sessionId, title }: { botKey: string; sessionId: string; title: string | undefined }) {
  const t = useStrings(strings);
  const send = useMessageTask(botKey, sessionId, []);
  if (send.outcome !== 'pending') return null;
  const name = title ? plainLine(scrubSecrets(title), 80) : t('task.pendingGone');
  return (
    <div className={s.pinned}>
      <OutcomeBanner kind="pending" /* noDetails: an unknown outcome has no rejection to show; the words say what to check */ title={t('task.pendingTitle', { title: name })} body={t('task.msgMaybeBody')} attempt={heldAttempt(send)} onDismiss={() => send.dismiss()} />
    </div>
  );
}

/**
 * Every message about a task of this Bot that may have been sent and is not settled, wherever the task is now (still listed, finished or
 * gone, after a reload): the Bot's pane keeps them in reach. The task whose form is open shows its own.
 */
export function PendingMessages({ botKey, tasks, openId }: { botKey: string; tasks: readonly Delegate[]; openId: string | undefined }) {
  const ids = useHeldMessageTasks(botKey);
  return (
    <>
      {ids
        .filter((id) => id !== openId)
        .map((id) => (
          <PendingMessage key={id} botKey={botKey} sessionId={id} title={tasks.find((d) => d.sessionId === id)?.title} />
        ))}
    </>
  );
}

export function MessageTaskDrawer({ task, onClose, send, declines = false, question = false, gateId = null, stale = false, botStale = false, waitWhy, gone = false, onHolds }: Props) {
  const t = useStrings(strings);
  // The request a Send was held back for: said in place of the standing note. The longer pause, because Enter held on the button
  // presses it again and again, and the press does not say so.
  const [heldFor, setHeldFor] = useState<string | null>(null);
  const maySend = useGateSend({ gateId, writing: () => task !== undefined, onHeld: setHeldFor, separateMs: GATE_SEND.heldKeyMs });
  // Why Send waits now: the browser is offline, or the Bot or the open list is out of date (one reason at a time, the cause first).
  const waits = waitWhy ?? (botStale ? t('bot.stale') : stale ? t('bg.stale') : undefined);
  // Not while Send waits: "Send again" would name a button that is off.
  const held = gateId !== null && heldFor === gateId && waits === undefined;
  const open = task !== undefined;
  const sessionId = task?.sessionId;
  // Each task its own words, from the opening of its form to the end of it; a reload finds them again. One on its way is the Bot's pane's.
  const [text, setText] = useKeptWords(open ? `bot:task:${sessionId ?? ''}` : null, {
    form: true, sending: send.running || send.outcome === 'pending' || (send.outcome === 'done' && typeof send.data?.dropped !== 'string'),
  });
  useEffect(() => {
    if (open) {
      setHeldFor(null);
      send.reset();
    }
    // A fresh form for each task the drawer opens on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sessionId]);
  const clean = text.trim();
  const tooLong = text.length > TASK_MESSAGE_MAX;
  // A dropped message was answered, but never reaches the task: it is not sent, and the form stays for a new one.
  const dropped = send.outcome === 'done' && typeof send.data?.dropped === 'string';
  const sent = send.outcome === 'done' && !dropped;
  // An unresolved message is not the form's to keep: the Bot's pane holds it (PendingMessages).
  const holds = open && clean !== '' && send.outcome !== 'pending';
  useEffect(() => {
    onHolds?.(holds);
    // Told on a change only (the callback is a new function each render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holds]);
  const close = () => {
    send.reset();
    onClose();
  };
  const title = task ? plainLine(scrubSecrets(task.title), 80) : '';
  return (
    <Drawer overlayId="bots-message-task-drawer" resizeKey="bots-message-task"
      isOpen={open}
      onOpenChange={(o) => !o && close()}
      size="md"
      title={t('task.msgTitle', { title })}
      subtitle={t('task.msgDesc')}
      dirty={clean !== '' && !sent}
      {...(send.running ? {} : { guardParams: ['msg'] })}
      footer={
        <DrawerFooter
          cancelLabel={sent ? t('ui.close') : t('ui.cancel')}
          submitLabel={sent ? t('ui.close') : t('task.msgSend')}
          busy={send.running}
          pending={send.outcome === 'pending'}
          isDisabled={!sent && (clean === '' || tooLong || send.outcome === 'pending' || waits !== undefined || gone)}
          onSubmit={() => {
            if (sent) return close();
            // Checked again at the press: the list may have gone out of date, or the browser offline, since the button drew.
            if (!task || waits !== undefined || gone || !maySend()) return;
            // It goes out now: the form no longer says that it was not sent.
            setHeldFor(null);
            void send.run({ sessionId: task.sessionId, text: taskMessageText(task, text) });
          }}
          note={
            <>
              {send.outcome === 'pending' && <OutcomeBanner kind="pending" /* noDetails: an unknown outcome has no rejection to show; the words say what to check */ title={t('task.msgMaybe')} body={t('task.msgMaybeBody')} attempt={heldAttempt(send)} onDismiss={() => send.dismiss()} />}
              {gone && !sent && !send.running && send.outcome !== 'pending' && <Band tone="warn" size="table" /* noDetails: the task ended, nothing failed */>{t('task.msgGone')}</Band>}
              {waits !== undefined && !gone && !sent && send.outcome !== 'pending' && <Band tone="warn" size="table" /* noDetails: why Send waits (offline, or a refresh failed: the Bot's page, its notice or the Tasks tab, carries its details), not a rejection */>{waits}</Band>}
              {declines && !gone && !sent && send.outcome !== 'pending' && <Band tone="warn" size="table" /* noDetails: what a send does, not a rejection */>{t(question ? (held ? 'say.heldQuestion' : 'say.skipsQuestion') : held ? 'say.heldDeclines' : 'say.declines')}</Band>}
              {/* A drop whose delivery is unknown never arrives here as dropped: it stays held (pending, Stop tracking only). */}
              {dropped && <OutcomeBanner kind="failed" /* noDetails: the Bot's answer names its reason, and the words say it */ title={voiceWords('textDropped', send.data?.dropped)} />}
              {send.outcome === 'failed' && <OutcomeBanner kind="failed" /* noDetails: the change keeps only the refusal's code and details, not the rejection; the form says plainly that nothing was sent */ title={t('task.msgFailed')} />}
              {sent && <p className={s.help}>{t(send.data?.queued ? 'task.msgQueued' : 'task.msgSent')}</p>}
            </>
          }
        />
      }
    >
      <div className={s.drawerForm}>
        <TextField
          label={t('task.msgLabel')}
          description={t('task.msgHelp')}
          multiline
          rows={5}
          value={text}
          onChange={setText}
          // Not while it is on its way either: words added then would not be in what was sent.
          isDisabled={sent || send.running || send.outcome === 'pending'}
          errorMessage={tooLong ? t('task.msgTooLong', { max: String(TASK_MESSAGE_MAX) }) : undefined}
        />
      </div>
    </Drawer>
  );
}
