// "Logs" of an opened app: every one runs in a terminal of its computer, which keeps what it wrote, also after it ended.
import { maskAddress } from '@core';
import { openOutside, type RowActionEntry } from '@kit';
import { useCallback } from 'react';
import { useLogsEntry } from '../../logs/links';
import { hrefFor } from '../launch/RowPrimary';
import type { OpenApp } from '../logic';

/** No entry while its terminal is not known (it is only just opening). */
export function useAppLogs(): (r: OpenApp | undefined) => RowActionEntry[] {
  const entry = useLogsEntry();
  return useCallback((r) => {
    const terminal = r && hrefFor(r, 'terminal');
    return entry(terminal ? { here: () => openOutside(terminal, { shownAs: maskAddress(terminal) }) } : null);
  }, [entry]);
}
