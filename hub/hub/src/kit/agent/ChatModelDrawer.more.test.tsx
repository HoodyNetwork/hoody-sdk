// Vitest: "More models" of a new chat's list has every model of the person's Google plan; the list before it stays short.
import { render, screen, waitFor } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { providers, type agent } from '@core';
import { setTarget, type Target } from '@core/ctx';
import { boot } from '@core/test/env';
import { evidence7k } from '../pickers/fixtures/evidence7k';
import { activationOf, pickBaseOf, type ViewOptions } from '../pickers/modelViews';
import type { ModelCatalogue } from '../pickers/useModelCatalogue';
import { ChatModelDrawer } from './ChatModelDrawer';

const A: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };
const GEMINIS = ['one', 'two', 'three', 'four', 'five'].map((n) => ({ id: `gemini-${n}`, label: `Gemini plan ${n}` }));
const CLAUDES = [{ id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }, { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' }];
type Google = NonNullable<agent.ClaudeSet['google']>;
const IN: Google = { state: 'ready', login: 'in', models: GEMINIS };

function evidence(google: Google): providers.Evidence {
  return { ...evidence7k('freeOnly'), claude: { state: 'ok', value: { state: 'ready', login: 'in', models: CLAUDES, efforts: [], google } } };
}

beforeEach(() => { boot(); setTarget(A); });

describe('the models of a Google plan behind "More models"', () => {
  it('three stand in the list; the picker finds all five', async () => {
    const ev = evidence(IN);
    const cat: ModelCatalogue = {
      evidence: ev, scope: ev.scope, reading: false, failedAt: null, retrying: false, retry: () => undefined, pressRetry: () => undefined, setup: null,
      attempt: () => ({ id: 1, minSeq: 1, alive: () => true, end: () => undefined }),
    };
    render(<ChatModelDrawer resizeKey="chat-model-more-test" overlayId="t.model" isOpen onOpenChange={() => undefined} title="Model" label="Model"
      computer={{ id: 'c1', name: 'atlas', project: 'p1', server: 'sv1' }} target={A} realm="global" catalogue={cat} claude={null} agy={null}
      value={providers.FREE} stands="ready" signing={false} onPick={() => undefined} onReady={() => undefined} />);
    expect(GEMINIS.filter((m) => screen.queryByRole('radio', { name: m.label })).map((m) => m.label)).toEqual(['Gemini plan one', 'Gemini plan two', 'Gemini plan three']);
    await userEvent.click(screen.getByRole('button', { name: 'More models' }));
    const search = await screen.findByRole('searchbox');
    // By the picker's own count line: its virtual rows need a layout.
    for (const m of GEMINIS) {
      await userEvent.clear(search);
      await userEvent.type(search, m.label);
      await waitFor(() => expect(document.body.textContent).toMatch(/(?<!\d)1 of 7,\d{3} models/), { timeout: 5000 });
    }
  }, 30_000);

  const words = { ensembles: '', claude: '', claudeDefault: '', google: 'Google account' };
  const google = (ev: providers.Evidence, purpose: ViewOptions['purpose'] = 'default', rules = providers.rulesFor('default', { plans: true })) =>
    pickBaseOf(ev, { rules, purpose, value: '', providerWord: '', modelWord: '' }, words).filter((r) => r.source === 'google_plan').map((r) => r.label);

  it('signed in and only switched off: all are there, and one of them is made ready on the spot; signed out: none', () => {
    const off = evidence({ ...IN, state: 'setup' });
    expect(google(off)).toEqual(GEMINIS.map((m) => m.label));
    const rules = providers.rulesFor('default', { plans: true });
    expect(activationOf(off, 'antigravity/gemini-four', rules)).toEqual({ do: 'claude' });
    expect(activationOf(evidence(IN), 'antigravity/gemini-four', rules)).toEqual({ do: 'choose', readiness: 'ready' });
    expect(google(evidence({ ...IN, state: 'setup', login: 'out' }))).toEqual([]);
  });

  it('a list whose models cannot be Google\'s has none: the default model, an agent\'s own model', () => {
    expect(google(evidence(IN), 'default', providers.rulesFor('default'))).toEqual([]);
    expect(google(evidence(IN), 'agent', providers.rulesFor('agent', { inherit: true }))).toEqual([]);
  });
});
