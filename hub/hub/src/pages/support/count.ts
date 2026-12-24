// The Support nav count: tickets with an unread reply across every status,
// closed included, read page after page of the unfiltered list (limit 50, at most 4 pages). Null while a page is
// pending or refused, or when the bound is reached with a cursor still set: no badge is shown then, never a number the
// reader could not complete. A re-read that fails for a passing reason (the network, a busy API) keeps the last
// complete count. It reads again when the page is shown and when the window regains focus; a terminal, which tells of
// neither, reads it again every minute while the count is read (data.ts useCountPages).
import type { NavCount } from '@kit';
import { useCountPages } from './data';
import { unreadCount, unreadIds } from './logic';

export function useUnreadCount(): number | null {
  const { account, pages } = useCountPages();
  if (!account) return null;
  return unreadCount(pages);
}

/** The unread tickets themselves, from the same reads (the page's Mark all read): null wherever the count is. */
export function useUnreadIds(): readonly string[] | null {
  const { account, pages } = useCountPages();
  return account ? unreadIds(pages) : null;
}

export default function useSupportNavCount(): NavCount | null {
  const n = useUnreadCount();
  return n === null ? null : { total: n };
}
