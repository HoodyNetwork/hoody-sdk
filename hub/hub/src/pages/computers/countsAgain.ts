// The schedules of a computer were changed: the number beside Schedules in the left menu (counts.ts) is read again. A small file of its
// own, so that the Schedules page can say it without loading the reads of the Computers page.
import { queryClient } from '@core';

/** The counts of counts.ts by name, and the programs: a first schedule may have started the program that keeps it. */
export const SCHEDULE_COUNTS = ['timersTotal', 'scriptTimers', 'webTimers', 'webSaved', 'chatLoops', 'programs'] as const;

/** A read of the Computers page about this computer: its name, or undefined for every other. A read's key is 'hub' and three parts of the
 *  account, then 'src', its page, its name and what it was asked with (core/source.ts). */
export function computerReadOf(key: readonly unknown[], computer: string): unknown {
  const mine = key[0] === 'hub' && key[4] === 'src' && key[5] === 'computers' && (key[7] as { id?: string } | null)?.id === computer;
  return mine ? key[6] : undefined;
}

/** Asks again only what stands in the menu now; a count that nobody shows is asked for when it is shown next. */
export function scheduleCountsAgain(computer: string): void {
  void queryClient.invalidateQueries({ predicate: (q) => (SCHEDULE_COUNTS as readonly unknown[]).includes(computerReadOf(q.queryKey, computer)) });
}
