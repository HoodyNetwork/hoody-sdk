// The unread notices that need the person, for the shell's "Needs you" (shell/needNotices.tsx loads this file by itself, once there is
// something unread). The page's own rule (events.ts) and the page's own read: the same notices stand under "Needs you" there.
import { useNotices, type Notice } from './data';
import { eventOf } from './events';
import { links } from './links';
import { noticeLead, plainMessage } from './logic';
import { SIGN } from './sign';

export interface NeedNotice {
  id: string;
  title: string;
  /** Its first sentence. */
  line: string;
  href: string;
  sign: (typeof SIGN)[keyof typeof SIGN];
  /** What else in the Hub says the same, where that has a row of its own: the failed computer, or Billing's row (a payment that is
   *  due, or a server that stops because its auto-renew is off). */
  about?: 'failed' | 'payment' | 'renew';
}

/** What a notice that needs the person is about, where something else in the Hub may say it too; the page asks the same of one that is
 *  read by now. Auto-renew that is off asks for a switch, not for money; before the paid time is over Billing's row does not speak of it
 *  yet. A rental that ends is in neither. */
export function needAbout(n: Notice, ev = eventOf(n)): NeedNotice['about'] {
  if (ev.level !== 'needs' || n.from || n.global) return undefined;
  if (n.title === 'Computer failed') return 'failed';
  if (/ ended: auto-renew was off$/.test(n.title)) return 'renew';
  return ev.primary === 'funds' || /renewal not paid$/.test(n.title) || /^Server (in hold|hold period)/.test(n.title) ? 'payment' : undefined;
}

/** undefined while they are read; null where that failed: which ones there are is not known then. */
export function useNeedNotices(): readonly NeedNotice[] | null | undefined {
  const unread = useNotices('unread');
  if (unread.isPending) return undefined;
  if (!unread.data) return null;
  return unread.data.rows.flatMap((n): NeedNotice[] => {
    const ev = eventOf(n);
    if (n.read || ev.level !== 'needs') return [];
    const about = needAbout(n, ev);
    return [{ id: n.id, title: n.title, line: noticeLead(plainMessage(n)), href: links.item(n.id), sign: SIGN[ev.kind], ...(about ? { about } : {}) }];
  });
}
