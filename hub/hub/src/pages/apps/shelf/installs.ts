// Install in one press, for the coding agents the run kit cannot fetch by itself: the press starts a conversation in which
// the computer's own agent installs the program, the way its maker says. Kept for the visit, per computer, so the shelf
// never says "not installed, Install" again right after the press; a start that never reached the agent is forgotten.
import { capture, type Target } from '@core';
import { startAgentConversation } from '@kit';
import { useRef, useSyncExternalStore } from 'react';

const asked = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;
const say = () => { version += 1; listeners.forEach((l) => l()); };
const keyOf = (cid: string | undefined, agent: string) => `${cid ?? ''} ${agent}`;

/** Whether an agent was given this install on this computer. */
export function useInstalling(): (cid: string | undefined, agent: string) => boolean {
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => version, () => version);
  return (cid, agent) => asked.has(keyOf(cid, agent));
}

/** How long after "Open" became "Install" under the finger a press still means Open. */
export const TURNED_MS = 1000;
/** Whether an agent was only just found missing: `turned(key, missing)` at every drawing keeps when that changed, `just(key)` in the
 *  press reads it. One that was missing when it was first drawn does not count as just found; one read again and missing again does. */
export function useJustMissing(): { turned: (key: string, missing: boolean) => void; just: (key: string) => boolean } {
  const was = useRef(new Map<string, { missing: boolean; since: number }>());
  return {
    turned: (key, missing) => {
      const p = was.current.get(key);
      if (p?.missing !== missing) was.current.set(key, { missing, since: p ? Date.now() : -Infinity });
    },
    just: (key) => { const p = was.current.get(key); return !!p?.missing && Date.now() - p.since < TURNED_MS; },
  };
}

/** One press, one start: a second press while it is out does nothing. `target`: the computer it was pressed for, where that can be
 *  another one than the top bar shows ("Add a tile"); without it, the shown one. True: the conversation opens. */
export function installByAgent(o: { cid: string | undefined; agent: string; text: string; source: string; target?: Target }): boolean {
  const key = keyOf(o.cid, o.agent);
  if (asked.has(key)) return false;
  asked.add(key);
  say();
  const on = o.target && o.target.container.id !== capture().target?.container.id ? o.target : undefined;
  return startAgentConversation({
    text: o.text, source: o.source,
    ...(on ? { computer: { id: on.container.id, project_id: on.project.id, server_name: on.container.server_name } } : {}),
    onStart: (how) => {
      if (how === 'notSent' ? !asked.delete(key) : asked.has(key)) return;
      if (how !== 'notSent') asked.add(key);
      say();
    },
  });
}

/** Tests: nothing asked. */
export const resetInstalls = (): void => { asked.clear(); say(); };
