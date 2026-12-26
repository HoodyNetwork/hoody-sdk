// A plan's sign-in whose answers are lost: the job says itself what came of each, so the Hub's notice "may have gone through"
// is never raised beside it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onPending, type PendingNotice } from '../api';
import { capture } from '../ctx';
import { bootFixtureCore } from '../fixture-boot';
import { answers, reply, type FixtureRule } from '../transport';
import { endPlanJobs, planJob } from './job';
import { COMMANDS } from './read';
import { planRoutes } from './terminal';

const row = (enabled: boolean) => ({ name: 'claude', installed: true, install_state: 'ok', logged_in: 'logged_out', enabled, startable: false, setup_user: 'ada', install_hint: COMMANDS.install, login_hint: COMMANDS.login });
const acp = (enabled = true): FixtureRule => reply(planRoutes.acp, answers.ok({ status: 'ok', report: { agents: [row(enabled)] } }));

async function told(rules: FixtureRule[]) {
  bootFixtureCore({ rules });
  const heard: PendingNotice[] = [];
  const off = onPending((n) => heard.push(n));
  const job = planJob({ target: capture().target!, realm: 'global' }, 'claude');
  const gone = job.watch();
  const drawn = job.subscribe(() => { const n = job.view().term; if (n !== null) queueMicrotask(() => job.drawn(n, 'none')); });
  job.start();
  await vi.waitFor(() => expect(job.view().at).toBe('problem'), { timeout: 8_000 });
  const why = job.view().why;
  drawn();
  gone();
  off();
  return { why, heard };
}

afterEach(() => { endPlanJobs(); });

describe('a lost answer of a sign-in is told once, by the sign-in', () => {
  it('switching Claude on', async () => {
    const lost = vi.fn(() => answers.lost(0));
    const r = await told([acp(false), reply(planRoutes.acpEnabled, lost), reply(planRoutes.termCaps, answers.refused(404, 'not_found'))]);
    expect(lost).toHaveBeenCalledTimes(1);
    expect(r).toEqual({ why: 'noTerminal', heard: [] });
  });

  it('opening its terminal', async () => {
    const r = await told([acp(), reply(planRoutes.termCaps, answers.ok({})), reply(planRoutes.termCreate, answers.lost(0))]);
    expect(r).toEqual({ why: 'maybeOpen', heard: [] });
  });
});
