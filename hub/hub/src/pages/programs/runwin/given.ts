// What one window hands to another as it opens. In memory only and taken once: a command and its variables can hold a secret, so
// they never stand in the address.
import type { Aside } from '../sandbox/useAdd';

let given: string | undefined;

/** A command typed elsewhere on the page, for the window that opens. */
export const giveCommand = (command: string): void => {
  given = command;
};

export const takeCommand = (): string | undefined => {
  const c = given;
  given = undefined;
  return c;
};

/** Everything typed in one of the two windows on its way to the other: "More settings in Keep", and back. */
export const toKeep: { current: Aside | null } = { current: null };
export const toRun: { current: Aside | null } = { current: null };

let fromRun = false;
export const leaveRun = (): void => {
  fromRun = true;
};
/** Whether Keep was opened out of Run a program, asked once per opening. */
export const cameFromRun = (): boolean => {
  const was = fromRun;
  fromRun = false;
  return was;
};
