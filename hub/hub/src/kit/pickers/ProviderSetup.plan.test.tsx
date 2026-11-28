// ProviderSetup offers the Claude plan beside Anthropic's API key only when its caller says the computer's agent lists
// Claude Code (`plan`): "Use your Claude plan" and "Use an API key", the AI page's connect drawer's words. The plan way
// reads and sends nothing: it says where a Claude plan works and offers the caller's way to its setup. Where the
// caller's list takes Claude Code's models ('here') the step opens on the plan; where it does not ('elsewhere') it opens
// on the key, the way that works in that list, and the plan way explains itself. Never a button that cannot go.
import type { providers } from '@core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ProviderSetup, type PlanWay } from './ProviderSetup';
import strings from './ProviderSetup.strings.en.json';

/** The plan way's sentences share one notice: match the text that holds this one. */
const has = (words: string) => (content: string) => content.includes(words);

type Settled = providers.Settled<unknown>;
const calls: string[] = [];
/** Every provider call is counted: the plan way makes none. */
const api = new Proxy({} as providers.ProvidersApi, {
  get: (_t, name) => (..._a: unknown[]) => {
    calls.push(String(name));
    return Promise.resolve<Settled>({ ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } });
  },
});
const env: providers.Env = { sleep: () => Promise.resolve(), now: () => 0, hidden: () => false, visible: () => Promise.resolve(), newKey: () => 'k-1', digest: () => Promise.resolve('fp-1'), alive: () => true };
const s = (k: keyof typeof strings, vars: Record<string, string> = {}) => Object.entries(vars).reduce((t, [a, b]) => t.replace(`{{${a}}}`, b), strings[k]);
const planRadio = () => screen.getByRole('radio', { name: new RegExp(`^${s('ps.how.plan')}`) });
const keyRadio = () => screen.getByRole('radio', { name: new RegExp(`^${s('ps.how.key')}`) });
const goButton = () => screen.queryByRole('button', { name: s('plan.go') });

function setup(plan: PlanWay | undefined, over: { providerId?: string; providerLabel?: string; computer?: string } = {}) {
  calls.length = 0;
  return render(<ProviderSetup api={api} env={env} providerId={over.providerId ?? 'anthropic'} providerLabel={over.providerLabel ?? 'Anthropic'} computer={'computer' in over ? over.computer : 'atlas'} at={null} plan={plan} onConnected={() => undefined} />);
}

describe('ProviderSetup: the Claude plan beside Anthropic\'s API key', () => {
  it('a list that takes Claude Code\'s models: both ways under the connect drawer\'s question, the plan chosen, its setup one press away', async () => {
    const go = vi.fn();
    setup({ use: 'here', go });
    expect(screen.getByRole('radiogroup', { name: s('ps.how.planQ', { computer: 'atlas' }) })).toBeInTheDocument();
    expect(planRadio()).toBeChecked();
    expect(keyRadio()).not.toBeChecked();
    expect(screen.getByText(s('ps.how.planHint', { computer: 'atlas' }))).toBeInTheDocument();
    expect(screen.getByText(s('ps.how.keyHintPlan'))).toBeInTheDocument();
    expect(screen.getByText(has(s('plan.here', { computer: 'atlas' })))).toBeInTheDocument();
    // The plan way is where it leads; nothing tells the person to use a key instead.
    expect(screen.queryByText(has(s('plan.keyHere')))).toBeNull();
    expect(screen.queryByLabelText(/Anthropic API key/)).toBeNull();
    expect(goButton()!.getAttribute('data-variant')).toBe('primary');
    await userEvent.click(goButton()!);
    expect(go).toHaveBeenCalledTimes(1);
    // It only says and leads: no provider call was made, by opening it or by going.
    expect(calls).toEqual([]);
  });

  it('a list that cannot use Claude Code: the key is chosen (it works here), and the plan stays one choice away as an explanation with its setup', async () => {
    const go = vi.fn();
    setup({ use: 'elsewhere', go });
    expect(keyRadio()).toBeChecked();
    expect(planRadio()).not.toBeChecked();
    expect(screen.getByLabelText(/Anthropic API key/)).toBeInTheDocument();
    // Both ways are named before any press: the plan's label and what it is.
    expect(screen.getByText(s('ps.how.planHint', { computer: 'atlas' }))).toBeInTheDocument();
    await userEvent.click(planRadio());
    expect(screen.queryByLabelText(/Anthropic API key/)).toBeNull();
    expect(screen.getByText(has(s('plan.elsewhere', { computer: 'atlas' })))).toBeInTheDocument();
    expect(screen.getByText(has(s('plan.keyHere')))).toBeInTheDocument();
    // Its setup is offered, quietly: the way that works in this list is the key.
    expect(goButton()!.getAttribute('data-variant')).toBe('secondary');
    await userEvent.click(goButton()!);
    expect(go).toHaveBeenCalledTimes(1);
    // And the key is one press back, its field empty as before.
    await userEvent.click(keyRadio());
    expect((screen.getByLabelText(/Anthropic API key/) as HTMLInputElement).value).toBe('');
    expect(screen.queryByText(has(s('plan.elsewhere', { computer: 'atlas' })))).toBeNull();
  });

  it('a Bot\'s model (helpers): the key is chosen; the plan way says the Bot\'s helpers can use the plan, with its setup and the key\'s place', async () => {
    const go = vi.fn();
    setup({ use: 'helpers', go });
    expect(keyRadio()).toBeChecked();
    await userEvent.click(planRadio());
    expect(screen.getByText(has(s('plan.helpers', { computer: 'atlas' })))).toBeInTheDocument();
    expect(screen.getByText(has(s('plan.keyHere')))).toBeInTheDocument();
    expect(screen.queryByText(has(s('plan.elsewhere', { computer: 'atlas' })))).toBeNull();
    expect(goButton()!.getAttribute('data-variant')).toBe('secondary');
    await userEvent.click(goButton()!);
    expect(go).toHaveBeenCalledTimes(1);
  });

  it.each(['here', 'helpers', 'elsewhere'] as const)('no way to the AI page (%s): the place in words, and no button that could not go', async (use) => {
    setup({ use, go: null });
    await userEvent.click(planRadio());
    expect(screen.getByText(has(s('plan.where')))).toBeInTheDocument();
    expect(goButton()).toBeNull();
    // The key still works from here.
    await userEvent.click(keyRadio());
    expect(screen.getByLabelText(/Anthropic API key/)).toBeInTheDocument();
  });

  it('while the caller saves, the way to the setup waits: disabled, and a press goes nowhere', async () => {
    const go = vi.fn();
    setup({ use: 'here', go, locked: true });
    expect(goButton()).toBeDisabled();
    await userEvent.click(goButton()!);
    expect(go).not.toHaveBeenCalled();
  });

  it('no computer name: the words say "this computer"', () => {
    setup({ use: 'here', go: () => undefined }, { computer: undefined });
    expect(screen.getByRole('radiogroup', { name: s('ps.how.planQ', { computer: s('ps.thisComputer') }) })).toBeInTheDocument();
    expect(screen.getByText(has(s('plan.here', { computer: s('ps.thisComputer') })))).toBeInTheDocument();
  });

  it('not offered (the agent lists no Claude Code): Anthropic is the key alone, with no choice', () => {
    setup(undefined);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByText(s('ps.how.plan'))).toBeNull();
    expect(screen.getByLabelText(/Anthropic API key/)).toBeInTheDocument();
  });

  it('only Anthropic has a Claude plan: another provider given `plan` stays the key alone', () => {
    setup({ use: 'here', go: () => undefined }, { providerId: 'google', providerLabel: 'Google Gemini' });
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.getByLabelText(/Google Gemini API key/)).toBeInTheDocument();
  });

  it('the offer arrives after the key step is up (a late read): the person stays on the key, with the choice now above it', async () => {
    const r = setup(undefined);
    await userEvent.type(screen.getByLabelText(/Anthropic API key/), 'sk-ant-1');
    r.rerender(<ProviderSetup api={api} env={env} providerId="anthropic" providerLabel="Anthropic" computer="atlas" at={null} plan={{ use: 'here', go: () => undefined }} onConnected={() => undefined} />);
    expect(keyRadio()).toBeChecked();
    expect((screen.getByLabelText(/Anthropic API key/) as HTMLInputElement).value).toBe('sk-ant-1');
  });

  it('the offer goes away while the plan way shows (the agent says it has no Claude Code): the key step takes its place', () => {
    const r = setup({ use: 'here', go: () => undefined });
    expect(screen.getByText(has(s('plan.here', { computer: 'atlas' })))).toBeInTheDocument();
    r.rerender(<ProviderSetup api={api} env={env} providerId="anthropic" providerLabel="Anthropic" computer="atlas" at={null} onConnected={() => undefined} />);
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByText(has(s('plan.here', { computer: 'atlas' })))).toBeNull();
    expect(screen.getByLabelText(/Anthropic API key/)).toBeInTheDocument();
  });
});
