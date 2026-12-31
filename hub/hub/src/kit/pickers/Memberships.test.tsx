// "Use your own account": the three cards in their fixed order, and the OpenAI card in every state of the computer. It stands
// there while the computer is asked and where its agent is too old for the ChatGPT sign-in; a press always has a next step.
import { act, render, screen, userEvent } from '@app/testing';
import type { providers } from '@core';
import { interpolate } from '@kit';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MembershipAction, MembershipOptions, type Memberships } from './Memberships';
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
  it('stand in the order Claude, Google, OpenAI, and the group says whose plan pays', async () => {
    await show({ claude: 'signedIn', antigravity: 'signedOut', chatgpt: { api: agentWith(true), onSignIn: vi.fn() } });
    expect(cards()).toHaveLength(3);
    expect(cards()[0]).toHaveAccessibleName(strings['mc.account.claude']);
    expect(cards()[1]).toHaveAccessibleName(strings['mc.account.antigravity']);
    expect(cards()[2]).toHaveAccessibleName(strings['mc.account.openai']);
    expect(cards()[0]).toHaveAccessibleDescription(`${strings['mc.account.in.claude']}\n${strings['mc.via.claude']}`);
    expect(cards()[1]).toHaveAccessibleDescription(`${strings['mc.account.sign.antigravity']}\n${strings['mc.via.antigravity']}`);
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

  it('names the computer before switching OpenAI from its key to ChatGPT', async () => {
    const api = agentWith(true, { oauth_stored: true, api_key_stored: true, default: 'api_key' });
    await show({ chatgpt: { api, onSignIn: vi.fn(), onModels: vi.fn() } });
    await userEvent.click(openai());
    expect(await screen.findByText(interpolate(strings['mc.account.keyDefault'], { computer: 'atlas' }))).toBeInTheDocument();
  });

  it('cards that take the key too: the heading says so, a key in use shows on its card, and its press opens both ways, starting no sign-in', async () => {
    const onSignIn = vi.fn();
    const onManage = vi.fn();
    await show({ claude: 'signedOut', keys: { claude: false, chatgpt: true }, chatgpt: { api: agentWith(true), onSignIn, onManage } });
    expect(screen.getByRole('radiogroup', { name: strings['mc.accounts'] })).toHaveAccessibleDescription(strings['mc.accountsKeys']);
    expect(cards()[0]).toHaveAccessibleDescription(`${strings['mc.account.sign.claude']}\n${strings['mc.via.claude']}`);
    expect(openai()).toHaveAccessibleDescription(`${strings['mc.via.own_key']}\n${strings['mc.via.chatgpt']}`);
    await userEvent.click(openai());
    expect(onManage).toHaveBeenCalledTimes(1);
    expect(onSignIn).not.toHaveBeenCalled();
  });

  it('cards that take the key too, and whether anybody is signed in could not be read: a press opens both ways, so the key stays within reach', async () => {
    const onSignIn = vi.fn();
    const onManage = vi.fn();
    const api = { ...agentWith(true), auth: vi.fn(async () => ({ ok: false as const, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } })) } as unknown as providers.ProvidersApi;
    await show({ keys: { claude: false, chatgpt: false }, chatgpt: { api, onSignIn, onManage } });
    expect(openai()).toHaveAccessibleDescription(`${strings['mc.account.unknown']}\n${strings['mc.account.connect']}`);
    await userEvent.click(openai());
    expect(onManage).toHaveBeenCalledTimes(1);
    expect(onSignIn).not.toHaveBeenCalled();
  });

  it('the arrow keys walk over the cards and start nothing; Enter and Space press the one that has the focus', async () => {
    const onChoose = vi.fn();
    const onSignIn = vi.fn();
    await show({ claude: 'signedOut', antigravity: 'signedOut', onChoose, onSetup: onChoose, chatgpt: { api: agentWith(true), onSignIn } });
    act(() => cards()[0]!.focus());
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(cards()[2]).toHaveFocus();
    expect(onChoose).not.toHaveBeenCalled();
    expect(onSignIn).not.toHaveBeenCalled();
    await userEvent.keyboard('{Enter}');
    expect(onSignIn).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{ArrowUp}');
    expect(cards()[1]).toHaveFocus();
    expect(onChoose).not.toHaveBeenCalled();
    await userEvent.keyboard(' ');
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose).toHaveBeenCalledWith('antigravity');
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

  it('what the computer can run could not be read: both cards say "Check again", a press asks again, no setup is offered', async () => {
    const recheck = vi.fn();
    const onChoose = vi.fn();
    const onSetup = vi.fn();
    await show({ claude: 'unknown', antigravity: 'unknown', onChoose, onSetup, recheck });
    for (const card of cards()) expect(card).toHaveAccessibleDescription(`${strings['mc.account.unknown']}\n${strings['mc.account.retry']}`);
    expect(screen.queryByText(strings['mc.account.where'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings['mc.account.connect.claude'] })).toBeNull();
    await userEvent.click(cards()[1]!);
    expect(recheck).toHaveBeenCalledTimes(1);
    expect(onChoose).not.toHaveBeenCalled();
    expect(onSetup).not.toHaveBeenCalled();
  });

  it.each(['claude', 'antigravity'] as const)('the button of a chosen account (%s) says and does what its card says: "Check again" asks again, else its setup', async (member) => {
    const recheck = vi.fn();
    const onSetup = vi.fn();
    const accounts: Memberships = { claude: 'unknown', antigravity: 'unknown', onSetup };
    const view = render(<MembershipAction member={member} accounts={{ ...accounts, recheck }} />);
    await userEvent.click(screen.getByRole('button', { name: strings['mc.account.retry'] }));
    expect(recheck).toHaveBeenCalledTimes(1);
    expect(onSetup).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: strings['mc.account.connect'] })).toBeNull();
    view.rerender(<MembershipAction member={member} accounts={{ ...accounts, recheck }} locked />);
    expect(screen.getByRole('button', { name: strings['mc.account.retry'] })).toBeDisabled();
    view.rerender(<MembershipAction member={member} accounts={accounts} />);
    await userEvent.click(screen.getByRole('button', { name: strings['mc.account.connect'] }));
    expect(onSetup).toHaveBeenCalledWith(member);
    expect(recheck).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['claude', 'ready', 'mc.account.choose'],
    ['antigravity', 'signedOut', 'mc.account.sign'],
    ['claude', 'unknown', 'mc.account.retry'],
  ] as const)('that button (%s, then %s) while the state is read: busy, saying so, still focused, and a second press starts nothing', async (member, after, says) => {
    const onSetup = vi.fn();
    const onChoose = vi.fn();
    let reads = 0;
    let answer: () => void = () => {};
    function Host() {
      const [state, setState] = useState<'unknown' | 'checking' | 'ready' | 'signedOut'>('unknown');
      answer = () => setState(after);
      const recheck = () => { reads += 1; setState('checking'); };
      return <MembershipAction member={member} accounts={{ claude: state, antigravity: state, onSetup, onChoose, ...(state === 'unknown' ? { recheck } : {}) }} />;
    }
    render(<Host />);
    act(() => screen.getByRole('button', { name: strings['mc.account.retry'] }).focus());
    await userEvent.keyboard('{Enter}{Enter}');
    const button = screen.getByRole('button', { name: new RegExp(strings['mc.account.checking']) });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).not.toBeDisabled();
    expect(button).toHaveFocus();
    await userEvent.click(button);
    await userEvent.keyboard(' ');
    expect([reads, onSetup.mock.calls.length, onChoose.mock.calls.length]).toEqual([1, 0, 0]);
    act(() => answer());
    expect(screen.getByRole('button', { name: strings[says] })).toHaveFocus();
    expect([reads, onSetup.mock.calls.length, onChoose.mock.calls.length]).toEqual([1, 0, 0]);
  });

  /** The cards of a computer that is asked again on a press; `answer` is what the new read says. */
  async function askedAgain() {
    let answer: (s: 'signedIn' | 'unknown') => void = () => {};
    function Host() {
      const [state, setState] = useState<'unknown' | 'checking' | 'signedIn'>('unknown');
      answer = setState;
      return (
        <>
          <MembershipOptions accounts={{ claude: state, antigravity: state, onChoose: () => undefined, ...(state === 'signedIn' ? {} : { recheck: () => setState('checking') }) }} computer="atlas" />
          <button type="button">Elsewhere</button>
        </>
      );
    }
    await act(async () => { render(<Host />); });
    act(() => cards()[1]!.focus());
    await userEvent.keyboard(' ');
    expect(cards()[1]).toBeDisabled();
    return (s: 'signedIn' | 'unknown') => act(() => answer(s));
  }

  it.each(['signedIn', 'unknown'] as const)('"Check again" by keyboard: the heading has the focus while it is checked, then the card again (%s)', async (after) => {
    const answer = await askedAgain();
    const group = screen.getByRole('radiogroup', { name: strings['mc.accounts'] });
    expect(document.activeElement).not.toBe(cards()[1]);
    expect(group.contains(document.activeElement)).toBe(true);
    answer(after);
    expect(cards()[1]).toHaveFocus();
  });

  it('"Check again", and the person moves on while it is checked: the focus stays where they are', async () => {
    const answer = await askedAgain();
    act(() => screen.getByRole('button', { name: 'Elsewhere' }).focus());
    answer('signedIn');
    expect(screen.getByRole('button', { name: 'Elsewhere' })).toHaveFocus();
  });

  it('the OpenAI card\'s own "Check again" keeps the focus the same way', async () => {
    let answer: (v: unknown) => void = () => {};
    const version = vi.fn()
      .mockResolvedValueOnce({ ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } })
      .mockImplementationOnce(() => new Promise((r) => { answer = r; }));
    await show({ chatgpt: { api: { version, auth: vi.fn() } as unknown as providers.ProvidersApi, onSignIn: vi.fn() } });
    expect(openai()).toHaveAccessibleDescription(`${strings['mc.account.unknown']}\n${strings['mc.account.retry']}`);
    act(() => openai().focus());
    await userEvent.keyboard(' ');
    expect(openai()).toBeDisabled();
    expect(openai()).not.toHaveFocus();
    expect(screen.getByRole('radiogroup').contains(document.activeElement)).toBe(true);
    await act(async () => { answer(ok({ api_version: '1', capabilities: [] })); });
    expect(openai()).toHaveFocus();
  });

  it('for an agent\'s own model, the note tells the OpenAI card from the plans whether or not the agent has the ChatGPT sign-in', async () => {
    await show({ mode: 'chat', claude: 'signedIn', antigravity: 'signedIn', chatgpt: { api: agentWith(false), onSignIn: vi.fn() } });
    expect(openai()).toHaveAccessibleDescription(new RegExp(strings['mc.account.unavailable']));
    expect(screen.getByText(strings['mc.account.agentPlans'])).toBeInTheDocument();
    expect(screen.queryByText(strings['mc.account.agent'])).toBeNull();
  });

  it('a search keeps the matching card only', async () => {
    await show({ claude: 'signedIn', antigravity: 'signedIn', chatgpt: { api: agentWith(true), onSignIn: vi.fn() } }, 'openai');
    expect(cards()).toHaveLength(1);
    expect(openai()).toBeInTheDocument();
  });
});
