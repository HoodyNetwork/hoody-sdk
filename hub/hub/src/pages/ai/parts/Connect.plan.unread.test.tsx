// The connect drawer opened at Anthropic before Claude Code's read answered (a `?connect=anthropic` link, a model chooser's
// trip): it opens on "Use your Claude plan", never locked onto the key step. When the read lands the step shows its
// state; only an agent that says it has no Claude Code sends that opening to the key step. A read that failed with a
// realm 404 keeps the plan (it is not "no Claude Code"). Without a realm nothing is read: the key step says so.
import { render, screen, userEvent, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SourceError, type providers } from '@core';
import { resetAttempts } from '@core/attempts';
import { boot } from '@core/test/env';
import cards from '@kit/pickers/ModelChooser.strings.en.json';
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
const UNAVAILABLE = claudeOf(ok({ status: 'ok', report: { agents: [] } }), null);
/** The read answered 404 not_found (a realm the agent's login does not serve), through the page's own settling. */
const REALM_404 = claudeOf(settled({ isPending: false, data: undefined, error: new SourceError('not_found', 'not_found', 404) }, true), null);

interface View { claude: ClaudeCode | null; load: 'loading' | 'ok' | 'error'; realm?: string | null; provider?: string }
const api = new Proxy({} as Api, { get: () => () => Promise.resolve(err()) });
const env = { sleep: () => Promise.resolve(), now: () => 0, hidden: () => false, visible: () => Promise.resolve(), newKey: () => 'idem-1', digest: () => Promise.resolve('fp-1'), alive: () => true };
// One target object for every render: the drawer opens its step once per target.
const TARGET = { providerId: 'anthropic' };
const PICK = {};
function tree(v: View) {
  const m = { cat: CAT, caps: {}, accounts: [], ...ON, realm: v.realm === undefined ? 'global' : v.realm, realmIds: [], acpDefaultCap: true, bundle: { snap: null, at: 0, err: null }, loads: { catalogue: 'ok', claude: v.load }, claude: v.claude };
  return (
    <AiProvider value={{ m, api, env, reload: () => undefined, connect: () => undefined, goto: vi.fn() } as unknown as AiCtx}>
      <ConnectDrawer target={v.provider ? { providerId: v.provider } : TARGET} onClose={() => undefined} />
    </AiProvider>
  );
}
const s = (k: keyof typeof strings) => strings[k];
const planRadio = (d: HTMLElement) => within(d).queryByRole('radio', { name: new RegExp(`^${s('connect.plan')}`) });
const keyRadio = (d: HTMLElement) => within(d).queryByRole('radio', { name: new RegExp(`^${s('connect.apikey')}`) });
const keyField = (d: HTMLElement) => within(d).queryByLabelText(/Anthropic API key/);

beforeEach(() => boot());
afterEach(() => { vi.restoreAllMocks(); resetAttempts(); });

describe('the connect drawer at Anthropic, opened before Claude Code\'s read answered', () => {
  it('opens on the Claude plan with the key beside it, drawing the read as still loading: no key field, nothing locked', async () => {
    render(tree({ claude: null, load: 'loading' }));
    const d = await screen.findByRole('dialog');
    expect(planRadio(d)).toBeChecked();
    expect(keyRadio(d)).not.toBeChecked();
    expect(keyField(d)).toBeNull();
    // Claude Code's state is not claimed before it is read.
    expect(within(d).queryByText(s('cc.signed_out'))).toBeNull();
    expect(within(d).queryByText(s('cc.unavailable'))).toBeNull();
    expect(within(d).queryByText(s('def.chooseRealm'))).toBeNull();
  });

  it('the read lands with Claude Code there: the same step now shows its state, the plan still chosen', async () => {
    const r = render(tree({ claude: null, load: 'loading' }));
    const d = await screen.findByRole('dialog');
    r.rerender(tree({ claude: SIGNED_OUT, load: 'ok' }));
    expect(planRadio(d)).toBeChecked();
    expect(within(d).getByText(s('cc.signed_out'))).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: s('claude.signIn') })).toBeInTheDocument();
    expect(keyField(d)).toBeNull();
  });

  it('the read lands with no Claude Code on this agent: that opening goes to the key step, the key alone', async () => {
    const r = render(tree({ claude: null, load: 'loading' }));
    const d = await screen.findByRole('dialog');
    expect(planRadio(d)).toBeChecked();
    // A keyboard user is on the plan's radio when the read lands.
    planRadio(d)!.focus();
    expect(document.activeElement).toBe(planRadio(d));
    r.rerender(tree({ claude: UNAVAILABLE, load: 'ok' }));
    expect(await within(d).findByLabelText(/Anthropic API key/)).toBeInTheDocument();
    // The step that held the focus is gone: the key field has it, never the page behind the open drawer.
    expect(document.activeElement).toBe(within(d).getByLabelText(/Anthropic API key/));
    expect(within(d).queryByRole('radiogroup')).toBeNull();
    expect(within(d).queryByText(s('cc.unavailable'))).toBeNull();
  });

  it('the read fails with a realm 404: not "no Claude Code", so the plan stays and its step says the read failed, with Try again', async () => {
    expect(REALM_404.state).toBe('unknown');
    const r = render(tree({ claude: null, load: 'loading' }));
    const d = await screen.findByRole('dialog');
    r.rerender(tree({ claude: REALM_404, load: 'error' }));
    expect(planRadio(d)).toBeChecked();
    expect(within(d).getByText(s('claude.loadFailed'))).toBeInTheDocument();
    expect(within(d).queryByText(s('cc.unavailable'))).toBeNull();
    expect(keyField(d)).toBeNull();
  });

  it('a person who chose the key while the read was out stays on the key when it lands, with the plan still offered', async () => {
    const r = render(tree({ claude: null, load: 'loading' }));
    const d = await screen.findByRole('dialog');
    await userEvent.click(keyRadio(d)!);
    await userEvent.type((await within(d).findByLabelText(/Anthropic API key/)) as HTMLInputElement, 'sk-ant-1');
    r.rerender(tree({ claude: SIGNED_OUT, load: 'ok' }));
    expect(keyRadio(d)).toBeChecked();
    expect((keyField(d) as HTMLInputElement).value).toBe('sk-ant-1');
    expect(planRadio(d)).not.toBeNull();
  });

  it('a drawer that opened on an answered read is not moved by a later "no Claude Code": the step shows it', async () => {
    const r = render(tree({ claude: SIGNED_OUT, load: 'ok' }));
    const d = await screen.findByRole('dialog');
    expect(planRadio(d)).toBeChecked();
    r.rerender(tree({ claude: UNAVAILABLE, load: 'ok' }));
    expect(within(d).getByText(s('cc.unavailable'))).toBeInTheDocument();
    expect(keyField(d)).toBeNull();
  });
});

describe('the connect drawer where the list of models could not be read', () => {
  const unlisted = () => {
    const el = tree({ claude: SIGNED_OUT, load: 'ok' });
    const ctx = (el.props as { value: AiCtx }).value;
    const m = { ...ctx.m, cat: null, caps: { [CAPS.device]: true }, loads: { ...ctx.m.loads, catalogue: 'error', version: 'ok' } } as unknown as AiCtx['m'];
    return <AiProvider value={{ ...ctx, m }}><ConnectDrawer target={PICK} onClose={() => undefined} /></AiProvider>;
  };

  it('Claude, OpenAI and Google all keep their card, and Claude\'s still opens its plan', async () => {
    render(unlisted());
    const d = await screen.findByRole('dialog');
    for (const k of ['mc.account.claude', 'mc.account.openai', 'mc.account.antigravity'] as const) expect(within(d).getByRole('radio', { name: cards[k] })).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('radio', { name: cards['mc.account.claude'] }));
    expect(planRadio(d)).toBeChecked();
    // Named without the list, too.
    expect(within(d).getByRole('heading', { name: s('connect.titleFor').replace('{{provider}}', 'Anthropic') })).toBeInTheDocument();
  });
});

describe('the connect drawer at Anthropic with no realm', () => {
  it('nothing is read, so Anthropic is the key alone, and the step says a realm brings the Claude plan', async () => {
    render(tree({ claude: null, load: 'ok', realm: null }));
    const d = await screen.findByRole('dialog');
    expect(await within(d).findByLabelText(/Anthropic API key/)).toBeInTheDocument();
    expect(within(d).queryByRole('radiogroup')).toBeNull();
    expect(within(d).getByText(s('connect.planRealm'))).toBeInTheDocument();
  });

  it('even while a read looks pending: no realm means no Claude Code state, never an optimistic plan', async () => {
    render(tree({ claude: null, load: 'loading', realm: null }));
    const d = await screen.findByRole('dialog');
    expect(await within(d).findByLabelText(/Anthropic API key/)).toBeInTheDocument();
    expect(within(d).queryByRole('radiogroup')).toBeNull();
  });

  it('the realm line is Anthropic\'s only, and only for that reason', async () => {
    render(tree({ claude: null, load: 'ok', realm: null, provider: 'google' }));
    const d = await screen.findByRole('dialog');
    expect(await within(d).findByLabelText(/Google Gemini API key/)).toBeInTheDocument();
    expect(within(d).queryByText(s('connect.planRealm'))).toBeNull();
  });

  it('with a realm and an agent without Claude Code, no realm line shows', async () => {
    render(tree({ claude: UNAVAILABLE, load: 'ok' }));
    const d = await screen.findByRole('dialog');
    expect(await within(d).findByLabelText(/Anthropic API key/)).toBeInTheDocument();
    expect(within(d).queryByText(s('connect.planRealm'))).toBeNull();
  });

  it('a key typed while the read was out is kept when the agent then says it has no Claude Code (the ways go, the key step stays)', async () => {
    const r = render(tree({ claude: null, load: 'loading' }));
    const d = await screen.findByRole('dialog');
    await userEvent.click(keyRadio(d)!);
    const field = (await within(d).findByLabelText(/Anthropic API key/)) as HTMLInputElement;
    await userEvent.type(field, 'sk-ant-1');
    expect(document.activeElement).toBe(field);
    r.rerender(tree({ claude: UNAVAILABLE, load: 'ok' }));
    // The choice is gone (no plan here), and the same key field is still there with what was typed and the focus.
    expect(within(d).queryByRole('radiogroup')).toBeNull();
    expect(within(d).getByLabelText(/Anthropic API key/)).toBe(field);
    expect(field.value).toBe('sk-ant-1');
    expect(document.activeElement).toBe(field);
  });

});
