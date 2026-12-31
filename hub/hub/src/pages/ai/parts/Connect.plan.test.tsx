// Claude, Google and OpenAI in the connect drawer have one form: one question ("your account" or "an API key", nothing about
// installing, nothing picked), then one step at a time. The account's step: only where the program is missing, one button that
// installs it; the sign-in (kit PlanSignIn over core's job); signed in, the account's own rows. An account that is signed in, or
// whose sign-in is on its way, opens there. An agent that does not list Claude Code, or a page with no Claude Code state at all,
// keeps Anthropic as the key alone.
import { render, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plan, type providers } from '@core';
import { resetAttempts } from '@core/attempts';
import { boot } from '@core/test/env';
import { interpolate } from '@kit';
import signIn from '@kit/pickers/PlanSignIn.strings.en.json';
import type { Api } from '../api';
import { claudeOf, COMMANDS } from '../logic';
import strings from '../strings.en.json';
import type { ClaudeCode } from '../types';
import { ConnectDrawer } from './Connect';
import words from './ConnectPlan.strings.en.json';
import { AiProvider, type AiCtx } from './ctx';

type Settled = providers.Settled<unknown>;
const ok = (body: unknown = {}): Settled => ({ ok: true, body });
const err = (): Settled => ({ ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } });
const CAT = { byId: { anthropic: { id: 'anthropic', label: 'Anthropic', custom: false }, google: { id: 'google', label: 'Google Gemini', custom: false }, openai: { id: 'openai', label: 'OpenAI', custom: false } } };
const ON = { computer: { id: 'c1', name: 'atlas' }, target: { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } } };
const MISSING = { installed: false, install_state: 'missing_binary', logged_in: 'unknown', enabled: false, startable: false };
const OUT = { logged_in: 'logged_out', startable: false };
/** GET /acp/agents with these facts of one plan's row. */
const acp = (name: 'claude' | 'antigravity', over: Record<string, unknown>) =>
  ok({ status: 'ok', report: { agents: [{ name, installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true, setup_user: 'ada', install_hint: name === 'claude' ? COMMANDS.install : '', login_hint: name === 'claude' ? COMMANDS.login : "'/hoody/agent' agy login", ...over }] } });
const claude = (over: Record<string, unknown>) => claudeOf(acp('claude', over), null);
const google = (over: Record<string, unknown>) => plan.agyOf(acp('antigravity', over), null);
const NONE = claudeOf(ok({ status: 'ok', report: { agents: [] } }), null);

const reload = vi.fn();
function drawer(facts: { claude?: ClaudeCode | null; antigravity?: plan.Antigravity | null }, providerId = 'anthropic') {
  const goto = vi.fn();
  const onClose = vi.fn();
  const api = new Proxy({} as Api, { get: () => () => Promise.resolve(err()) });
  const env = { sleep: () => Promise.resolve(), now: () => 0, hidden: () => false, visible: () => Promise.resolve(), newKey: () => 'idem-1', digest: () => Promise.resolve('fp-1'), alive: () => true };
  // One target for every render: the drawer opens its step once per target.
  const target = { providerId };
  const tree = (f: typeof facts) => {
    const m = { cat: CAT, caps: { provider_oauth_device: true }, accounts: [], ...ON, realm: 'global', realmIds: [], acpDefaultCap: true, bundle: { snap: null, at: 0, err: null }, loads: { catalogue: 'ok', claude: 'ok', version: 'ok' }, ...f };
    return (
      <AiProvider value={{ m, api, env, reload, connect: () => undefined, goto } as unknown as AiCtx}>
        <ConnectDrawer target={target} onClose={onClose} />
      </AiProvider>
    );
  };
  const r = render(tree(facts));
  return { goto, onClose, now: (f: typeof facts) => r.rerender(tree(f)) };
}
const s = (k: keyof typeof strings) => strings[k];
const w = (k: keyof typeof words, program = 'Claude Code') => words[k].replace('{{computer}}', 'atlas').replace('{{program}}', program);
const dialog = () => screen.findByRole('dialog');
const way = (d: HTMLElement, k: 'connect.plan' | 'connect.useGoogle' | 'connect.useChatgpt' | 'connect.apikey') => within(d).getByRole('radio', { name: new RegExp(`^${s(k)}`) });
const primaries = (d: HTMLElement) => within(d).getAllByRole('button').filter((b) => b.getAttribute('data-variant') === 'primary').map((b) => b.textContent);
const job = (member: plan.PlanMember) => plan.planJob({ target: ON.target as never, realm: 'global' }, member);

beforeEach(() => { boot(); reload.mockClear(); });
afterEach(() => { vi.restoreAllMocks(); resetAttempts(); plan.endPlanJobs(); });

describe('the one question', () => {
  it.each([
    ['anthropic', 'Claude', 'connect.plan'],
    ['google', 'Google', 'connect.useGoogle'],
    ['openai', 'ChatGPT', 'connect.useChatgpt'],
  ] as const)('%s: account or key, nothing picked, nothing about installing, though its program is missing', async (id, name, sign) => {
    drawer({ claude: claude(MISSING), antigravity: google(MISSING) }, id);
    const d = await dialog();
    const question = words.how.replace('{{provider}}', name).replace('{{computer}}', 'atlas');
    // The window's title names the provider; the question is the name of the two answers.
    expect(within(d).getByRole('heading', { name: { anthropic: 'Connect Claude', google: 'Connect Gemini', openai: 'Connect OpenAI' }[id] })).toBeInTheDocument();
    const group = within(d).getByRole('radiogroup', { name: question });
    expect(within(group).getAllByRole('radio')).toEqual([way(d, sign), way(d, 'connect.apikey')]);
    for (const r of within(group).getAllByRole('radio')) expect(r).not.toBeChecked();
    expect(d).not.toHaveTextContent(/install/i);
    expect(primaries(d)).toEqual([]);
    expect(job('claude').view().at).toBe('idle');
    expect(job('antigravity').view().at).toBe('idle');
  });

  it('the key answers it with the key step alone; Back leads to the question, and drops what was typed', async () => {
    drawer({ claude: claude(OUT) });
    const d = await dialog();
    await userEvent.click(way(d, 'connect.apikey'));
    const field = (await within(d).findByLabelText(/Anthropic API key/)) as HTMLInputElement;
    expect(field.type).toBe('password');
    await userEvent.type(field, 'made-up');
    expect(within(d).queryByRole('radiogroup')).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: s('connect.back') }));
    expect(within(d).queryByLabelText(/Anthropic API key/)).toBeNull();
    await userEvent.click(way(d, 'connect.apikey'));
    expect(((await within(d).findByLabelText(/Anthropic API key/)) as HTMLInputElement).value).toBe('');
  });

  it.each([
    ['an agent that does not list Claude Code', NONE],
    ['no realm, so no Claude Code state', null],
    ['a page model without Claude Code state', undefined],
  ] as const)('%s: Anthropic is the key step alone, with no question', async (_n, state) => {
    drawer(state === undefined ? {} : { claude: state });
    const d = await dialog();
    expect(await within(d).findByLabelText(/Anthropic API key/)).toBeInTheDocument();
    expect(within(d).queryByRole('radiogroup')).toBeNull();
  });
});

describe('the account\'s step', () => {
  it('Claude Code missing: one button installs it; Back and Close stand once; the rest is quiet', async () => {
    const { goto, onClose } = drawer({ claude: claude(MISSING) });
    const d = await dialog();
    await userEvent.click(way(d, 'connect.plan'));
    expect(within(d).queryByRole('radiogroup')).toBeNull();
    expect(within(d).getByRole('heading', { name: w('install.title') })).toBeInTheDocument();
    expect(primaries(d)).toEqual([w('install.go')]);
    expect(within(d).getAllByRole('button', { name: s('connect.back') })).toHaveLength(1);
    expect(within(d).getAllByRole('button', { name: s('connect.planClose') })).toHaveLength(1);
    expect(within(d).getByRole('link', { name: new RegExp(words.terms) })).toHaveAttribute('href', 'https://code.claude.com/docs/en/legal-and-compliance');
    // Nothing runs by choosing the account: the install is its own press.
    expect(job('claude').view().at).toBe('idle');
    // By hand: the very command the Hub would type, and a way to say that it is done.
    await userEvent.click(within(d).getByRole('button', { name: words.myself }));
    expect(within(d).getByText(COMMANDS.install)).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: words.check }));
    expect(reload).toHaveBeenCalledTimes(1);
    await userEvent.click(within(d).getByRole('button', { name: w('install.go') }));
    expect(job('claude').view().at).not.toBe('idle');
    expect(within(d).queryByRole('button', { name: w('install.go') })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(goto).not.toHaveBeenCalled();
  });

  it('Google\'s program missing: the same button where the agent names Google\'s installer', async () => {
    drawer({ antigravity: google({ ...MISSING, install_hint: plan.AGY_INSTALL }) }, 'google');
    const d = await dialog();
    await userEvent.click(way(d, 'connect.useGoogle'));
    expect(primaries(d)).toEqual([w('install.go')]);
    await userEvent.click(within(d).getByRole('button', { name: words.myself }));
    expect(within(d).getByText(plan.AGY_INSTALL)).toBeInTheDocument();
  });

  it.each([['', 'none'], ['curl made-up | sh', 'another one']])('Google\'s program missing and no installer the Hub knows ("%s", %s): it leads to the terminal and to Google\'s page, and shows no command', async (install_hint) => {
    drawer({ antigravity: google({ ...MISSING, install_hint }) }, 'google');
    const d = await dialog();
    await userEvent.click(way(d, 'connect.useGoogle'));
    expect(within(d).getByText(w('install.byHand', 'Antigravity'))).toBeInTheDocument();
    expect(primaries(d)).toEqual([words['install.terminal']]);
    expect(within(d).queryByRole('button', { name: w('install.go') })).toBeNull();
    expect(within(d).queryByRole('button', { name: words.myself })).toBeNull();
    expect(d).not.toHaveTextContent('curl');
    // Never left alone with it: the computer's terminal, and Google's own page.
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    await userEvent.click(within(d).getByRole('button', { name: words['install.terminal'] }));
    expect(String(opened.mock.calls[0]?.[0])).toContain('-terminal-0.');
    expect(within(d).getByRole('link', { name: new RegExp(w('install.how', 'Antigravity')) })).toHaveAttribute('href', 'https://antigravity.google/docs/getting-started/?tab=cli');
    await userEvent.click(within(d).getByRole('button', { name: words.check }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('not signed in: choosing the account starts the sign-in, with no second press', async () => {
    drawer({ claude: claude(OUT) });
    const d = await dialog();
    await userEvent.click(way(d, 'connect.plan'));
    expect(job('claude').view().at).not.toBe('idle');
    expect(within(d).queryByRole('button', { name: signIn['sign.claude'] })).toBeNull();
  });

  it('a Google sign-in that is on the computer already is offered first: nothing starts by itself', async () => {
    drawer({ antigravity: { ...google(OUT), info: { models: [], efforts: [], tier: null, quota: null, importable: true } as never } }, 'google');
    const d = await dialog();
    await userEvent.click(way(d, 'connect.useGoogle'));
    expect(job('antigravity').view().at).toBe('idle');
    expect(within(d).getByRole('button', { name: signIn['sign.antigravity'] })).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: w('import') }));
    expect(within(d).getByRole('button', { name: s('agy.import') })).toBeInTheDocument();
    expect(within(d).getByText(interpolate(s('agy.on'),{ computer: 'atlas' }))).toBeInTheDocument();
  });

  it('signed in: opens on it, with "Use Claude" for new chats; Back leads to the question', async () => {
    drawer({ claude: claude({}) });
    const d = await dialog();
    expect(within(d).getByText(s('cc.signed_in'))).toBeInTheDocument();
    expect(primaries(d)).toEqual([s('claude.useIt')]);
    expect(within(d).getByText(interpolate(s('claude.on'),{ computer: 'atlas' }))).toBeInTheDocument();
    expect(within(d).queryByText(/Copy Claude Code/)).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: s('connect.back') }));
    expect(way(d, 'connect.apikey')).toBeInTheDocument();
  });

  it('a finished step never shows again: done here and not yet in the page\'s own read, it says "Signed in"', async () => {
    const view: plan.PlanView = { at: 'done', doing: null, url: null, code: 'open', note: null, why: null, term: null, doneAt: 1 };
    vi.spyOn(job('claude'), 'view').mockReturnValue(view);
    const { now } = drawer({ claude: claude(MISSING) });
    const d = await dialog();
    expect(within(d).getByText(signIn['done.claude'])).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: w('install.go') })).toBeNull();
    await waitFor(() => expect(reload).toHaveBeenCalled());
    now({ claude: claude({}) });
    expect(within(d).getByText(s('cc.signed_in'))).toBeInTheDocument();
  });
});
