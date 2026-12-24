// "Use your own account": the three cards in their fixed order, and the OpenAI card in every state of the computer. It stands
// there while the computer is asked and where its agent is too old for the ChatGPT sign-in; a press always has a next step.
import { act, render, screen, userEvent } from '@app/testing';
import type { providers } from '@core';
import { describe, expect, it, vi } from 'vitest';
import { MembershipOptions, type Memberships } from './Memberships';
import strings from './ModelChooser.strings.en.json';

const ok = (body: unknown) => ({ ok: true as const, body });
/** The two answers the cards read: the agent's version (does it run the sign-in) and OpenAI's sign-in state. */
const agentWith = (device: boolean, auth: Record<string, unknown> = { oauth_stored: false, api_key_stored: false }) =>
  ({
    version: vi.fn(async () => ok({ api_version: '1', capabilities: device ? [{ name: 'provider_oauth_device', supported: true, available: true }] : [] })),
    auth: vi.fn(async () => ok({ auth })),
  }) as unknown as providers.ProvidersApi;

const cards = () => screen.getAllByRole('radio');
const openai = () => screen.getByRole('radio', { name: strings['mc.account.openai'] });
async function show(accounts: Memberships, query?: string) {
  await act(async () => { render(<MembershipOptions accounts={accounts} computer="atlas" query={query} />); });
}

describe('Use your own account: the cards', () => {
  it('stand in the order Claude, OpenAI, Google, and the group says whose plan pays', async () => {
    await show({ claude: 'signedIn', antigravity: 'signedOut', chatgpt: { api: agentWith(true), onSignIn: vi.fn() } });
    expect(cards()).toHaveLength(3);
    expect(cards()[0]).toHaveAccessibleName(strings['mc.account.claude']);
    expect(cards()[1]).toHaveAccessibleName(strings['mc.account.openai']);
    expect(cards()[2]).toHaveAccessibleName(strings['mc.account.antigravity']);
    expect(cards()[0]).toHaveAccessibleDescription(`${strings['mc.account.in.claude']}\n${strings['mc.via.claude']}`);
    expect(cards()[2]).toHaveAccessibleDescription(`${strings['mc.account.sign.antigravity']}\n${strings['mc.via.antigravity']}`);
    // Said once, on the group: a card's own description never repeats it.
    expect(screen.getByRole('radiogroup', { name: strings['mc.accounts'] })).toHaveAccessibleDescription(strings['mc.accountsHelp']);
  });

  it('OpenAI stands there before the computer is known, saying that it checks', async () => {
    await show({ claude: 'checking', antigravity: 'checking', chatgpt: { api: null, device: 'checking', onSignIn: vi.fn() } });
    expect(cards()).toHaveLength(3);
    expect(openai()).toBeDisabled();
    expect(openai()).toHaveAccessibleDescription(new RegExp(strings['mc.account.checking']));
  });

  it('not signed in: "Sign in with ChatGPT", and a press starts it', async () => {
    const onSignIn = vi.fn();
    await show({ chatgpt: { api: agentWith(true), onSignIn } });
    expect(openai()).toHaveAccessibleDescription(`${strings['mc.account.chatSign']}\n${strings['mc.via.chatgpt']}`);
    await userEvent.click(openai());
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('signed in: "Signed in with ChatGPT", and a press leads to the OpenAI models', async () => {
    const onModels = vi.fn();
    const onSignIn = vi.fn();
    await show({ chatgpt: { api: agentWith(true, { oauth_stored: true, api_key_stored: false, default: 'oauth' }), onSignIn, onModels } });
    expect(openai()).toHaveAccessibleDescription(new RegExp(strings['mc.account.in.chatgpt']));
    await userEvent.click(openai());
    expect(onModels).toHaveBeenCalledTimes(1);
    expect(onSignIn).not.toHaveBeenCalled();
  });

  it('an agent too old for the sign-in: the card stays, says why, and a press opens the way with a key', async () => {
    const onSignIn = vi.fn();
    await show({ chatgpt: { api: agentWith(false), onSignIn } });
    expect(openai()).toBeEnabled();
    expect(openai()).toHaveAccessibleDescription(`${strings['mc.account.unavailable']}\n${strings['mc.account.keyInstead']}`);
    await userEvent.click(openai());
    expect(onSignIn).toHaveBeenCalledTimes(1);
  });

  it('Claude on an agent too old for it: the key where there is a key step, else the card only says why', async () => {
    const onKey = vi.fn();
    const onChoose = vi.fn();
    await show({ claude: 'unavailable', antigravity: 'unavailable', onChoose, onKey });
    await userEvent.click(cards()[0]!);
    expect(onKey).toHaveBeenCalledWith('claude');
    expect(onChoose).not.toHaveBeenCalled();
  });

  it('without a key step the unavailable card cannot be pressed', async () => {
    await show({ claude: 'unavailable', onChoose: vi.fn() });
    expect(cards()[0]).toBeDisabled();
    expect(cards()[0]).toHaveAccessibleDescription(strings['mc.account.unavailable']);
  });

  it('a search keeps the matching card only', async () => {
    await show({ claude: 'signedIn', antigravity: 'signedIn', chatgpt: { api: agentWith(true), onSignIn: vi.fn() } }, 'openai');
    expect(cards()).toHaveLength(1);
    expect(openai()).toBeInTheDocument();
  });
});
