// "Stop everything" over several computers and realms: one stop for each realm of each computer (the agent stops one realm a call),
// all at the same time, so a silent computer holds nobody up. What it says of a computer is only what its answers say.
import type { agent } from '@core';
import { createStopRun, type StopView } from '@kit';
import type { StopPlace, StopRealm } from './plan';

export type PlaceState =
  | { is: 'stopping' }
  | { is: 'stopped'; stopped: number }
  /** Some of it may still work: what the agent named. `more`: it did not reach everything. */
  | { is: 'left'; stopped: number; left: readonly agent.StopRef[]; more: boolean }
  /** No answer: it may have stopped, or not. */
  | { is: 'silent'; stopped: number }
  | { is: 'refused'; stopped: number; code: string };

/** A realm this computer's agent does not serve: nothing of it can run there. */
const ELSEWHERE = new Set(['realm_denied', 'realm_scope_unsupported', 'invalid_realm']);
/** What began while it stopped is stopped with a fresh sweep, so often at most. */
const ROUNDS = 3;

/** `elsewhere`: the agent does not serve this realm. */
interface Realm { stopped: number; is: 'stopped' | 'left' | 'silent' | 'refused' | 'elsewhere'; left: agent.StopRef[]; more: boolean; code: string }

function judge(v: StopView, r: StopRealm, stopped: number): Realm {
  const plain: Realm = { stopped, is: 'stopped', left: [], more: false, code: '' };
  // The page moved on (another account, signed out) or no answer came: nothing is known.
  if (v.phase === 'unsure' || v.phase === 'idle' || v.phase === 'running') return { ...plain, is: 'silent' };
  if (v.phase === 'refused') {
    const code = v.error?.code ?? '', status = v.error?.status ?? 0;
    if (!r.sure && (status === 404 || ELSEWHERE.has(code))) return { ...plain, is: 'elsewhere', code };
    return { ...plain, is: status === 0 ? 'silent' : 'refused', code };
  }
  const failed = v.items.filter((i) => i.outcome === 'failed' || i.outcome === 'unknown');
  const left = [...new Map([...failed, ...v.started, ...v.behind].map((x) => [`${x.kind}/${x.id}`, { kind: x.kind, id: x.id }])).values()];
  return left.length || !v.complete ? { ...plain, is: 'left', left, more: !left.length } : plain;
}

async function stopRealm(api: agent.StopApi, r: StopRealm): Promise<Realm> {
  const run = createStopRun({ api, realm: r.id });
  let stopped = 0;
  for (let round = 1; ; round++) {
    await run.start();
    while (run.view().canContinue) await run.next();
    const v = run.view();
    stopped += v.counts.stopped;
    // A failure is not tried again by itself; what only began meanwhile, or was not reached yet, is.
    if (round >= ROUNDS || v.phase !== 'ready' || !v.again || v.counts.failed > 0) return judge(v, r, stopped);
  }
}

export interface Sweep {
  view(): ReadonlyMap<string, PlaceState>;
  subscribe(fn: () => void): () => void;
  /** Stops on these computers; those of an earlier press keep what they said. */
  run(places: readonly StopPlace[]): Promise<void>;
}

export function createSweep(apiOf: (place: StopPlace) => agent.StopApi | null): Sweep {
  const subs = new Set<() => void>();
  let v: ReadonlyMap<string, PlaceState> = new Map();
  const say = (id: string, s: PlaceState) => {
    v = new Map(v).set(id, s);
    for (const f of [...subs]) f();
  };
  const one = async (p: StopPlace) => {
    const before = v.get(p.id);
    if (before?.is === 'stopping') return;
    const had = before?.stopped ?? 0;
    say(p.id, { is: 'stopping' });
    const api = apiOf(p);
    if (!api) return say(p.id, { is: 'silent', stopped: had });
    const all = await Promise.all(p.realms.map((r) => stopRealm(api, r)));
    const stopped = had + all.reduce((n, r) => n + r.stopped, 0);
    // No realm of it served at all (an agent too old for this call answers so too): nothing was looked at, so nothing is claimed.
    const refused = all.find((r) => r.is === 'refused') ?? (all.every((r) => r.is === 'elsewhere') ? all[0] : undefined);
    if (all.some((r) => r.is === 'silent')) return say(p.id, { is: 'silent', stopped });
    if (refused) return say(p.id, { is: 'refused', stopped, code: refused.code });
    const left = all.flatMap((r) => r.left);
    say(p.id, all.some((r) => r.is === 'left') ? { is: 'left', stopped, left, more: all.some((r) => r.more) } : { is: 'stopped', stopped });
  };
  return {
    view: () => v,
    subscribe(fn) { subs.add(fn); return () => { subs.delete(fn); }; },
    run: async (places) => { await Promise.all(places.map(one)); },
  };
}
