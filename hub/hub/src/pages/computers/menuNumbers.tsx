// The numbers beside the rows under an opened computer in the left menu. The shell loads this only while a computer that runs stands
// open there. Where each number comes from (browsers/menuNumber.tsx has the one on Browsers):
//   Programs    those of the person that run, as Programs & addresses lists them: the computer's list of programs, one small answer that
//               starts nothing, and what listens beside them, from the last answer the computer's page had
//   Schedules   all that the Schedules page lists; a kind is asked for only where its program runs already
//   Terminals   the last answer the computer's page had; nothing is asked
import { useLayoutEffect } from 'react';
import type { Target } from '@core';
import { ownRunning, terminalsOf, useProgramsCounted, useRuntimeKnown, useScheduleCount } from './counts';

export interface ComputerNumbers {
  programs?: number | undefined;
  /** There may be more programs than that. */
  programsAtLeast?: boolean | undefined;
  /** One of the person's own programs has failed. */
  failed?: boolean | undefined;
  schedules?: number | undefined;
  /** There may be more schedules than that. */
  schedulesAtLeast?: boolean | undefined;
  terminals?: number | undefined;
}

/** Draws nothing: it tells the rows their numbers, so a row never changes its place or loses the focus when one arrives. */
export function NumbersOf({ target, onNumbers }: { target: Target; onNumbers: (n: ComputerNumbers) => void }) {
  const { id, server_name } = target.container;
  const at = { id, project_id: target.project.id, ...(server_name ? { server_name } : {}) };
  const all = useProgramsCounted(at);
  const runtime = useRuntimeKnown(id);
  const { n: schedules, atLeast: schedulesAtLeast } = useScheduleCount(at, all) ?? {};
  const { n: programs, atLeast: programsAtLeast } = (all && ownRunning(all, runtime)) ?? {};
  const terminals = terminalsOf(runtime.data);
  const failed = all?.some((p) => !p.system && p.state === 'failed');
  useLayoutEffect(() => {
    onNumbers({ programs, programsAtLeast, failed, schedules, schedulesAtLeast, terminals });
  }, [onNumbers, programs, programsAtLeast, failed, schedules, schedulesAtLeast, terminals]);
  return null;
}
