// Advanced lists the configured ensembles. They are in the Bot catalogue (`named`); the worker list
// (`models`) never holds them, so reading it would hide the row on every computer.
import { cleanup, render, screen } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { boot, R1 } from '@core/test/env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import strings from '../strings.en.json';
import { AdvancedSection } from './Advanced';
import { AiProvider, type AiCtx } from './ctx';

const TARGET = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };
const fusionModel = { spec: 'hoody-ai/team-a', label: 'Team A', source: 'fusion' };
const worker = { spec: 'hoody-ai/hoody-free', label: 'Hoody Free', source: 'builtin' };

function ctx(models: unknown[], named: unknown[]): AiCtx {
  const m = {
    computer: { id: 'c1', name: 'atlas' }, target: TARGET, realm: R1, realmIds: [R1],
    caps: {}, defaults: null, models, named, accounts: [], guarded: {},
    checker: null, checkerChoices: null, loads: { checker: 'ok' },
  };
  return { m, api: {}, env: {}, reload: () => undefined, connect: () => undefined, goto: () => undefined } as unknown as AiCtx;
}

beforeEach(() => boot({ realm: R1 }));
afterEach(() => cleanup());

describe('Advanced: ensembles', () => {
  it('shows the ensembles of the Bot catalogue by their labels', async () => {
    render(<AiProvider value={ctx([worker], [worker, fusionModel])}><AdvancedSection /></AiProvider>);
    await userEvent.click(screen.getByRole('button', { name: strings['adv.show'] }));
    expect(screen.getByText(strings['adv.ensembles'])).toBeInTheDocument();
    expect(screen.getByText('Team A')).toBeInTheDocument();
  });
  it('has no ensembles row when the catalogue lists none', async () => {
    render(<AiProvider value={ctx([worker], [worker])}><AdvancedSection /></AiProvider>);
    await userEvent.click(screen.getByRole('button', { name: strings['adv.show'] }));
    expect(screen.queryByText(strings['adv.ensembles'])).toBeNull();
  });
});
