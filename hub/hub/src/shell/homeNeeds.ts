// How many things wait for the person on Home: the rows Home lists under "Needs you", from the same readings. What is only new (an
// unread notice that asks nothing, a report) has no number here; the bell counts it.
import type { ShellData } from './context';
import { dueRows } from './needNotices.logic';

export interface HomeNeeds {
  /** Bots and chats that wait for an answer; a Feed's open question is one of them, its Bots ask it (`feeds`, feedAsks.ts). */
  chats: number;
  /** Computers that failed. */
  computers: number;
  /** Money that is missing. */
  payments: number;
  /** Notices that ask for something, and a server that stops because its auto-renew is off. */
  notices: number;
  /** Servers whose disk is almost full or full. */
  disks: number;
  all: number;
  /** A computer did not say what waits there: it can be more. */
  atLeast: boolean;
}

/** undefined while something has not answered yet: a first small number would grow before one's eyes. */
export function homeNeeds(d: ShellData, failed: number, disks = 0, feeds = 0): HomeNeeds | undefined {
  if (d.counting || d.bellCounting) return undefined;
  const due = dueRows(d.due);
  const payments = due.filter((x) => x.about === 'payment').length;
  const chats = (d.botsWaiting ?? 0) + (d.waitingChats?.length ?? 0) + feeds;
  const notices = due.length - payments + (d.needNotices?.length ?? 0);
  return { chats, computers: failed, payments, notices, disks, all: chats + failed + payments + notices + disks, atLeast: !!d.botsWaitingAtLeast || !!d.chatsAtLeast };
}
