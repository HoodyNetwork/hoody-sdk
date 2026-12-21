// Vitest: Explain reads the model list with core's list reader (providers.rows): the kit's {items} and an agent's {models}
// both list the models; a body with neither is no list (not an empty one).
import { describe, expect, test } from 'vitest';
import * as X from './explain';

const FREE = 'hoody-ai/hoody-free';
const PAID = 'anthropic/claude-sonnet-4-6';
const R1 = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const rows = [{ spec: FREE, display_name: 'Hoody Free', source: 'provider' }, { spec: PAID, display_name: 'Sonnet', source: 'provider' }];
const entry = { time: '2026-10-21T12:00:00Z', level: 'error', source: 'web', comp: 'files', message: 'Files GET 500', attrs: {} };

function session(modelsBody: unknown) {
  const call: X.Call = async (_m, path) => (path === '/models' ? modelsBody : path === '/agents' ? { items: [] } : { status: 'ok', model: FREE, text: 'Fine.', stop_reason: 'end_turn' });
  return X.session({ subject: 'one failure', entries: [entry] as never, call, realm: R1, target: { container: { realm_ids: [R1] } } } as never);
}

describe('Explain: the model list envelope', () => {
  test('{models: [...]} lists the models, as {items: [...]} does', async () => {
    for (const body of [{ items: rows }, { models: rows }]) {
      const r = (await session(body).models()) as X.ModelsResult;
      expect(r.state).toBe('ok');
      expect(r.rows.map((x) => x.spec)).toEqual([FREE, PAID]);
      expect(r.listed).toBe(true);
      expect(r.failed).toBe(false);
    }
  });

  test('a body with no list is no list: nothing listed, read failed', async () => {
    const r = (await session({ data: rows }).models()) as X.ModelsResult;
    expect(r.rows).toEqual([]);
    expect(r.listed).toBeNull();
    expect(r.failed).toBe(true);
  });
});
