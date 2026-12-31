// Sample only: what happened to the sample computers, and how often their addresses were asked for this month. The last event
// of a computer that runs is the start its page speaks of; one that is off or paused has that as its last event.
import { answers, fixtureWorld, reply, type FixtureRequest, type FixtureRule } from '@core';
import type { Computer } from '../../../types';
import { eventsRoute, requestsRoute } from './events';

const HOUR = 3_600_000;
const REQUESTS: Readonly<Record<string, number>> = { atlas: 48213, borealis: 1904 };

/** `startedOf`: when the sample says that this computer was started, as its version read has it. */
export function eventRules(computers: () => readonly Computer[], startedOf: (id: string) => string | null | undefined): FixtureRule[] {
  const of = (r: FixtureRequest) => computers().find((c) => r.path.includes(`/computers/${c.id}/`));
  return [
    reply(eventsRoute, (r) => {
      const c = of(r);
      if (!c) return answers.refused(404, 'NOT_FOUND');
      const row = (n: number, at: number, from: string | null, to: string, more: object = {}) =>
        ({ id: `${c.id}-${n}`, from_status: from, to_status: to, transition_time: new Date(at).toISOString(), triggered_by: 'manual_operation', metadata: { kind: 'computer_operation', actor_user_id: fixtureWorld.account.id }, ...more });
      const started = Date.parse(startedOf(c.id) ?? '');
      const up = Number.isFinite(started) ? started : Date.now() - 50 * HOUR;
      const now = c.status === 'stopped' || c.status === 'paused' || c.status === 'failed'
        ? [row(4, Math.max(up + HOUR, Date.now() - 5 * HOUR), 'running', c.status, c.status === 'stopped' ? { triggered_by: 'sync_scheduler' } : {})]
        : [];
      return answers.ok({ data: { logs: [...now, row(3, up, 'stopped', 'running'), row(2, up - 9 * HOUR, 'running', 'stopped', { metadata: { kind: 'computer_operation', actor_user_id: 'a00000000000000000000007' } }),
        row(5, up - 120 * HOUR, 'stopped', 'running', { metadata: { operation: 'restart', actor_user_id: fixtureWorld.account.id } }), row(1, up - 400 * HOUR, 'creating', 'running', { triggered_by: 'computer_creation', metadata: {} })] } });
    }),
    reply(requestsRoute, (r) => {
      const count = REQUESTS[of(r)?.name ?? ''];
      return answers.ok({ data: { totals: { requests: count ?? 0 }, coverage_complete: count !== undefined, sources: [{ status: count === undefined ? 'unsupported' : 'ok' }] } });
    }),
  ];
}
