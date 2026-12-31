// What a browser of the farm does now, in words, and the looks that keep it true.
import { useEffect, useRef } from 'react';
import { hostEnv } from '@core';
import { formatElapsed, useStrings } from '@kit';
import { glanceAll, type Entry } from './data';
import { useLookAtWork } from './agent/working';
import { address, agentIn, doingOf, usedAgo, type Address, type Doing, type Item } from './logic';
import strings from './strings.en.json';

export const LAMP = { waits: 'needs', works: 'working', failed: 'failed', free: undefined, off: undefined } as const;

type Seen = Pick<Item, 'available' | 'entry'>;
/** What it does, in words. `state`: the word where it does none of these. `who`: which chat works in it, for a place that does not
 *  show the chat's name beside the words. */
export function useDoing() {
  const t = useStrings(strings);
  return (row: Seen & { state?: string }): { doing: Doing; words: string; who?: string } => {
    const doing = doingOf(row);
    const session = row.entry?.session;
    if (doing === 'waits') return { doing, words: t(session?.handoff?.challenge ? 'captcha' : session?.handoff?.approval ? 'approval' : 'person') };
    const agent = doing === 'works' ? agentIn(row.entry) : undefined;
    if (agent) return { doing, words: agent.steps ? t('agentStep', { n: agent.steps }) : t('agentWorks'), who: t('agentHere', { name: agent.name }) };
    const ago = doing === 'works' ? usedAgo(row.entry) : undefined;
    if (ago !== undefined) return { doing, words: t('usedAgo', { count: ago }) };
    if (doing === 'works' && session?.state === 'running' && session.use) return { doing, words: t('agentWorks'), ...(session.use.agents > 0 ? { who: t('agents', { count: session.use.agents }) } : {}) };
    if (doing === 'free') return { doing, words: (session?.use?.unused ?? 0) >= 60 ? t('freeFor', { time: formatElapsed(session?.use?.unused ?? 0) }) : t('free') };
    return { doing, words: row.state ?? (row.entry?.hold ? t('unknown') : row.entry?.error ? t('unread') : t(session?.state ?? 'checking')) };
  };
}

/** What a browser is called: the site open in it, else what it was started for, else what it waits for. */
export function useTitle() {
  const t = useStrings(strings);
  const doing = useDoing();
  return (row: Seen & { index: number }): string => {
    const entry: Entry | undefined = row.entry;
    const site = entry?.tabs?.find(tab => tab.active)?.site;
    if (site && site !== 'about:blank') return site;
    if (entry?.name) return entry.name;
    if (doingOf(row) === 'waits') return doing(row).words;
    // Its tabs are not read on purpose (data.ts glance): that would count as use.
    if (doingOf(row) === 'free') return t('unusedName');
    return site ? t('emptyTab') : t('numberLabel', { n: row.index });
  };
}

const LOOK_EVERY = 20_000;
/** Looks again at what the page shows, while the page is in sight. A look never counts as use. */
export function useLooks(rows: readonly Address[]) {
  useLookAtWork(rows);
  const now = useRef(rows);
  now.current = rows;
  useEffect(() => {
    const id = setInterval(() => { if (hostEnv().visible()) void glanceAll(now.current); }, LOOK_EVERY);
    return () => clearInterval(id);
  }, []);
}

/** The addresses agents connect to, one a line. Read when the person copies them; never shown. */
export const addressesOf = (rows: readonly Item[]) => rows.flatMap(row => row.entry?.session?.cdp ?? []).join('\n');

/** The browsers as an agent can be told of them. */
export const listFor = (rows: readonly Item[]) => rows.map(row =>
  (row.entry?.session?.cdp ? address(row.index) : 'browser-' + row.index) + ' on ' + row.computer.name).join(', ');
