// The OpenAI account card in the connect drawer leads to the step the computer's agent can run: the ChatGPT sign-in where the
// agent has it, the API key on an older agent. While the agent's version is still being read the card says it is checking,
// never that the agent is too old.
import { render, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type providers } from '@core';
import { resetAttempts } from '@core/attempts';
import { boot } from '@core/test/env';
import cards from '@kit/pickers/ModelChooser.strings.en.json';
import type { Api } from '../api';
import strings from '../strings.en.json';
import { ConnectDrawer } from './Connect';
import { AiProvider, type AiCtx } from './ctx';

const err = (): providers.Settled<unknown> => ({ ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } });
const CAT = { byId: { openai: { id: 'openai', label: 'OpenAI', custom: false } } };
const ON = { computer: { id: 'c1', name: 'atlas' }, target: { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } } };
/** OpenAI's sign-in reads as signed out; every other call fails. */
const api = new Proxy({} as Api, { get: (_t, call) => () => Promise.resolve(call === 'auth' ? { ok: true, body: { auth: { oauth_stored: false, api_key_stored: false } } } : err()) });
const env = { sleep: () => Promise.resolve(), now: () => 0, hidden: () => false, visible: () => Promise.resolve(), newKey: () => 'idem-1', digest: () => Promise.resolve('fp-1'), alive: () => true };
const TARGET = {};
function tree(caps: Record<string, boolean>, version: 'loading' | 'error' | 'ok', reload: () => void = () => undefined) {
  const m = { cat: CAT, caps, accounts: [], ...ON, realm: 'global', realmIds: [], acpDefaultCap: true, bundle: { snap: null, at: 0, err: null }, loads: { catalogue: 'ok', claude: 'ok', version }, claude: null };
  return (
    <AiProvider value={{ m, api, env, reload, connect: () => undefined, goto: vi.fn() } as unknown as AiCtx}>
      <ConnectDrawer target={TARGET} onClose={() => undefined} />
    </AiProvider>
  );
}
/** The large card: its name and its lines are one button's words. */
const card = (d: HTMLElement) => within(d).getByRole('button', { name: /^ChatGPT/ });

beforeEach(() => boot());
afterEach(() => { vi.restoreAllMocks(); resetAttempts(); });

describe('the OpenAI account card in the connect drawer', () => {
  it('an agent without the ChatGPT sign-in: the card says so and opens the API key', async () => {
    render(tree({}, 'ok'));
    const d = await screen.findByRole('dialog');
    expect(card(d)).toHaveTextContent(cards['mc.account.unavailable']);
    await userEvent.click(card(d));
    expect(await within(d).findByLabelText(/OpenAI API key/)).toBeInTheDocument();
    expect(within(d).queryByRole('radio', { name: new RegExp(`^${strings['connect.useChatgpt']}`) })).toBeNull();
  });

  it('an agent with it (control): the card asks account or key, nothing picked, like Claude\'s and Google\'s', async () => {
    render(tree({ provider_oauth_device: true }, 'ok'));
    const d = await screen.findByRole('dialog');
    await waitFor(() => expect(card(d)).toHaveTextContent(cards['mc.account.chatSign']));
    await userEvent.click(card(d));
    expect(await within(d).findByRole('radio', { name: new RegExp(`^${strings['connect.useChatgpt']}`) })).not.toBeChecked();
    expect(within(d).queryByLabelText(/OpenAI API key/)).toBeNull();
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(`^${strings['connect.apikey']}`) }));
    expect(await within(d).findByLabelText(/OpenAI API key/)).toBeInTheDocument();
    expect(within(d).queryByRole('radiogroup')).toBeNull();
  });

  it('while the version is read the card is checking and takes no press; then it says what the agent can do', async () => {
    const r = render(tree({}, 'loading'));
    const d = await screen.findByRole('dialog');
    expect(card(d)).toHaveAttribute('aria-disabled', 'true');
    expect(card(d)).toHaveTextContent(cards['mc.account.checking']);
    expect(card(d)).not.toHaveTextContent(cards['mc.account.unavailable']);
    await userEvent.click(card(d));
    expect(within(d).queryByLabelText(/OpenAI API key/)).toBeNull();
    r.rerender(tree({}, 'ok'));
    expect(card(d)).not.toHaveAttribute('aria-disabled');
    expect(card(d)).toHaveTextContent(cards['mc.account.unavailable']);
  });

  it('when the version cannot be read the card says so with "Check again", never that the agent is too old; a press reads again', async () => {
    const reload = vi.fn();
    render(tree({}, 'error', reload));
    const d = await screen.findByRole('dialog');
    expect(card(d)).not.toHaveAttribute('aria-disabled');
    expect(card(d)).toHaveTextContent(cards['mc.account.unknown']);
    expect(card(d)).toHaveTextContent(cards['mc.account.retry']);
    expect(card(d)).not.toHaveTextContent(cards['mc.account.unavailable']);
    await userEvent.click(card(d));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(within(d).queryByLabelText(/OpenAI API key/)).toBeNull();
  });
});
