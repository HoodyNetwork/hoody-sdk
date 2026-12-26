// The way on from a read a computer refused because it asks for a login (core/computer-login.ts): the action that opens the
// Hub's form, and one more read once the login was given, whichever notice or page it was given from.
import { useEffect, useRef } from 'react';
import { loginWanted, onLoginSaved, openLogin, useLoginRev } from '@core';

/** For a failed read's notice. `at`: the address that asked (`loginAt` of the read's error); undefined when the read failed
 *  for another reason. `again` reads once more after a login was given for that computer. The answer opens the form for that
 *  address, or is null while no login is wanted there. */
export function useComputerLogin(at: string | undefined, again?: () => unknown): (() => void) | null {
  useLoginRev();
  const run = useRef(again);
  run.current = again;
  useEffect(() => (at === undefined ? undefined : onLoginSaved((has) => { if (has(at)) void run.current?.(); })), [at]);
  const place = at === undefined ? null : loginWanted(at);
  return place ? () => openLogin(place) : null;
}
