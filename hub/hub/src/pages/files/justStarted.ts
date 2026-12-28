// A computer runs before its programs answer: for a while after its start the proxy in front of it says that it gives no answer.
// Files knows a start when its list of computers shows one running that it showed off before. For START_WAIT_MS after that a
// folder read with no answer is part of the start: the pane says that the computer is starting and asks again every
// START_ASK_MS. After that, and for a computer whose start Files did not see, the read is a failed one like any other.
import { computerState, reachOf } from '@core';
import { useEffect, useReducer, useState } from 'react';

export const START_WAIT_MS = 180_000;
export const START_ASK_MS = 5_000;

const ran = new Map<string, boolean>();
const began = new Map<string, number>();

/** Told of every list of computers Files shows. */
export function noteStarts(rows: readonly { readonly id: string; readonly status: string }[]): void {
  for (const { id, status } of rows) {
    const runs = computerState(status) === 'running';
    if (!runs) began.delete(id);
    else if (ran.get(id) === false) began.set(id, Date.now());
    ran.set(id, runs);
  }
}

/** What is left of the wait. A clock set back ends it. */
const leftOf = (id: string): number => {
  const gone = Date.now() - (began.get(id) ?? -Infinity);
  return gone >= 0 ? START_WAIT_MS - gone : 0;
};

/** Nothing answered, or something in front of the computer said that it can't be asked now. */
function noAnswer(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return reachOf(error) === 'unreachable' || status === 502 || status === 503;
}

interface FolderRead { readonly isError: boolean; readonly error: unknown; readonly data: unknown; readonly isFetching: boolean; readonly refetch: (o?: { cancelRefetch?: boolean }) => unknown }

/** Whether this computer's folder read waits for a start; asks again meanwhile. */
export function useStartWait(id: string, running: boolean, { isError, error, data, isFetching, refetch }: FolderRead): boolean {
  const [waited, setWaited] = useState(false);
  const [, look] = useReducer((n: number) => n + 1, 0);
  const failed = isError && noAnswer(error);
  // Asking again clears the failure until the next answer: the pane keeps what it says.
  const waits = running && (failed || (waited && isFetching && data === undefined)) && leftOf(id) > 0;
  useEffect(() => { setWaited(waits); }, [waits]);
  const due = waits && !isFetching;
  useEffect(() => {
    if (!due) return undefined;
    const timer = setTimeout(() => { if (leftOf(id) > 0) void refetch({ cancelRefetch: false }); else look(); }, Math.min(START_ASK_MS, Math.max(0, leftOf(id))));
    return () => clearTimeout(timer);
  }, [due, id, refetch]);
  return waits;
}
