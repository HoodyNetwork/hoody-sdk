// While a restart or start that was pressed here goes on, nothing on the computer answers: what would open one of its
// programs is off until it answers again, a minute at most (core restartOff, the one place that says so). A tab opened by
// itself afterwards would be stopped by the browser.
import { restartOff, restartSilent, restartView, subscribeRestart, type RestartOp } from '@core';
import { useSyncExternalStore } from 'react';

export function useRestartOff(id: string): RestartOp | null {
  const on = () => restartOff(id);
  return useSyncExternalStore(subscribeRestart, on, on);
}

/** What the computer's page says under its state. 'off': its programs wait. 'silent': they can be tried, though it does not answer
 *  yet. 'over': it did not answer in time. 'slow': no restart was to be seen in time. Null: nothing. */
export function useRestartSays(id: string): 'off' | 'silent' | 'over' | 'slow' | null {
  const on = () => {
    if (restartOff(id)) return 'off';
    const slow = restartView(id).at === 'slow';
    return restartSilent(id) ? (slow ? 'over' : 'silent') : slow ? 'slow' : null;
  };
  return useSyncExternalStore(subscribeRestart, on, on);
}

/** For a list, whose rows' actions are made in one go: draws it again when one of its computers goes down or is back. */
export function useRestartsOff(ids: readonly string[]): void {
  const on = () => ids.filter((id) => restartOff(id)).join(' ');
  useSyncExternalStore(subscribeRestart, on, on);
}
