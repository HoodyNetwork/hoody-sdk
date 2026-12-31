// Whether a computer's terminal can run ssh as the computer's own user, with the keys and the known servers in their home.
//   - An older terminal has no word for it (or no such address at all): ssh runs there as root, and nothing else is sent.
//   - No answer, or none in time, counts as that too: the sentence in the window and what is sent come from this one answer.
import { boardSend } from '@core';
import { useEffect, useRef, useState } from 'react';
import type { BoardComputer } from '../computers';
import { boardTarget } from '../termSessions';

export const CAPABILITIES_PATH = '/api/v1/terminal/capabilities';
/** The one system user every computer has for the person. */
export const OWN_USER = 'user';
const WAIT_MS = 5000;

export async function readSshAs(computer: BoardComputer, signal?: AbortSignal): Promise<boolean> {
  const ac = new AbortController();
  const stop = () => ac.abort();
  if (signal?.aborted) stop();
  signal?.addEventListener('abort', stop);
  const late = setTimeout(stop, WAIT_MS);
  try {
    const a = await boardSend<{ features?: { ssh_user_switch?: unknown } | null } | null>({ kit: 'terminal', index: 1 }, 'GET', CAPABILITIES_PATH, { target: boardTarget(computer), signal: ac.signal });
    return a?.features?.ssh_user_switch === true;
  } catch {
    return false;
  } finally {
    clearTimeout(late);
    signal?.removeEventListener('abort', stop);
  }
}

/** The answer for the computer that is chosen now: `own` for the words (false until it is `known`), `ask` for a connection: it waits
 *  for the answer. */
export function useSshAs(computer: BoardComputer | null): { readonly own: boolean; readonly known: boolean; readonly ask: () => Promise<boolean> } {
  const [known, setKnown] = useState<{ key: string; own: boolean } | null>(null);
  const read = useRef<{ key: string; answer: Promise<boolean> } | null>(null);
  const key = computer ? [computer.project_id, computer.id, computer.server_name].join('/') : null;
  useEffect(() => {
    // An answer holds as long as its computer stays chosen and runs: one that comes back is asked again.
    if (!computer || key === null) { read.current = null; setKnown(null); return; }
    if (read.current?.key !== key) {
      setKnown(null);
      read.current = { key, answer: readSshAs(computer) };
    }
    let live = true;
    // Not aborted when the window goes: a connection already asked for still waits for it.
    void read.current.answer.then((own) => { if (live) setKnown({ key, own }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each computer that is chosen
  }, [key]);
  return {
    own: known !== null && known.key === key && known.own,
    known: known !== null && known.key === key,
    ask: () => (read.current && read.current.key === key ? read.current.answer : Promise.resolve(false)),
  };
}
