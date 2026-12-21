// Whether a two-step change may have gone through: a page lock of it, or core's own hold (a reload, another tab). The
// security checklist's two-step line says so on the web (SecuritySummary.tsx) and in the terminal (SecuritySummary.term.tsx)
// from this one answer, so neither offers Turn on or Start setup again over a change that may already be made.
import { useNewCodes, useSetGate, useStartSetup, useTurnOff, useVerifySetup } from '../data';
import { useOpLock } from './locks';

/** True while a two-step change (setup, new codes, turn off, the key-change gate) is held. */
export function useTwoStepPending(): boolean {
  const startSetup = useStartSetup();
  const verifySetup = useVerifySetup();
  const turnOff = useTurnOff();
  const newCodes = useNewCodes();
  const gate = useSetGate();
  const setupLock = useOpLock('setup');
  const codesLock = useOpLock('codes');
  const offLock = useOpLock('off');
  const gateLock = useOpLock('gate');
  return (
    setupLock === 'pending' ||
    codesLock === 'pending' ||
    offLock === 'pending' ||
    gateLock === 'pending' ||
    startSetup.pending ||
    verifySetup.pending ||
    turnOff.pending ||
    newCodes.pending ||
    gate.pending
  );
}
