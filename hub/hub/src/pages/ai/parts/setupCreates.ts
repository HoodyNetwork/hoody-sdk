// A setup terminal create whose answer was lost is owned by its COMPUTER, not by the section that sent it (attempts bind to
// their target): the record is filed under the account and the computer (setupKey: project and computer id), outlives the section, a realm or computer
// switch and back, and holds the very terminal calls that sent it, so Check again reads THAT computer's terminal list whatever
// the section shows by then. While it is unknown, the setup button for that computer is off: only Check again (a read) settles it.
import type { TermApi } from '../api';
import type { SetupStep } from '../flows-claude';
import { createAttemptStore, type AttemptStore } from './attemptStore';
import { accountNow } from './closeAttempts';

/** The key a setup create is filed under: the account signed in (closeAttempts' accountNow, as attemptKey), then the
 *  computer (project and computer id). The account comes first: the record belongs to the account that sent the create,
 *  so another account shown in this tab on the same computer (a grant) never sees its band, never reads it back and is
 *  not held by it; the first account finds it again when it is shown again. Every reader builds the key HERE. */
export const setupKey = (project: string, computer: string): string => `${JSON.stringify(accountNow())}|${project}\n${computer}`;

export interface SetupCreate {
  /** The account that sent the create and the computer it went to (setupKey). */
  readonly key: string;
  /** The terminal number asked for. */
  readonly n: number;
  readonly step: SetupStep;
  /** The calls the create went out on (pinned to that computer). */
  readonly calls: TermApi;
  /** 'sending': the create is out (filed before it leaves, so a press from another section of the same computer waits);
   *  'unknown': the answer was lost; 'retry': a read found no terminal `n`, so the next press asks for `n` again (exclusive),
   *  never a new number; 'done' / 'failed': settled (the record is gone). */
  phase: 'sending' | 'unknown' | 'retry' | 'done' | 'failed' | 'dropped';
  failure?: 'there';
}

export type SetupCreates = AttemptStore<SetupCreate>;

export const createSetupCreates = (): SetupCreates => createAttemptStore<SetupCreate>();

/** The page's records: they outlive the section. */
export const setupCreates: SetupCreates = createSetupCreates();
