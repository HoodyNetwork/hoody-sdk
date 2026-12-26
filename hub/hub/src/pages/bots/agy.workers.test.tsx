// Vitest: Antigravity among the helpers' models. It is a row of the list like any other plan; a model a Bot holds is shown and kept
// even when the Bot's own computer does not have it (a helper runs on the computer it is sent to).
import { describe, expect, it } from 'vitest';
import { withAgy, type Workers } from './data';
import { helpersMain, helpersPick, helpersSecond, workersFormOf, workersPatch } from './logic';

const options = { model: '', thinking: '' as const, effort: '' as const };
const held: Workers = { known: true, backend: 'acp', allowed: ['acp'], agent: 'antigravity', model: 'gemini-9-ultra', options };

describe('Helpers: a signed-out Antigravity on the Bot\'s computer', () => {
  const acp = (row: Record<string, unknown>) => ({ status: 'ok', report: { agents: [{ name: 'claude', installed: true, enabled: true, startable: true }, { name: 'antigravity', ...row }] }, antigravity: { models: [], efforts: [] } });
  it('the read says signed out only for an installed row the agent marks logged_out (it may still read startable)', () => {
    const out = withAgy(acp({ installed: true, enabled: true, startable: true, logged_in: 'logged_out' }));
    expect(out.agy).toMatchObject({ state: 'ready', signedOut: true });
    expect(withAgy(acp({ installed: true, enabled: true, startable: true, logged_in: 'logged_in' })).agy?.signedOut).toBe(false);
    expect(withAgy(acp({ installed: true, enabled: true, startable: true })).agy?.signedOut).toBe(false);
    expect(withAgy(acp({ installed: false, logged_in: 'logged_out' })).agy?.signedOut).toBe(false);
  });
});

describe('Helpers: an Antigravity model the Bot holds', () => {
  it('is the model shown, and opening the page sends nothing', () => {
    const f = workersFormOf(held);
    expect(helpersMain(f)).toBe('antigravity/gemini-9-ultra');
    expect(helpersSecond(f)).toBeNull();
    expect(workersPatch(f, held)).toEqual({});
  });

  it('another one of the same plan is sent alone; Claude names its agent and its model', () => {
    expect(workersPatch(helpersPick(workersFormOf(held), 'antigravity/gemini-3-pro'), held)).toEqual({ worker_delegated_model: 'gemini-3-pro' });
    expect(workersPatch(helpersPick(workersFormOf(held), 'claude-code/claude-sonnet-5-5'), held)).toEqual({ worker_delegated_agent: 'claude', worker_delegated_model: 'claude-sonnet-5-5' });
  });
});
