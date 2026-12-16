// Vitest: Settings > Helpers offers Antigravity helpers even when the Bot's own computer has no ready Antigravity (a helper runs
// on the computer it is sent to): the agent choice is drawn, and a band says what Antigravity helpers need (a sign-in, when the
// computer's Antigravity is installed but signed out). Its model field takes a typed Antigravity id (the list only suggests).
// eslint-disable-next-line no-restricted-imports -- a router harness for the links the form draws, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { CoreQueryProvider } from '@core';
import { describe, expect, it, vi } from 'vitest';
import { withAgy, type Workers } from './data';
import { agyTypedModelOf, workersFormOf } from './logic';
import { ClaudeHelpers } from './parts/HelperModels';
import { WorkersSettings } from './parts/WorkersSettings';
import strings from './strings.en.json';

const base: Workers = { known: true, backend: 'acp', allowed: ['acp'], agent: 'antigravity', model: '' };
const hoody = { models: [], agents: undefined, routing: undefined, onRouting: () => undefined, anyAgent: true, onAnyAgent: () => undefined, picked: [], onPicked: () => undefined } as never;

async function mount(state: 'ready' | 'setup' | 'absent', signedOut = false, b: Workers = base) {
  const ui = <WorkersSettings known base={b} form={workersFormOf(b)} onChange={() => undefined} disabled={false} refusal={undefined} hoody={hoody} claudeModels={[]} agy={{ models: state === 'absent' ? null : [], state, signedOut }} />;
  const router = createRouter({ routeTree: createRootRoute({ component: () => ui }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
}

describe('Helpers: Antigravity without it on the Bot\'s computer', () => {
  it('not installed there: the Google account group and needs band are shown, no "couldn\'t list" text', async () => {
    await mount('absent');
    expect(screen.getByRole('group', { name: strings['model.member.antigravity'] })).toBeInTheDocument();
    expect(screen.getByText(strings['workers.agyNeeds'])).toBeInTheDocument();
    expect(screen.queryByText(strings['workers.agyModel.read'])).toBeNull();
    expect(screen.getAllByText(strings['workers.agyModel']).length).toBeGreaterThan(0);
  });
  it('ready there: no band', async () => {
    await mount('ready');
    expect(screen.queryByText(strings['workers.agyNeeds'])).toBeNull();
  });
});

describe('Helpers: a signed-out Antigravity on the Bot\'s computer', () => {
  const acp = (row: Record<string, unknown>) => ({ status: 'ok', report: { agents: [{ name: 'claude', installed: true, enabled: true, startable: true }, { name: 'antigravity', ...row }] }, antigravity: { models: [], efforts: ['low'], tier: null, quota: null, importable: false } });
  it('the read says signed out only for an installed row the agent marks logged_out (it may still read startable)', () => {
    const out = withAgy(acp({ installed: true, enabled: true, startable: true, logged_in: 'logged_out' }));
    expect(out.agy).toMatchObject({ state: 'ready', signedOut: true });
    expect(withAgy(acp({ installed: true, enabled: true, startable: true, logged_in: 'logged_in' })).agy?.signedOut).toBe(false);
    expect(withAgy(acp({ installed: true, enabled: true, startable: true })).agy?.signedOut).toBe(false);
    expect(withAgy(acp({ installed: false, logged_in: 'logged_out' })).agy?.signedOut).toBe(false);
  });
  it('chosen: the band says it needs a sign-in, not that it is ready', async () => {
    await mount('ready', true);
    expect(screen.getByText(strings['workers.agySignIn'])).toBeInTheDocument();
    expect(screen.queryByText(strings['workers.agyNeeds'])).toBeNull();
  });
  it('Claude Code picked: Claude Code helpers hear nothing about Antigravity\'s sign-in', async () => {
    const claude: Workers = { ...base, agent: '' };
    await mount('ready', true, claude);
    expect(screen.queryByText(strings['workers.agySignIn'])).toBeNull();
    expect(screen.queryByText(strings['workers.agyNeeds'])).toBeNull();
  });
  it('signed in: neither', async () => {
    await mount('ready', false);
    expect(screen.queryByText(strings['workers.agySignIn'])).toBeNull();
    expect(screen.queryByText(strings['workers.agyNeeds'])).toBeNull();
  });
});

describe('Helpers: a typed Antigravity model id', () => {
  it('takes a bare id or antigravity/<id> by the agent\'s grammar, never Claude Code\'s aliases', () => {
    expect(agyTypedModelOf('gemini-3-pro')).toBe('gemini-3-pro');
    expect(agyTypedModelOf(' antigravity/gemini-3.5_flash ')).toBe('gemini-3.5_flash');
    expect(agyTypedModelOf('claude-opus-5-5-high')).toBe('claude-opus-5-5-high');
    for (const bad of ['', 'Gemini', 'gemini 3', '-x', 'antigravity/', 'sonnet', 'antigravity/opus', 'a'.repeat(129), 'google/gemini']) expect(agyTypedModelOf(bad), bad).toBeNull();
  });

  const draw = (value = '', onChange = vi.fn()) => {
    render(<ClaudeHelpers agy models={[{ id: 'gemini-3-pro', label: 'Gemini 3 Pro' }]} value={value} onChange={onChange} disabled={false} />);
    const box = screen.getByRole('combobox', { name: strings['workers.agyModel'] });
    return { onChange, box };
  };
  // The box shows the picked row's name (here the computer's default): the person clears it, then types.
  const typeIn = async (box: HTMLElement, text: string) => {
    await userEvent.clear(box);
    await userEvent.type(box, text);
  };
  it('an id the computer does not list is kept (helpers may run elsewhere)', async () => {
    const { onChange, box } = draw();
    await typeIn(box, 'gemini-9-ultra{Enter}');
    expect(onChange).toHaveBeenCalledWith('gemini-9-ultra');
    expect(screen.queryByText(strings['workers.agyModel.bad'])).toBeNull();
  });
  it('with the antigravity/ prefix it keeps the bare id', async () => {
    const { onChange, box } = draw();
    await typeIn(box, 'antigravity/gemini-x{Enter}');
    expect(onChange).toHaveBeenCalledWith('gemini-x');
  });
  it('a typed name of a listed model picks that model', async () => {
    const { onChange, box } = draw();
    await typeIn(box, 'gemini 3 pro{Enter}');
    expect(onChange).toHaveBeenCalledWith('gemini-3-pro');
  });
  it('text the agent would refuse is not taken, and says why', async () => {
    const { onChange, box } = draw();
    await typeIn(box, 'sonnet{Enter}');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(strings['workers.agyModel.bad'])).toBeInTheDocument();
  });
  it('a typed valid id wins over a suggestion whose name reads the same (a typed id means that id)', async () => {
    const onChange = vi.fn();
    render(<ClaudeHelpers agy models={[{ id: 'gemini-3-pro-preview', label: 'gemini-3-pro' }]} value="" onChange={onChange} disabled={false} />);
    await typeIn(screen.getByRole('combobox', { name: strings['workers.agyModel'] }), 'gemini-3-pro{Enter}');
    expect(onChange).toHaveBeenCalledWith('gemini-3-pro');
    expect(onChange).not.toHaveBeenCalledWith('gemini-3-pro-preview');
  });
  it('a refused entry is told to the form (its Save waits on it), and a taken one clears it', async () => {
    const onEntryBad = vi.fn();
    const onChange = vi.fn();
    const { rerender } = render(<ClaudeHelpers agy models={[]} value="" onChange={onChange} disabled={false} entryBad={false} onEntryBad={onEntryBad} />);
    const box = screen.getByRole('combobox', { name: strings['workers.agyModel'] });
    await typeIn(box, 'sonnet{Enter}');
    expect(onEntryBad).toHaveBeenLastCalledWith(true);
    rerender(<ClaudeHelpers agy models={[]} value="" onChange={onChange} disabled={false} entryBad onEntryBad={onEntryBad} />);
    expect(screen.getByText(strings['workers.agyModel.bad'])).toBeInTheDocument();
    await typeIn(box, 'gemini-x{Enter}');
    expect(onChange).toHaveBeenCalledWith('gemini-x');
  });
  it('Claude Code helpers keep a list only (no typed id)', () => {
    render(<ClaudeHelpers models={[{ id: 'sonnet', label: 'Sonnet' }]} value="" onChange={() => undefined} disabled={false} />);
    expect(screen.queryByRole('combobox', { name: strings['workers.model'] })).toBeNull();
  });
});
