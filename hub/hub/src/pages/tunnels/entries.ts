// What one can do with a shared port, wherever its row stands: the page's list and the left menu. To disconnect a device is asked on
// the page alone, which knows how that goes on.
import { handleOfSel, portAddress, type Target } from '@core';
import { followPageLink, useGo, usePageLink, useStrings, type RowActionEntry } from '@kit';
import { portViewPath } from '../board/links';
import { useLogsEntry } from '../logs/links';
import { links } from './links';
import { hostPort, type TunnelRow } from './logic';
import strings from './strings.en.json';

/** Where the port is reached; empty where it has no address. */
export const addressOf = (row: TunnelRow, target: Target | null | undefined): string =>
  row.kind === 'expose' && row.port !== null && target ? portAddress(target.project, target.container, row.port) : row.kind === 'pull' && row.port !== null && row.addr ? hostPort(row.addr, row.port) : '';

export function usePortEntries(): (row: TunnelRow, at: { target: Target | null | undefined; handle: string }) => RowActionEntry[] {
  const t = useStrings(strings);
  const go = useGo();
  const board = usePageLink('board');
  const logs = usePortLogs();
  return (row, { target, handle }) => {
    const { port } = row;
    const address = addressOf(row, target);
    return [
      ...(address ? [{ id: 'copy', label: t('action.copy'), icon: 'copy' as const, hover: true, copy: address, onAction: () => undefined }] : []),
      ...(row.kind === 'expose' && port !== null && board && handle ? ['-' as const, { id: 'board', label: t('action.board'), icon: 'board' as const, onAction: () => {
        if (board.kind === 'hub') go(portViewPath({ handle: handleOfSel(handle), protocol: 'http', port }));
        else followPageLink(board, go);
      } }] : []),
      ...logs(row, handle),
    ];
  };
}

/** The entry "Logs" of a port the web reaches: the calls to its own address. A port only programs on the computer reach has no such log. */
export function usePortLogs(): (row: Pick<TunnelRow, 'kind' | 'port'>, handle: string) => RowActionEntry[] {
  const logs = useLogsEntry();
  return ({ kind, port }, handle) => logs(kind === 'expose' && port !== null && handle ? { computer: handle, behind: port, from: links.of(handle) } : null);
}
