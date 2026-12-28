// The sample agent (ask/fake.ts) names no turns in a saved chat. This makes it name them, as the real one does: each turn by its id at its own
// boundary (`turn_boundary_ids`), and as proven saved (`saved_turns`) only one that completed. A turn on the person's own plan that failed is
// named and, as a rule, not proven.
/* eslint-disable @typescript-eslint/no-explicit-any */

/** `agent`: a FakeAgent, or FakeAgent.prototype for every one made from here on. What it returns undoes it. */
export function namesTurns(agent: object): () => void {
  const a = agent as any, { endTurn, transcript } = a;
  const named = new WeakMap<object, { id: string; done: boolean }[]>();
  a.endTurn = function (this: any, sid: string, t: { id: string }, state: string, ...rest: unknown[]) {
    const s = this.session(sid), n = s.bounds.length;
    const out = endTurn.call(this, sid, t, state, ...rest);
    if (s.bounds.length > n) {
      const list = (named.get(s) ?? []).slice(0, n);
      list[n] = { id: t.id, done: state === 'completed' };
      named.set(s, list);
    }
    return out;
  };
  a.transcript = async function (this: any, sid: string, ...rest: unknown[]) {
    const body = await transcript.call(this, sid, ...rest), list = named.get(this.session(sid)) ?? [];
    const turns = (body.turn_boundaries as number[]).map((_, i) => list[i]);
    return {
      ...body, turn_boundary_ids: turns.map((t) => t?.id ?? ''),
      saved_turns: Object.fromEntries(turns.flatMap((t) => (t?.done ? [[t.id, 1765856000000000]] : []))),
    };
  };
  return () => { Object.assign(a, { endTurn, transcript }); };
}
