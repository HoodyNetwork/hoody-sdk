// Under All realms a task beside a browser runs in the computer's own realm. A computer in several offers the choice above the message
// box, and nothing is sent before one is chosen.
import pickStrings from '@app/PickRealm.strings.en.json';
import { render, screen, waitFor, within } from '@app/testing';
import { answers, bootFixtureCore, containersRoute, fixtureWorld, queryClient, reply } from '@core';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the realm switch
import { ShellDataProvider } from '@shell/context';
import { provideActiveConversations, type ShellData, type StartOpts, type StartState, type Starter } from '@kit';
// eslint-disable-next-line no-restricted-imports -- a test harness for the reads, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newChatRules } from '../../ai/new/fixtures';
import { AskAgent } from './AskAgent';
import { chatRealmOf, useChatRealm } from './realm';
import strings from './strings.en.json';

const granite = fixtureWorld.computer('granite');
const [A, B] = fixtureWorld.realms.map((r) => r.id) as [string, string];
const row = (...realm_ids: string[]) => ({ ...granite, realm_ids });

describe('the realm of a chat on a computer', () => {
  it('is the one at the top, else the computer\'s own', () => {
    expect(chatRealmOf(A, granite.id, undefined, undefined)).toEqual({ realm: A, several: [] });
    expect(chatRealmOf('all', granite.id, [row(B)], undefined)).toEqual({ realm: B, several: [] });
    expect(chatRealmOf('all', granite.id, [row()], undefined)).toEqual({ realm: 'global', several: [] });
  });
  it('is asked for in a computer of several, and an old choice counts only while the computer is in it', () => {
    expect(chatRealmOf('all', granite.id, [row(A, B)], undefined)).toEqual({ realm: '', several: [A, B] });
    expect(chatRealmOf('all', granite.id, [row(A, B)], B)).toEqual({ realm: B, several: [A, B] });
    expect(chatRealmOf('all', granite.id, [row(A, B)], 'c'.repeat(24))).toEqual({ realm: '', several: [A, B] });
  });
  it('is not known for a computer the list does not hold', () => {
    expect(chatRealmOf('all', granite.id, [], undefined)).toEqual({ realm: '', several: [] });
  });
});

const READY: StartState = { door: { ok: true }, phase: { k: 'none' } };
const starts: { realm: string; text: string; opts: StartOpts }[] = [];
function Box() {
  const [words, setWords] = useState('');
  const realm = useChatRealm(granite.id);
  return <AskAgent rows={[]} at={{ id: granite.id, name: 'granite', project: granite.project_id }} realm={realm} words={words} setWords={setWords} />;
}

afterEach(() => { provideActiveConversations(null); queryClient.clear(); starts.length = 0; });

it('no realm known for the computer: the realms stand under the words that ask for one', async () => {
  // The list does not hold this computer, so its own realms are not known.
  bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, () => answers.ok({ data: { computers: [] } })), ...newChatRules({})] });
  const setRealm = vi.fn();
  const shell: ShellData = { realms: [], realmId: 'all', computers: [], setRealm };
  render(<QueryClientProvider client={queryClient}><ShellDataProvider value={shell}><Box /></ShellDataProvider></QueryClientProvider>);
  expect(await screen.findByText(strings.needRealm.replace('{{computer}}', 'granite'), undefined, { timeout: 5000 })).toBeInTheDocument();
  // The words are at the send button at once; under the box, with the realms, once they have stood a moment (SETTLES_MS).
  const group = await screen.findByRole('group', { name: pickStrings.pick }, { timeout: 5000 });
  await userEvent.click(within(group).getByRole('button', { name: fixtureWorld.realms[1]!.name }));
  expect(setRealm.mock.calls).toEqual([[B]]);
});

it('a computer in two realms: the choice stands above the box, and the task goes to the chosen one', async () => {
  bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, () => answers.ok({ data: { computers: [row(A, B)] } })), ...newChatRules({})] });
  provideActiveConversations({
    open: () => null,
    starter: (_account, place) => ({
      state: () => READY, subscribe: () => () => undefined,
      start: (text, opts) => { starts.push({ realm: place.realm, text, opts }); return true; },
      check: () => undefined, settle: () => true, release: () => undefined,
    } satisfies Starter),
  });
  render(<QueryClientProvider client={queryClient}><Box /></QueryClientProvider>);
  const user = userEvent.setup();
  const choice = await screen.findByRole('button', { name: new RegExp(strings.realm) });
  const box = screen.getByRole('textbox', { name: strings.box });
  await user.type(box, 'Look for dead links{Enter}');
  expect(starts).toHaveLength(0);
  await user.click(choice);
  await user.click((await screen.findAllByRole('option'))[1]!);
  await user.type(box, '{Enter}');
  await waitFor(() => expect(starts).toHaveLength(1));
  expect(starts[0]!.realm).toBe(B);
});
