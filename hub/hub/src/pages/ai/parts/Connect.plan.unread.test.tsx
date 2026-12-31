// The connect drawer opened at Anthropic before Claude Code's read answered (a `?connect=anthropic` link, a model chooser's
// trip): it asks "your account or an API key", never locked onto the key step. An agent that then says it has no Claude Code
// leaves only the key, so the question gives way to the key step. A read that failed with a realm 404 is not "no Claude Code":
// the question stays, and the account's step says that the read failed.
import { render, screen, userEvent, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plan, SourceError, type providers } from '@core';
import { resetAttempts } from '@core/attempts';
import { boot } from '@core/test/env';
import type { Api } from '../api';
import { CAPS, claudeOf, COMMANDS } from '../logic';
import strings from '../strings.en.json';
import type { ClaudeCode } from '../types';
import { ConnectDrawer } from './Connect';
import { AiProvider, type AiCtx } from './ctx';
import { settled } from './model';

type Settled = providers.Settled<unknown>;
const ok = (body: unknown = {}): Settled => ({ ok: true, body });
const err = (): Settled => ({ ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } });
const CAT = { byId: { anthropic: { id: 'anthropic', label: 'Anthropic', custom: false }, google: { id: 'google', label: 'Google Gemini', custom: false } } };
const ON = { computer: { id: 'c1', name: 'atlas' }, target: { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } } };
const acp = (over: Record<string, unknown>) =>
  ok({ status: 'ok', report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true, setup_user: 'ada', install_hint: COMMANDS.install, login_hint: COMMANDS.login, ...over }] } });
const SIGNED_OUT = claudeOf(acp({ logged_in: 'logged_out', startable: false }), null);
const SIGNED_IN = claudeOf(acp({}), null);
const UNAVAILABLE = claudeOf(ok({ status: 'ok', report: { agents: [] } }), null);
/** The read answered 404 not_found (a realm the agent's login does not serve), through the page's own settling. */
const REALM_404 = claudeOf(settled({ isPending: false, data: undefined, error: new SourceError('not_found', 'not_found', 404) }, true), null);

interface View { claude: ClaudeCode | null; load: 'loading' | 'ok' | 'error' }
const api = new Proxy({} as Api, { get: () => () => Promise.resolve(err()) });
const env = { sleep: () => Promise.resolve(), now: () => 0, hidden: () => false, visible: () => Promise.resolve(), newKey: () => 'idem-1', digest: () => Promise.resolve('fp-1'), alive: () => true };
// One target object for every render: the drawer opens its step once per target.
const TARGET = { providerId: 'anthropic' };
const PICK = {};
function tree(v: View) {
  const m = { cat: CAT, caps: {}, accounts: [], ...ON, realm: 'global', realmIds: [], acpDefaultCap: true, bundle: { snap: null, at: 0, err: null }, loads: { catalogue: 'ok', claude: v.load }, claude: v.claude };
  return (
    <AiProvider value={{ m, api, env, reload: () => undefined, connect: () => undefined, goto: vi.fn() } as unknown as AiCtx}>
      <ConnectDrawer target={TARGET} onClose={() => undefined} />
    </AiProvider>
  );
}
const s = (k: keyof typeof strings) => strings[k];
const planRadio = (d: HTMLElement) => within(d).queryByRole('radio', { name: new RegExp(`^${s('connect.plan')}`) });
const keyRadio = (d: HTMLElement) => within(d).queryByRole('radio', { name: new RegExp(`^${s('connect.apikey')}`) });
const keyField = (d: HTMLElement) => within(d).queryByLabelText(/Anthropic API key/);

beforeEach(() => boot());
afterEach(() => { vi.restoreAllMocks(); resetAttempts(); plan.endPlanJobs(); });

describe('the connect drawer at Anthropic, opened before Claude Code\'s read answered', () => {
  it('asks the question: no key field, nothing locked, nothing claimed about Claude Code', async () => {
    render(tree({ claude: null, load: 'loading' }));
    const d = await screen.findByRole('dialog');
    expect(planRadio(d)).not.toBeNull();
    expect(keyRadio(d)).not.toBeNull();
    expect(keyField(d)).toBeNull();
    for (const k of ['cc.signed_out', 'cc.unavailable', 'def.chooseRealm'] as const) expect(within(d).queryByText(s(k))).toBeNull();
  });

  it.each([['signed out', SIGNED_OUT], ['signed in', SIGNED_IN]] as const)('the read lands with Claude Code there, %s: the question stays under the person\'s hand', async (_n, claude) => {
    const r = render(tree({ claude: null, load: 'loading' }));
    const d = await screen.findByRole('dialog');
    r.rerender(tree({ claude, load: 'ok' }));
    expect(planRadio(d)).not.toBeNull();
    expect(keyField(d)).toBeNull();
  });

  it('the read lands with no Claude Code on this agent: the key alone, with the focus in its field', async () => {
    const r = render(tree({ claude: null, load: 'loading' }));
    const d = await screen.findByRole('dialog');
    planRadio(d)!.focus();
    r.rerender(tree({ claude: UNAVAILABLE, load: 'ok' }));
    const field = await within(d).findByLabelText(/Anthropic API key/);
    // The question that held the focus is gone: the key field has it, never the page behind the open drawer.
    expect(document.activeElement).toBe(field);
    expect(within(d).queryByRole('radiogroup')).toBeNull();
    expect(within(d).queryByText(s('cc.unavailable'))).toBeNull();
  });

  it('the account chosen before the read lands, and the agent has no Claude Code: the key step, too', async () => {
    const r = render(tree({ claude: null, load: 'loading' }));
    const d = await screen.findByRole('dialog');
    await userEvent.click(planRadio(d)!);
    r.rerender(tree({ claude: UNAVAILABLE, load: 'ok' }));
    expect(await within(d).findByLabelText(/Anthropic API key/)).toBeInTheDocument();
  });

  it('a question asked over an answered read gives way as well when a later read says "no Claude Code"', async () => {
    const r = render(tree({ claude: SIGNED_OUT, load: 'ok' }));
    const d = await screen.findByRole('dialog');
    expect(planRadio(d)).not.toBeNull();
    r.rerender(tree({ claude: UNAVAILABLE, load: 'ok' }));
    expect(await within(d).findByLabelText(/Anthropic API key/)).toBeInTheDocument();
  });

  it('the read fails with a realm 404: not "no Claude Code", so the question stays and the account\'s step says the read failed', async () => {
    expect(REALM_404.state).toBe('unknown');
    const r = render(tree({ claude: null, load: 'loading' }));
    const d = await screen.findByRole('dialog');
    r.rerender(tree({ claude: REALM_404, load: 'error' }));
    expect(keyField(d)).toBeNull();
    await userEvent.click(planRadio(d)!);
    expect(within(d).getByText(s('claude.loadFailed'))).toBeInTheDocument();
    expect(within(d).queryByText(s('cc.unavailable'))).toBeNull();
  });

  it('a person who chose the key while the read was out stays on it, with what they typed; Back still offers the account', async () => {
    const r = render(tree({ claude: null, load: 'loading' }));
    const d = await screen.findByRole('dialog');
    await userEvent.click(keyRadio(d)!);
    await userEvent.type((await within(d).findByLabelText(/Anthropic API key/)) as HTMLInputElement, 'made-up');
    r.rerender(tree({ claude: SIGNED_OUT, load: 'ok' }));
    expect((keyField(d) as HTMLInputElement).value).toBe('made-up');
    await userEvent.click(within(d).getByRole('button', { name: s('connect.back') }));
    expect(planRadio(d)).not.toBeNull();
  });
});

describe('the connect drawer where the list of models could not be read', () => {
  const unlisted = () => {
    const el = tree({ claude: SIGNED_OUT, load: 'ok' });
    const ctx = (el.props as { value: AiCtx }).value;
    const m = { ...ctx.m, cat: null, caps: { [CAPS.device]: true }, loads: { ...ctx.m.loads, catalogue: 'error', version: 'ok' } } as unknown as AiCtx['m'];
    return <AiProvider value={{ ...ctx, m }}><ConnectDrawer target={PICK} onClose={() => undefined} /></AiProvider>;
  };

  it('Claude, OpenAI and Google all keep their card, and Claude\'s still asks its question', async () => {
    render(unlisted());
    const d = await screen.findByRole('dialog');
    for (const name of [/^Claude/, /^ChatGPT/, /^Google/]) expect(within(d).getByRole('button', { name })).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: /^Claude/ }));
    expect(planRadio(d)).not.toBeNull();
    // Named without the list, too.
    expect(within(d).getByRole('heading', { name: s('connect.titleFor').replace('{{provider}}', 'Claude') })).toBeInTheDocument();
  });
});
