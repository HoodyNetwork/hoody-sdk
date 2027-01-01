// The unread notices that need the person, for the shell's "Needs you" (shell/needNotices.tsx loads this file by itself, once there is
// something unread). The page's own rule (events.ts) and the page's own read: the same notices stand under "Needs you" there.
import { useNotices } from './data';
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

/** undefined while they are read; null where that failed: which ones there are is not known then. */
export function useNeedNotices(): readonly NeedNotice[] | null | undefined {
  const unread = useNotices('unread');
  if (unread.isPending) return undefined;
  if (!unread.data) return null;
  return unread.data.rows.flatMap((n): NeedNotice[] => {
    const ev = eventOf(n);
    if (n.read || ev.level !== 'needs') return [];
    // Auto-renew that is off asks for a switch, not for money; before the paid time is over Billing's row does not speak of it yet. A
    // rental that ends is in neither.
    const about = !n.from && n.title === 'Computer failed' ? 'failed' as const
      : / ended: auto-renew was off$/.test(n.title) ? 'renew' as const
      : ev.primary === 'funds' || /renewal not paid$/.test(n.title) || /^Server (in hold|hold period)/.test(n.title) ? 'payment' as const : undefined;
    return [{ id: n.id, title: n.title, line: noticeLead(plainMessage(n)), href: links.item(n.id), sign: SIGN[ev.kind], ...(about ? { about } : {}) }];
  });
}
