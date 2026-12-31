// What a computer is doing now and what the person may do with it, for every list one picks a computer in: the buttons of its detail
// (ComputerPower.tsx) and the way at the end of its row. Nothing is sent from here: a press goes to the one host of the computers' "..."
// menu (kit/quick/ask), which asks before a stop and a restart, sends it and says what came of it.
import { useCallback, useEffect, useReducer } from 'react';
import { LIFECYCLE, restartView, settlingOf, subscribeRestart, useCan, useSettling, type ComputerShownState } from '@core';
import { quick } from '../quick/ask';
import { useStrings } from '../strings';
import type { PickRow } from './pick.pure';
import strings from './strings.en.json';

/** `resume`: the start of one that is paused. */
export type PowerOp = 'start' | 'resume' | 'stop' | 'restart';
/** `logs`: beside the restart of one that failed. `look`: reads the state again of one that gave no answer. */
export type PowerAct = PowerOp | 'logs' | 'look';

/** What each state offers, before the person's rights. An expired computer, one that is deleted or reinstalled has nothing. */
const ACTS: Partial<Record<ComputerShownState, readonly PowerAct[]>> = {
  running: ['restart', 'stop'], stopped: ['start'], paused: ['resume'], failed: ['restart', 'logs'], unknown: ['look'],
};
const GOES: Readonly<Record<string, PowerOp>> = { start: 'start', resume: 'resume', restart: 'restart', stop: 'stop', 'force-stop': 'stop' };

export interface ComputerPower {
  /** The change that is under way, wherever it was pressed; undefined: none, or it takes so long that a press counts again. */
  going: (id: string, shown: ComputerShownState | undefined) => PowerOp | undefined;
  /** The same as a word: "Restarting". */
  word: (op: PowerOp) => string;
  /** What this person may do with it now. */
  acts: (id: string, shown: ComputerShownState | undefined) => readonly PowerAct[];
  /** The way at the end of its row: Start, Resume or Restart of one that does not run. The list stays open. */
  way: (id: string, shown: ComputerShownState | undefined) => PickRow['way'];
}

export function useComputerPower(): ComputerPower {
  const t = useStrings(strings);
  const settling = useSettling();
  const [restarts, again] = useReducer((n: number) => n + 1, 0);
  useEffect(() => subscribeRestart(again), []);
  const [mayStart, mayStop, mayRestart] = [useCan('computers.actions.start'), useCan('computers.actions.stop'), useCan('computers.actions.restart')];

  // `settling` and `restarts` are what the two reads below go by: with them the rows are made anew.
  const going = useCallback((id: string, shown: ComputerShownState | undefined): PowerOp | undefined => {
    const change = settlingOf({ id, status: shown }, LIFECYCLE);
    if (change && !change.late) return GOES[String(change.value)];
    const v = restartView(id);
    // A press that only looks or waits has restarted nothing yet.
    if (v.at === 'working' && !v.elsewhere && v.doing !== 'looking' && v.doing !== 'waiting') return v.op;
    return shown === 'starting' ? 'start' : undefined;
  }, [settling, restarts]); // eslint-disable-line react-hooks/exhaustive-deps -- as said above

  const acts = useCallback((id: string, shown: ComputerShownState | undefined): readonly PowerAct[] => {
    if (!shown || going(id, shown)) return [];
    const may: Readonly<Record<PowerAct, boolean>> = { start: mayStart && quick.has(), resume: mayStart && quick.has(), stop: mayStop && quick.has(), restart: mayRestart && quick.has(), logs: true, look: true };
    return (ACTS[shown] ?? []).filter((a) => may[a]);
  }, [going, mayStart, mayStop, mayRestart]);

  const way = useCallback((id: string, shown: ComputerShownState | undefined): PickRow['way'] => {
    const op = shown === 'running' ? undefined : acts(id, shown).find((a) => a === 'start' || a === 'resume' || a === 'restart');
    return op && { label: t(`power.${op}`), onPress: () => quick.one(op, id), stays: true, quiet: true };
  }, [acts, t]);

  const word = useCallback((op: PowerOp) => t(`power.${op}.now`), [t]);
  return { going, word, acts, way };
}
