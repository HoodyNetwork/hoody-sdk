// Vitest: the Explain drawer's model chooser names the Claude plan in Anthropic's setup words where this computer's agent
// lists Claude Code. The drawer makes that read itself (kit useClaudePlan), in the realm Explain reads the computer in:
// no realm, no read and no offer; an agent that says it has no Claude Code, no offer.
import { act, render, screen } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { useMemo } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { providers } from '@core';
import { setTarget, type Target } from '@core/ctx';
import { boot } from '@core/test/env';
import type { CatalogueReader } from '@core/providers/read';
import type { Outcome, Settled } from '@core/providers/types';
import type { CatalogueReads, PlanRead } from '@kit';
import chooser from '@kit/pickers/ModelChooser.strings.en.json';
import setup from '@kit/pickers/ProviderSetup.strings.en.json';
import { createExplainFlow } from './explain-flow';
import { claudeRealmOf, type Call } from './explain';
import { ExplainDrawer } from './parts/ExplainDrawer';
import strings from './strings.en.json';

const table = strings as Record<string, string>;
const t = ((k: string, o?: Record<string, unknown>) => (table[k] ?? k).replace(/\{\{(\w+)\}\}/g, (_, x: string) => String(o?.[x] ?? ''))) as never;
const ok = (body: unknown): Settled<unknown> => ({ ok: true, body });
const refused = (code: string): Settled<unknown> => ({ ok: false, err: { kind: 'failed', code, status: 404, retryAfter: null, details: {} } as Outcome });
const st = (state: string) => ({ state, via: 'stored_key', methods: ['api_key'], alternatives: {}, output_cap: true, shares_with: [] });
const A: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };
const FREE = providers.FREE;
const PLAN_WORDS = (setup as Record<string, string>)['ps.how.plan']!;

const reads = (): CatalogueReads => ({
  catalogue: {
    providers: () => Promise.resolve(ok({ providers: [
      { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', model_count: 1, status: st('ready') },
      { id: 'anthropic', prefix: 'anthropic/', display_name: 'Anthropic', model_count: 1, status: st('needs_key') },
    ] })),
    models: (q: { ready?: boolean } = {}) => Promise.resolve(ok({ models: q.ready ? [{ spec: FREE, display_name: 'Hoody Free' }] : [{ spec: FREE, display_name: 'Hoody Free' }, { spec: 'anthropic/claude-sonnet', display_name: 'Claude Sonnet' }] })),
    auth: () => Promise.resolve(ok({ auth: { ready: false, api_key_stored: false } })),
  } as unknown as CatalogueReader,
});
const call: Call = async (_m, path) => (path === '/models' ? { items: [{ spec: FREE, display_name: 'Hoody Free', source: 'provider', cost_in: 0, cost_out: 0 }] } : { items: [] });

function Host({ realm, plan }: { realm: string | null; plan: PlanRead }) {
  const flow = useMemo(() => {
    const f = createExplainFlow({ subject: 'Files GET 500', entries: [{ message: 'boom' }], call, target: { container: { realm_ids: [] } }, realm: null, saved: { get: () => null, set: () => true }, name: 'atlas' });
    f.start();
    return f;
  }, []);
  return (
    <ExplainDrawer
      t={t} flow={flow} onClose={() => undefined} target={A} realm={realm}
      computer={{ id: 'c1', name: 'atlas', row: { id: 'c1', project_id: 'p1', server_name: 'sv1' } }}
      seams={{ reads, plan, go: () => undefined }}
    />
  );
}
async function flush() {
  for (let i = 0; i < 10; i++) await act(async () => { await Promise.resolve(); });
}
async function directory(realm: string | null, answer: Settled<unknown>) {
  const asked: string[] = [];
  const plan: PlanRead = (_t, _c, r) => { asked.push(r); return Promise.resolve(answer); };
  render(<Host realm={realm} plan={plan} />);
  await flush();
  await userEvent.click(document.querySelector<HTMLElement>('[data-explain-model] button')!);
  await flush();
  await userEvent.click(screen.getByRole('button', { name: /^All models/ }));
  await userEvent.click(screen.getByRole('button', { name: 'Connect a provider' }));
  await screen.findByRole('dialog', { name: 'Connect a provider' });
  await flush();
  await userEvent.click(screen.getByRole('radio', { name: chooser['mc.account.claude'] }));
  await flush();
  return asked;
}
const LISTS = ok({ status: 'ok', report: { agents: [{ name: 'claude' }] } });

beforeEach(() => {
  boot();
  setTarget(A);
});

describe('Explain: the Claude plan in Anthropic\'s setup words', () => {
  it('the agent lists Claude Code: the setup names the plan beside the key; the read was made in Explain\'s realm', async () => {
    const asked = await directory('global', LISTS);
    expect(asked).toEqual(['global']);
    expect(screen.getAllByText(new RegExp(PLAN_WORDS)).length).toBeGreaterThan(0);
  });

  it('the agent says it has no Claude Code (404 unknown_agent): the key alone', async () => {
    await directory('global', refused('unknown_agent'));
    expect(screen.queryByText(new RegExp(PLAN_WORDS))).toBeNull();
    expect(screen.getAllByText(/Anthropic/).length).toBeGreaterThan(0);
  });

  it('another 404 (a realm the agent does not serve) is a failed read: the plan is still named', async () => {
    await directory('global', refused('not_found'));
    expect(screen.getAllByText(new RegExp(PLAN_WORDS)).length).toBeGreaterThan(0);
  });

  it('no realm: nothing is asked and nothing is offered', async () => {
    const asked = await directory(null, LISTS);
    expect(asked).toEqual([]);
    expect(screen.queryByText(new RegExp(PLAN_WORDS))).toBeNull();
  });
});

describe('claudeRealmOf: the realm of Explain\'s Claude Code read', () => {
  const R1 = 'a1b2c3d4e5f60718293a4b5c';
  const R2 = 'b1b2c3d4e5f60718293a4b5c';
  const rows = [{ id: 'c1', realm_ids: [R1] }, { id: 'c2', realm_ids: [] }, { id: 'c3', realm_ids: [R1, R2] }, { id: 'c4' }];
  it('one realm at the top is that realm; Global at the top is global (no list needed)', () => {
    expect(claudeRealmOf(R2, 'c1', undefined)).toBe(R2);
    expect(claudeRealmOf('global', 'c1', undefined)).toBe('global');
  });
  it('All realms: the computer\'s own realm from its row: its one realm, global for none, not told for several', () => {
    expect(claudeRealmOf('all', 'c1', rows)).toBe(R1);
    expect(claudeRealmOf('all', 'c2', rows)).toBe('global');
    expect(claudeRealmOf('all', 'c3', rows)).toBeNull();
  });
  it('All realms with no row, a row without realm_ids, or no list yet: not told, so nothing is read', () => {
    expect(claudeRealmOf('all', 'c9', rows)).toBeNull();
    expect(claudeRealmOf('all', 'c4', rows)).toBeNull();
    expect(claudeRealmOf('all', 'c1', undefined)).toBeNull();
  });
});
