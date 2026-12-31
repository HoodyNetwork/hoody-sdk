// The Email item's count in the left menu: unread mail across the shown realm's mailboxes, and the mailboxes
// as Jump to places. Read through core's one summary poller; parsed here.
import { useMailSummary } from '@core';
import type { NavCount } from '@kit';
import { parseSummary } from './summary';

type Place = NonNullable<NavCount['items']>[number];

/** One Jump to place per mailbox that has an address. */
function places(boxes: readonly { readonly id: string; readonly address: string | null }[]): Place[] {
  const out: Place[] = [];
  for (const m of boxes) if (m.address !== null) out.push({ id: m.id, label: m.address, to: `/mail?mb=${encodeURIComponent(m.id)}` });
  return out;
}

export default function useMailNavCount(): NavCount | null {
  const s = useMailSummary();
  const sum = s.data === null ? null : parseSummary(s.data);
  // Number(): the count is data, never words.
  return sum ? { total: Number(sum.unreadTotal), items: places(sum.mailboxes) } : null;
}
