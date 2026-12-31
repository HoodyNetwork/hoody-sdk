// What "Stop everything" stops, by computer: the things the bar counts as working, those that wait for an answer (a stop ends them
// too) and the computers that did not answer (nobody knows what runs there). Every other running computer is asked as well (`idle`):
// a command or a task in the background can run where no chat and no Bot shows as working.
import type { Need, Work } from '../bar/now/useNow';

export interface StopHost { id: string; project: string; name: string; node: string; /** null or absent: not told. */ realms?: readonly string[] | null | undefined }
/** `sure`: something of it stands in the list, so a refusal there means it was not stopped. */
export interface StopRealm { id: string; sure: boolean }
export interface StopPlace {
  id: string;
  project: string;
  name: string;
  /** The server its calls go to; '' while it is not known: nothing can be sent. */
  node: string;
  realms: StopRealm[];
  working: string[];
  waiting: string[];
  /** It has not answered: what runs there is not known. */
  silent: boolean;
  /** Nothing shows as working there. */
  idle: boolean;
}
interface Item { computer: string; realm: string | null; name: string }

/** A Bot's key is computer~realm~id. */
function ofBot(key: string, name: string): Item {
  const [computer = '', realm = ''] = key.split('~');
  return { computer, realm: realm || null, name };
}

function workOf(w: Work, here: string | undefined): Item[] {
  if (w.kind === 'bot') return [ofBot(w.bot, w.name)];
  if (w.chat) return [{ computer: w.chat.at.id, realm: w.chat.ref.realm, name: w.name }];
  // The side panel's own conversations: they run on the computer in the top bar.
  return w.key === 'dock' && here ? [{ computer: here, realm: null, name: w.name }] : [];
}

/** Only what waits in the middle of its work: a Bot at its limit, or one somebody wants to chat with, runs nothing. */
function needOf(n: Need): Item[] {
  if (n.kind === 'bot') return n.gate || !n.why ? [ofBot(n.bot, n.name)] : [];
  return n.kind === 'chat' && n.chat ? [{ computer: n.chat.at.id, realm: n.chat.ref.realm, name: n.name }] : [];
}

export interface PlanAsk {
  hosts: readonly StopHost[];
  /** The realm at the top: 'all', or the one it stops in. */
  realm: string;
  works: readonly Work[];
  needs: readonly Need[];
  /** Computers that did not answer. */
  silent: readonly string[];
  /** The computer in the top bar. */
  here: string | undefined;
}

export function planOf({ hosts, realm, works, needs, silent, here }: PlanAsk): StopPlace[] {
  const inRealm = (x: Item) => realm === 'all' || x.realm === null || x.realm === realm;
  const working = works.flatMap((w) => workOf(w, here)).filter(inRealm);
  const waiting = needs.flatMap(needOf).filter(inRealm);
  return hosts.flatMap((h) => {
    const its = (list: readonly Item[]) => list.filter((x) => x.computer === h.id);
    const w = its(working), q = its(waiting), quiet = silent.includes(h.id);
    const idle = !w.length && !q.length && !quiet;
    // One realm chosen: a computer known to be in others only has nothing of it.
    if (!w.length && !q.length && realm !== 'all' && h.realms && !h.realms.includes(realm)) return [];
    const named = new Set([...w, ...q].flatMap((x) => (x.realm ? [x.realm] : [])));
    // One call stops one realm: each realm the computer is in, those its work names, and what belongs to no realm.
    const ids = realm === 'all' ? new Set([...named, ...(h.realms ?? []), 'global']) : new Set([realm]);
    return [{
      id: h.id, project: h.project, name: h.name, node: h.node, silent: quiet, idle,
      realms: [...ids].map((id) => ({ id, sure: named.has(id) })),
      working: w.map((x) => x.name), waiting: q.map((x) => x.name),
    }];
  });
}
