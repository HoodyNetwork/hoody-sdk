// The shared ports for the left menu: names, states and links. Loaded, and read, only while the page is open, from the reads
// the page itself makes. Null: nothing is known (yet).
import { useCan } from '@core';
import { useSearchParam, useStrings } from '@kit';
import { useComputer, useTunnels } from './data';
import { usePortEntries } from './entries';
import { joinRows,maskIp, portOf } from './logic';
import { links } from './links';
import { openRow } from './setup';
import strings from './strings.en.json';

export function useMenuRows() {
  const t = useStrings(strings);
  const { data: c, target } = useComputer();
  const entries = usePortEntries();
  const r = useTunnels(!!c?.running, c?.id ?? '');
  const [sel] = useSearchParam('sel');
  const showPeer = useCan('account');
  if (!c?.running || r.overview.data !== 'running' || !r.snap) return null;
  const { rows, groups } = joinRows(r.snap.tunnels, r.snap.sessions, r.snap.bindings.list);
  const open = openRow(rows, sel);
  // Two devices may bring in the same port: then each says where it connects from, as its card on the page does.
  const from = (row: (typeof rows)[number]): string => {
    const peer = showPeer && rows.some((x) => x !== row && x.port === row.port) ? groups.find((g) => g.id === row.group)?.session.peer : null;
    return peer ? maskIp(peer) : '';
  };
  // A device that shares no port has nothing to do here but to be opened.
  const menuOf = (row: (typeof rows)[number]) => { const menu = entries(row, { target, handle: c.handle }); return menu.length ? { menu } : {}; };
  return [...rows].sort((x, y) => portOf(x) - portOf(y)).map((row) => ({
    ...menuOf(row),
    key: row.id,
    name: row.port === null ? t('kind.idle') : from(row) ? t('menu.portFrom', { port: row.port, from: from(row) }) : t('row.port', { port: row.port }),
    href: `${links.list}?sel=${encodeURIComponent(row.id)}`,
    current: row === open,
    sign: row.kind === 'expose' ? 'web' as const : row.kind === 'pull' ? 'lock' as const : 'laptop' as const,
    state: row.reconnecting ? 'soon' as const : 'running' as const,
    tip: t(`reach.${row.kind}`, { name: c.name || t('computer.this') }),
  }));
}
