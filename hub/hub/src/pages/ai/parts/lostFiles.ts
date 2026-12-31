// The chats whose attached files went away with their text box (the chat was left, or could not be shown for a moment): the text is
// kept (kit attempts), the files are not, and the box says so once it is back. By the attempts' target. Memory only, as the files
// themselves were. Files are not carried over: a send still on its way when the box goes may have taken them, and a file that came
// back could be sent twice.
//   - It follows the chat's sends itself, whether this page shows the chat or not: a Board tile of the same chat sends too.
//   - A reload of the tab loses them too: the kept draft knows that there were some (filesStand).
import { filesStand, filesWereHere } from '@kit/agent/convComposer';
import { attemptsOf, subscribeAttempts, type SendAttempt } from './conversationAttempts';

/** `gone`: files in no message, said. `out`: only files of a message still on its way when the box went; they are gone only if that one
 *  is refused. `send`: the chat's last send as it was then, which tells it from a later one. */
interface Lost { k: 'gone' | 'out'; send: SendAttempt | null }
const chats = new Map<string, Lost>();
const readers = new Set<() => void>();
let off: (() => void) | null = null;

/** A chat's last send changed. Files on their way: refused, they are gone; taken, or no proof either way, nothing to say (the message
 *  holds them). Files gone: a later message going without them ends it. */
function follow(): void {
  let changed = false;
  for (const [target, x] of [...chats]) {
    const now = attemptsOf(target).send;
    if (now === x.send) continue;
    if (x.k === 'out' && now?.k === 'notSent') chats.set(target, { k: 'gone', send: now });
    else if (x.k === 'out' || now?.k === 'sending') chats.delete(target);
    else continue;
    changed = true;
  }
  if (changed) tell();
}

function tell(): void {
  if (chats.size > 0) off ??= subscribeAttempts(follow);
  else if (off) { off(); off = null; }
  for (const fn of [...readers]) fn();
}

export const lostFiles = {
  /** The box goes with files in it. `others`: one of them (or one still being read) is in no message. */
  add: (target: string, others: boolean): void => {
    const send = attemptsOf(target).send;
    chats.set(target, { k: others || send?.k !== 'sending' ? 'gone' : 'out', send });
    tell();
  },
  /** Files stand at the box now, or none does. */
  stand: filesStand,
  /** Said now? */
  shown: (target: string): boolean => {
    // Read while the box is drawn, so nobody is told: this answer is the first one there is.
    if (filesWereHere(target) && !chats.has(target)) {
      chats.set(target, { k: 'gone', send: attemptsOf(target).send });
      off ??= subscribeAttempts(follow);
    }
    return chats.get(target)?.k === 'gone';
  },
  /** Read, or files were added again. Files still on their way are not said yet, so nothing ends that. */
  drop: (target: string): void => { if (chats.get(target)?.k === 'gone') { chats.delete(target); tell(); } },
  subscribe: (fn: () => void): (() => void) => { readers.add(fn); return () => { readers.delete(fn); }; },
  /** Tests: forget them all. */
  clear: (): void => { chats.clear(); tell(); },
};
