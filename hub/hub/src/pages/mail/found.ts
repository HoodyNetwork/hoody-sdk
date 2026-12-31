// The conversations the top bar's search finds: the Inbox's own search, asked once typing pauses (shell/bar/find loads
// this, never the page). Nothing typed: the newest in the Inbox.
import { formatRelative } from '@kit';
import type { FindReader } from '../../shell/bar/find/find.pure';
import { source, type ListParams } from './data';
import type { MessageRow } from './logic';

const MAX = 20;

export const useFound: FindReader = (query) => {
  const read = source.useQuery<{ items: readonly MessageRow[] }, ListParams>('threads', { folder: 'inbox', unread: false, att: false, ...(query ? { q: query } : {}) });
  if (!read.data || read.error) return null;
  return read.data.items.slice(0, MAX).map((m) => ({
    id: m.key, name: m.subject || m.from, to: `/mail?sel=${encodeURIComponent(m.key)}`, line: `${m.fromName ?? m.from}, ${formatRelative(m.at)}`, at: m.at,
  }));
};
