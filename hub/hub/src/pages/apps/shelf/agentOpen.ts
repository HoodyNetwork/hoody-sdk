// Open for a coding agent, wherever the apps stand (the Apps page, a Board): its program is asked for after the press, and
// only the row of exactly its name opens. An answer for another computer than the one pressed on opens nothing.
import { useEffect, useRef, useState } from 'react';
import { AGENTS, agentItem, programOf } from '../agents';
import type { useAgentSearch } from '../data';
import type { Apps } from '../launch/useApps';

export type AgentAnswer = 'checking' | 'missing' | 'unchecked';

/** `onNot`: a press that opened nothing, its program not there or not found out; the place says so where it stands. */
export function useAgentOpen(a: Apps, asks: ReturnType<typeof useAgentSearch>, onNot?: (id: string) => void) {
  const not = useRef(onNot);
  not.current = onNot;
  const [answers, setAnswers] = useState<Record<string, AgentAnswer | undefined>>({});
  const cid = useRef(a.cid);
  cid.current = a.cid;
  const asking = useRef(new Set<string>());
  useEffect(() => { asking.current.clear(); setAnswers({}); }, [a.cid]);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => void (mounted.current = false); }, []);
  const open = async (id: string) => {
    const i = AGENTS.findIndex((x) => x.id === id);
    const x = AGENTS[i];
    if (!x || asking.current.has(id)) return;
    const on = cid.current;
    asking.current.add(id);
    setAnswers((m) => ({ ...m, [id]: 'checking' }));
    const r = await asks[i]?.refetch().catch(() => undefined);
    if (!mounted.current || cid.current !== on) return;
    asking.current.delete(id);
    const data = r && !r.error ? r.data : undefined;
    const c = data && !data.failed ? programOf(x, data.rows) : undefined;
    setAnswers((m) => ({ ...m, [id]: c ? undefined : !data || data.failed || data.partial || data.warming || data.warned ? 'unchecked' : 'missing' }));
    if (c) void a.latest.current.launch(agentItem(x, c), { opensIn: 'terminal' });
    else not.current?.(id);
  };
  return { answers, open: (id: string) => void open(id) };
}
