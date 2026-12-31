// Vitest: the one model list has every model of the person's Google plan, also those its short list leaves out.
import { render, screen, waitFor } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { providers, type agent } from '@core';
import { setTarget, type Target } from '@core/ctx';
import { boot } from '@core/test/env';
import { evidence7k } from '../pickers/fixtures/evidence7k';
import { pickBaseOf, type ViewOptions } from '../pickers/modelViews';
import type { ModelCatalogue } from '../pickers/useModelCatalogue';
import { ModelField } from '../pick';

const A: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };
const GEMINIS = ['one', 'two', 'three', 'four', 'five'].map((n) => ({ id: `gemini-${n}`, label: `Gemini plan ${n}` }));
const CLAUDES = [{ id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }, { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' }];
type Google = NonNullable<agent.ClaudeSet['google']>;
const IN: Google = { state: 'ready', login: 'in', models: GEMINIS };

function evidence(google: Google): providers.Evidence {
  return { ...evidence7k('freeOnly'), claude: { state: 'ok', value: { state: 'ready', login: 'in', models: CLAUDES, efforts: [], google } } };
}

beforeEach(() => { boot(); setTarget(A); });

describe('the models of a Google plan in the one list', () => {
  it('each of the five can be found by the search, among seven thousand models', async () => {
    const ev = evidence(IN);
    const cat: ModelCatalogue = {
      evidence: ev, scope: ev.scope, reading: false, failedAt: null, retrying: false, retry: () => undefined, pressRetry: () => undefined, setup: null,
      attempt: () => ({ id: 1, minSeq: 1, alive: () => true, end: () => undefined }),
    };
    render(<ModelField label="Model" value={providers.FREE} catalogue={cat} computer={{ id: 'c1', name: 'atlas', row: { id: 'c1', project_id: 'p1', server_name: 'sv1' } }}
      rules={providers.rulesFor('default', { plans: true })} purpose="default" onPick={() => undefined} />);
    await userEvent.click(screen.getByRole('button', { name: /Model/ }));
    const search = await screen.findByRole('combobox');
    for (const m of GEMINIS) {
      await userEvent.clear(search);
      await userEvent.type(search, m.label);
      await waitFor(() => expect(screen.getAllByRole('option')[0]).toHaveTextContent(m.label), { timeout: 5000 });
    }
  }, 30_000);

  const words = { ensembles: '', claude: '', claudeDefault: '', google: 'Google account' };
  const google = (ev: providers.Evidence, purpose: ViewOptions['purpose'] = 'default', rules = providers.rulesFor('default', { plans: true })) =>
    pickBaseOf(ev, { rules, purpose, value: '', providerWord: '', modelWord: '' }, words).filter((r) => r.source === 'google_plan').map((r) => r.label);

  it('signed in and only switched off: all are there; signed out: none', () => {
    const off = evidence({ ...IN, state: 'setup' });
    expect(google(off)).toEqual(GEMINIS.map((m) => m.label));
    expect(google(evidence({ ...IN, state: 'setup', login: 'out' }))).toEqual([]);
  });

  it('a list whose models cannot be Google\'s has none: the default model, an agent\'s own model', () => {
    expect(google(evidence(IN), 'default', providers.rulesFor('default'))).toEqual([]);
    expect(google(evidence(IN), 'agent', providers.rulesFor('agent', { inherit: true }))).toEqual([]);
  });
});
