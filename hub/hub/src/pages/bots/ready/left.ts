// An Add that broke off, per ready-made Bot: closing the drawer or leaving the page keeps what was sent, so the next Add of
// that Bot offers Go on instead of making a second one. In memory only, never stored: it goes when it is finished or given
// up, when the account goes and when the Hub closes.
import { capture, keepsChanges, onBump } from '@core';
import type { Told } from './add.logic';
import type { AllSaid } from './asks';
import type { AddInput, AddResult } from './create';

export type Unfinished = Extract<AddResult, { state: 'unfinished' }>;
/** `lost`: the call ended with no answer, so nobody knows how far it came. `wentOn`: this is what a Go on came back with.
 *  `said`: the form as the person left it, for another Bot with the same answers. `made`: one of its calls had begun to put files
 *  there or to make the Bot, so a Bot of that name is this Add's own; without it, one that is there now is somebody else's. */
export interface Broken {
  readonly said?: AllSaid;
  readonly made?: boolean;
  readonly at: 'stopped';
  readonly input: AddInput;
  readonly told: Told;
  readonly result: Unfinished | 'lost';
  readonly refused: string | null;
  readonly wentOn: boolean;
}

const left = new Map<string, Broken>();

// Core's own rule: another account or a sign-out drops what was under way.
onBump((reason) => {
  if (!keepsChanges(reason)) left.clear();
});

/** Where the Add of one ready-made Bot is kept: under this account and this realm, for Go on makes the Bot in the realm
 *  that is shown. */
export function leftKey(bot: string): string {
  const { account, realm } = capture();
  return `${account ?? ''}|${realm}|${bot}`;
}
export const leftOf = (key: string): Broken | null => left.get(key) ?? null;
/** null: nothing is left to go on with. */
export function keepLeft(key: string, what: Broken | null): void {
  if (what === null) left.delete(key);
  else left.set(key, what);
}
/** Tests: as after a fresh start. */
export const forgetLeft = (): void => left.clear();
