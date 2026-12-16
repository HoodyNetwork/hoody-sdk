// The Claude plan in the model chooser. Where the caller says the computer's agent lists Claude Code (`hasClaudePlan`),
// Anthropic's words say "Claude plan or API key" and its setup step offers "Use your Claude plan" beside "Use an API key".
// What the plan way does is decided by the caller's own rules, one case per purpose here:
//   - bot, default, explain: their lists never take Claude Code's models. The key is chosen (it works there), and the plan
//     way says where a Claude plan works and offers its setup: the trip to the AI page's connect drawer at Anthropic (its
//     plan step), `away` on the AI page itself, or the place in words when the caller has no way there.
//   - agent with Claude Code's part read: the list takes Claude Code's models, so the step opens on the plan and its
//     setup is the first action.
// Without `hasClaudePlan` (the agent lists no Claude Code, or the caller read none) Anthropic is the key alone, as before.
import { render, screen } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { useMemo } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handoff, providers, type Handoff } from '@core';
import { setTarget, type Target } from '@core/ctx';
import { boot } from '@core/test/env';
import type { Settled } from '@core/providers/types';
import { evidence7k } from './fixtures/evidence7k';
import type { Scenario } from './fixtures/catalogue7k';
import { ModelChooser, type ChooserLeave, type ModelChooserProps } from './ModelChooser';
import type { ModelCatalogue } from './useModelCatalogue';
import strings from './ModelChooser.strings.en.json';
import ps from './ProviderSetup.strings.en.json';

/** The plan way's sentences share one notice: match the text that holds this one. */
const has = (words: string) => (content: string) => content.includes(words);

const A: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };
const calls: string[] = [];
const api = () =>
  new Proxy({} as providers.ProvidersApi, {
    get: (_t, name) => () => {
      calls.push(String(name));
      return Promise.resolve<Settled<unknown>>({ ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } });
    },
  });

type HostProps = Partial<ModelChooserProps> & { scenario?: Scenario; claude?: boolean };
/** A catalogue that holds the fixture evidence (no read is made). */
function Host({ scenario = 'freeOnly', claude = false, ...p }: HostProps) {
  const evidence = useMemo(() => evidence7k(scenario, { claude }), [scenario, claude]);
  const cat: ModelCatalogue = {
    evidence, scope: evidence.scope, reading: false, failedAt: null, retrying: false, retry: () => undefined, pressRetry: () => undefined, setup: null,
    attempt: () => ({ id: 1, minSeq: 1, alive: () => true, end: () => undefined }),
  };
  return (
    <ModelChooser label="Model" catalogue={cat} computer={{ id: 'c1', name: 'atlas', row: { id: 'c1', project_id: 'p1', server_name: 'sv1' } }}
      rules={providers.rulesFor('bot')} purpose="bot" api={api} go={() => undefined} value="" onChoose={() => undefined} {...p} />
  );
}

const origin: Handoff['origin'] = { page: 'bots', href: '/bots?drawer=new', label: 'New Bot', focus: 'nb-model' };
const leaveOf = (o: Partial<ChooserLeave> = {}): ChooserLeave => ({
  origin,
  draft: () => ({ kind: 'newBot', name: 'Ada', instructions: '', link: false, computer: 'c1', model: { spec: 'hoody-ai/hoody-free', consent: false } }),
  to: (id, dest, provider) => `/ai?dest=${dest}${provider ? `&p=${provider}` : ''}&handoff=${id}`,
  ...o,
});

const s = (k: keyof typeof ps, vars: Record<string, string> = {}) => Object.entries(vars).reduce((t, [a, b]) => t.replace(`{{${a}}}`, b), ps[k]);
const needs = (how: 'key' | 'claude' | 'chatgpt') => strings['prov.state.needs_key'].replace('{{how}}', strings[`dir.how.${how === 'claude' ? 'anthropic' : how}`]);
const planRadio = () => screen.getByRole('radio', { name: new RegExp(`^${ps['ps.how.plan']}`) });
const keyRadio = () => screen.getByRole('radio', { name: new RegExp(`^${ps['ps.how.key']}`) });
const goButton = () => screen.queryByRole('button', { name: ps['plan.go'] });

/** Anthropic's drill-in from the ready view. */
const openAnthropic = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Anthropic' }));
  expect(screen.getByRole('heading', { name: 'Anthropic' })).toBeInTheDocument();
};
/** Its setup step. */
const openSetup = async () => {
  await openAnthropic();
  await userEvent.click(screen.getByRole('button', { name: 'Set up Anthropic' }));
  expect(screen.getByRole('heading', { level: 4, name: 'Set up Anthropic' })).toBeInTheDocument();
};

beforeEach(() => {
  boot();
  setTarget(A);
  calls.length = 0;
});

describe('ModelChooser: the words for Anthropic\'s setup', () => {
  it('the agent lists Claude Code: the drill-in says "Needs setup · Claude account or API key"', async () => {
    render(<Host hasClaudePlan />);
    await openAnthropic();
    expect(screen.getByText(needs('claude'))).toBeInTheDocument();
    expect(needs('claude')).toBe('Needs setup · Claude account or API key');
    expect(screen.queryByText(needs('key'))).toBeNull();
  });

  it('the provider list says it too, and only for Anthropic', async () => {
    render(<Host hasClaudePlan />);
    await userEvent.click(screen.getByRole('button', { name: 'Set up a provider' }));
    const rows = [...document.querySelectorAll('[data-provider]')];
    const anthropic = rows.find((r) => r.getAttribute('data-provider') === 'anthropic');
    expect(anthropic?.textContent).toContain(strings['dir.how.anthropic']);
    const others = rows.filter((r) => r.getAttribute('data-provider') !== 'anthropic').map((r) => r.textContent ?? '');
    expect(others.length).toBeGreaterThan(0);
    expect(others.some((x) => x.includes(strings['dir.how.anthropic']))).toBe(false);
  });

  it.each([
    ['the agent lists no Claude Code', { hasClaudePlan: false }],
    ['the caller read nothing about Claude Code', {}],
  ])('%s: "Needs setup · API key", and the setup step is the key alone', async (_n, p) => {
    render(<Host {...p} />);
    await openAnthropic();
    expect(screen.getByText(needs('key'))).toBeInTheDocument();
    expect(screen.queryByText(needs('claude'))).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Set up Anthropic' }));
    const back = screen.getByRole('button', { name: 'Back to models' });
    expect(back).toBeEnabled();
    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByText(ps['ps.how.plan'])).toBeNull();
    expect(screen.getByLabelText(/Anthropic API key/)).toBeInTheDocument();
    await userEvent.click(back);
    expect(screen.getByRole('button', { name: 'Set up Anthropic' })).toHaveFocus();
  });
});

describe('ModelChooser: "Use your Claude plan" where the list cannot use Claude Code', () => {
  it('a Bot\'s model: the key is chosen; the plan way names the Bot\'s helpers and its setup is the trip to the connect drawer at Anthropic', async () => {
    const go = vi.fn();
    render(<Host hasClaudePlan go={go} leave={leaveOf()} />);
    await openSetup();
    expect(screen.getByRole('radiogroup', { name: s('ps.how.planQ', { computer: 'atlas' }) })).toBeInTheDocument();
    expect(keyRadio()).toBeChecked();
    expect(screen.getByLabelText(/Anthropic API key/)).toBeInTheDocument();
    await userEvent.click(planRadio());
    // A Bot can use the plan through its helpers (Claude Code): the way says so, never that the plan is for chats only.
    expect(screen.getByText(has(s('plan.helpers', { computer: 'atlas' })))).toBeInTheDocument();
    expect(screen.queryByText(has(s('plan.elsewhere', { computer: 'atlas' })))).toBeNull();
    expect(screen.getByText(has(ps['plan.keyHere']))).toBeInTheDocument();
    expect(screen.queryByLabelText(/Anthropic API key/)).toBeNull();
    // Nothing was read or sent for the plan way.
    expect(calls.filter((c) => c !== 'version')).toEqual([]);
    await userEvent.click(goButton()!);
    // The trip: the origin replaces this entry, then the AI page's connect drawer at Anthropic (its plan step), with Go back.
    expect(go).toHaveBeenCalledTimes(2);
    expect(go.mock.calls[0]).toEqual(['/bots?drawer=new', { replace: true }]);
    const to = String(go.mock.calls[1]![0]);
    expect(to.startsWith('/ai?dest=connect&p=anthropic&handoff=')).toBe(true);
    const id = /handoff=([0-9a-f]{16})$/.exec(to)?.[1] ?? '';
    expect(handoff.readHandoff('c1', id)).toMatchObject({ dest: 'connect', provider: 'anthropic', origin, draft: { kind: 'newBot', name: 'Ada' } });
  });

  it('the default model, on the AI page itself: the setup stays in the page (away gets the connect drawer at Anthropic), nothing is stored', async () => {
    const go = vi.fn();
    const away = vi.fn();
    render(<Host hasClaudePlan go={go} away={away} purpose="default" rules={providers.rulesFor('default')} />);
    await openSetup();
    expect(keyRadio()).toBeChecked();
    await userEvent.click(planRadio());
    expect(screen.getByText(has(s('plan.elsewhere', { computer: 'atlas' })))).toBeInTheDocument();
    await userEvent.click(goButton()!);
    expect(away).toHaveBeenCalledTimes(1);
    expect(away).toHaveBeenLastCalledWith('connect', 'anthropic');
    expect(go).not.toHaveBeenCalled();
    // The step ended with the leave: the chooser shows its list again.
    expect(screen.queryByRole('heading', { level: 4, name: 'Set up Anthropic' })).toBeNull();
  });

  it('Explain (a one-shot call, no way to the AI page): the plan way says where it is set up, with no button; the key still works here', async () => {
    render(<Host hasClaudePlan purpose="explain" rules={providers.rulesFor('explain')} leave={null} />);
    await openSetup();
    expect(keyRadio()).toBeChecked();
    await userEvent.click(planRadio());
    expect(screen.getByText(has(s('plan.elsewhere', { computer: 'atlas' })))).toBeInTheDocument();
    expect(screen.getByText(has(ps['plan.where']))).toBeInTheDocument();
    expect(goButton()).toBeNull();
    await userEvent.click(keyRadio());
    expect(screen.getByLabelText(/Anthropic API key/)).toBeInTheDocument();
  });

  it('while the caller saves, the plan\'s setup waits like every leave: disabled, nothing stored, nowhere gone', async () => {
    const go = vi.fn();
    const r = render(<Host hasClaudePlan go={go} leave={leaveOf()} />);
    await openSetup();
    await userEvent.click(planRadio());
    r.rerender(<Host hasClaudePlan go={go} leave={leaveOf({ blocked: 'saving' })} />);
    expect(goButton()).toBeDisabled();
    await userEvent.click(goButton()!);
    expect(go).not.toHaveBeenCalled();
  });

  it('sections the draft does not carry are asked about first, as for every leave', async () => {
    const go = vi.fn();
    render(<Host hasClaudePlan go={go} leave={leaveOf({ unsaved: () => ['Voice'] })} />);
    await openSetup();
    await userEvent.click(planRadio());
    await userEvent.click(goButton()!);
    expect(go).not.toHaveBeenCalled();
    expect(screen.getByText(strings['leave.unsaved'].replace('{{sections}}', 'Voice'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['leave.go'] }));
    expect(String(go.mock.calls[1]![0]).startsWith('/ai?dest=connect&p=anthropic&handoff=')).toBe(true);
  });
});

describe('ModelChooser: "Use your Claude plan" where the list takes Claude Code\'s models', () => {
  const agentProps = { purpose: 'agent' as const, rules: providers.rulesFor('agent'), offer: { claude: true }, scenario: 'claudeRows' as const };

  it('the step opens on the plan, and its setup is the first action: the trip to the connect drawer at Anthropic', async () => {
    const go = vi.fn();
    render(<Host hasClaudePlan claude go={go} leave={leaveOf()} {...agentProps} />);
    await openSetup();
    expect(planRadio()).toBeChecked();
    expect(screen.getByText(has(s('plan.here', { computer: 'atlas' })))).toBeInTheDocument();
    expect(screen.queryByText(has(ps['plan.keyHere']))).toBeNull();
    expect(screen.queryByLabelText(/Anthropic API key/)).toBeNull();
    expect(goButton()!.getAttribute('data-variant')).toBe('primary');
    await userEvent.click(goButton()!);
    expect(String(go.mock.calls[1]![0]).startsWith('/ai?dest=connect&p=anthropic&handoff=')).toBe(true);
  });

  it('the key stays one choice away', async () => {
    render(<Host hasClaudePlan claude leave={leaveOf()} {...agentProps} />);
    await openSetup();
    await userEvent.click(keyRadio());
    expect(screen.getByLabelText(/Anthropic API key/)).toBeInTheDocument();
    expect(screen.queryByText(has(s('plan.here', { computer: 'atlas' })))).toBeNull();
  });

  it('the same purpose with no Claude Code part read: its rules take no Claude Code model, so the plan way only explains', async () => {
    render(<Host hasClaudePlan leave={leaveOf()} purpose="agent" rules={providers.rulesFor('agent')} />);
    await openSetup();
    expect(keyRadio()).toBeChecked();
    await userEvent.click(planRadio());
    expect(screen.getByText(has(s('plan.elsewhere', { computer: 'atlas' })))).toBeInTheDocument();
  });
});

describe('ModelChooser: the Claude plan is Anthropic\'s only', () => {
  it('another provider\'s words and step do not change', async () => {
    render(<Host hasClaudePlan />);
    await userEvent.click(screen.getByRole('button', { name: 'OpenAI' }));
    expect(screen.getByText(needs('chatgpt'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Set up OpenAI' }));
    expect(screen.queryByText(ps['ps.how.plan'])).toBeNull();
  });
});
