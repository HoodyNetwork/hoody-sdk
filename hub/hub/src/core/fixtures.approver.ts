// The agent's approver-lease routes (agent/approver.ts) for a fixture world, answered as the agent answers them (in core: the
// routes are named nowhere else): POST acquire -> 201 with the capability and its flattened info for a session the agent has, 409
// approver_lease_held while another window holds it (`taken`), 404 not_found for a session it does not have; PATCH renew -> 200
// with the new expiry; DELETE release -> 200. A sample page is the only holder there is, so the capability a request shows is not
// checked, and what is handed out is a made-up word.
import { APPROVER_TTL_MS, approverRoutes } from './agent/approver';
import { answers, reply, type FixtureRequest } from './transport';

export function approverFixtures(known: (sid: string) => boolean, taken: (sid: string) => boolean = () => false, now: () => number = Date.now) {
  const held = new Map<string, number>();
  let generation = 0;
  const sidOf = (r: FixtureRequest) => decodeURIComponent((r.path.split('/sessions/')[1] ?? '').split('/')[0] ?? '');
  const until = () => new Date(now() + APPROVER_TTL_MS).toISOString();
  const gone = answers.refused(404, 'not_found');
  return [
    reply(approverRoutes.acquire, (r) => {
      const sid = sidOf(r);
      if (!known(sid)) return gone;
      if (taken(sid)) return answers.refused(409, 'approver_lease_held');
      generation += 1;
      held.set(sid, generation);
      return { status: 201, body: { held: true, generation, expires_at: until(), epoch: 'sample', lease: `sample-${generation}` } };
    }),
    reply(approverRoutes.renew, (r) => {
      const at = held.get(sidOf(r));
      return at === undefined ? answers.refused(409, 'approver_lease_invalid') : answers.ok({ held: true, generation: at, expires_at: until(), epoch: 'sample' });
    }),
    reply(approverRoutes.release, (r) => (held.delete(sidOf(r)) ? answers.ok({ held: false }) : answers.refused(409, 'approver_lease_invalid'))),
  ];
}
