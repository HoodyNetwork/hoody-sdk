// "Ask an agent about this": the question goes to the thing's computer once, with the thing as its context and the model of the box; the
// words stay until it is known that they arrived; an example only fills the box; without an agent it says what to do.
import type * as kitModule from '@kit';
import { agentSignInRoutes, answers, bootFixtureCore, capture, chooseComputer, fixtureWorld, queryClient, reply } from '@core';
import { interpolate, type AskStartOutcome } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the window's links, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@app/fixtures';
import { bump } from '@core/ctx';
import kitWords from '../../kit/chat/chat.strings.en.json';
import { newChatRules } from '../ai/new/fixtures';
import { forgetBoxFiles } from '../attach/links';
import { AskBot, type AskedBot } from './AskBot';
import { forgetKept, resetKept } from './kept';
import { AskHere, type AskHereProps } from './links';
import strings from './strings.en.json';

interface Sent { text: string; context?: string; contextLabel?: string; computer?: { id: string }; onStart?: (o: AskStartOutcome) => void }
// `waitsIn`: the realm in which a pressed question waits for the computer's models.
const kit = vi.hoisted(() => ({ sent: [] as unknown[], waitsIn: '' }));
vi.mock('@kit', async (importOriginal) => {
  const real = await importOriginal<typeof kitModule>();
  return {
    ...real,
    askOn: () => true,
    startAgentConversation: (o: unknown) => { kit.sent.push(o); return true; },
    useStartModel: (at: Parameters<typeof real.useStartModel>[0], o: Parameters<typeof real.useStartModel>[1]) => {
      const m = real.useStartModel(at, o);
      return kit.waitsIn === '' ? m : { ...m, controls: { ...m.controls, reading: at?.realm === kit.waitsIn } };
    },
  };
});
// What Billing says is left of the free Hoody AI.
const money = vi.hoisted(() => ({ now: {} as { ai?: { left: number; text: string } } }));
vi.mock('../billing/bar', () => ({ useBarMoney: () => money.now }));
const sent = () => kit.sent as Sent[];
afterEach(() => { cleanup(); resetKept(); forgetBoxFiles(); keepStorage = false; kit.sent.length = 0; kit.waitsIn = ''; money.now = {}; });

const atlas = fixtureWorld.computers[0]!;
const REALM = fixtureWorld.realms[0]!.id;
const LABEL = interpolate(strings.box, { name: 'web' });
const USED_UP = 'Hoody Free: Limit reached · back about 5 PM';
const another = () => screen.queryByRole('button', { name: new RegExp(`^${strings.chooseModel}`) });

const BOT: AskedBot = { key: 'bot-1', uid: 'u-1', name: 'Digest', realm: REALM, asks: false, allowed: [] };
/** One of the computer's Bots is chosen in place of the agent. */
let choose: (bot: AskedBot | null) => void = () => undefined;
/** What the page around the box says anew. */
let change: (now: Partial<AskHereProps>) => void = () => undefined;
function Page({ first }: { first: Partial<AskHereProps> }) {
  const [more, set] = useState(first);
  change = (now) => act(() => set((was) => ({ ...was, ...now })));
  const [bot, setBot] = useState<AskedBot | null>(null);
  choose = (b) => act(() => setBot(b));
  if (bot) return <AskBot about={{ kind: 'program', kindShown: 'Program', name: 'web', id: 'p-1' }} computer={{ id: atlas.id, name: 'atlas', project: atlas.project_id ?? '', server: atlas.server_name ?? '' }} examples={[]} bot={bot} name={bot.name} />;
  return <AskHere about={{ kind: 'program', kindShown: 'Program', name: 'web', id: 'p-1', context: 'It listens on port 3000.' }} computer={{ ...atlas, name: 'atlas' }} source="atlas" examples={['Check that web runs well', 'Two', 'Three', 'Four']} {...more} />;
}
/** A reload of the tab: the page's memory is empty, the tab's storage stays (starting the sample Hub anew would clear it too). */
let keepStorage = false;
const reload = () => { cleanup(); forgetKept(); keepStorage = true; };
/** `only`: the realms the agent's login is limited to. */
async function open(more: Partial<AskHereProps> = {}, realm?: string, only?: string[]) {
  const limited = only && reply(agentSignInRoutes.status, () => answers.ok({ auth_active: true, account_id: capture().account, owner_fingerprint: 'fp-ada', restriction: 'realms', realm_ids: only }));
  bootFixtureCore({ keepStorage, rules: [...(limited ? [limited] : []), ...newChatRules({})], ...(realm ? { realm } : {}) });
  act(() => chooseComputer(atlas));
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <Page first={more} /> }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await act(async () => {
    render(
      <ShellDataProvider value={{ realms: [], realmId: REALM, computers: [{ id: atlas.id, name: 'atlas', running: true }] } as never}>
        <QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>
      </ShellDataProvider>,
    );
    await router.load();
  });
}
const box = () => waitFor(() => { const el = screen.queryByRole('textbox', { name: LABEL }); if (!el) throw new Error(document.body.textContent?.slice(0, 180)); return el; }, { timeout: 15000 });

describe('AskHere', () => {
  it('sends the words once, with the thing as context, and keeps them until they arrived', async () => {
    await open();
    await userEvent.type(await box(), 'Why is it slow?{Enter}');
    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]).toMatchObject({ text: 'Why is it slow?', contextLabel: 'Program web', computer: { id: atlas.id } });
    expect(sent()[0]!.context).toContain('"web" (id p-1)');
    expect(sent()[0]!.context).toContain('port 3000');
    expect(await box()).toHaveValue('Why is it slow?');
    await userEvent.type(await box(), '{Enter}');
    expect(sent()).toHaveLength(1);
    act(() => sent()[0]!.onStart!('sent'));
    await waitFor(async () => expect(await box()).toHaveValue(''));
  }, 30000);

  it('not sent: says so and keeps the words', async () => {
    await open();
    await userEvent.type(await box(), 'Hello{Enter}');
    await waitFor(() => expect(sent()).toHaveLength(1));
    act(() => sent()[0]!.onStart!('notSent'));
    expect(await screen.findByText(strings.notSent)).toBeInTheDocument();
    expect(await box()).toHaveValue('Hello');
  }, 30000);

  it('files go with the question, stay when it was not sent, and leave the box once it arrived', async () => {
    await open();
    await box();
    const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
    await userEvent.upload(input, new File(['line one'], 'notes.txt', { type: 'text/plain' }));
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    // A file alone is no question.
    await userEvent.type(await box(), '{Enter}');
    expect(sent()).toHaveLength(0);
    await userEvent.type(await box(), 'Read it{Enter}');
    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]).toMatchObject({ text: 'Read it', files: [{ name: 'notes.txt', text: 'line one' }] });
    act(() => sent()[0]!.onStart!('notSent'));
    expect(await screen.findByText(strings.notSent)).toBeInTheDocument();
    expect(screen.getByText('notes.txt')).toBeInTheDocument();
    await userEvent.type(await box(), '{Enter}');
    await waitFor(() => expect(sent()).toHaveLength(2));
    act(() => sent()[1]!.onStart!('sent'));
    await waitFor(() => expect(screen.queryByText('notes.txt')).toBeNull());
  }, 30000);

  it('a Bot takes no files here: said when one is pasted, and while the agent\'s box holds some, which stay there', async () => {
    const why = interpolate(strings.botFiles, { bot: BOT.name });
    const notes = new File(['line one'], 'notes.txt', { type: 'text/plain' });
    await open();
    await box();
    choose(BOT);
    const field = await screen.findByRole('textbox', { name: interpolate(strings.boxBot, { bot: BOT.name, name: 'web' }) });
    expect(screen.queryByText(why)).toBeNull();
    act(() => field.focus());
    await userEvent.paste({ files: [notes], types: ['Files'], items: [], getData: () => '' } as unknown as DataTransfer);
    expect(await screen.findByText(why)).toBeInTheDocument();
    expect(screen.queryByText('notes.txt')).toBeNull();
    choose(null);
    await box();
    await userEvent.upload(document.querySelector<HTMLInputElement>('input[type=file]')!, notes);
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    choose({ ...BOT, key: 'bot-2' });
    expect(await screen.findByText(why)).toBeInTheDocument();
    choose(null);
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
  }, 30000);

  it('the words are still there when the box went away and came back, and only for their own thing', async () => {
    await open();
    await userEvent.type(await box(), 'Half a question');
    cleanup();
    await open();
    expect(await box()).toHaveValue('Half a question');
    cleanup();
    await open({ about: { kind: 'program', kindShown: 'Program', name: 'web', id: 'p-2' } });
    expect(await box()).toHaveValue('');
  }, 40000);

  it('the words are still there after a reload of the tab, and gone after a sign-out', async () => {
    await open();
    await userEvent.type(await box(), 'Half a question');
    reload();
    await open();
    expect(await box()).toHaveValue('Half a question');
    expect(sent()).toHaveLength(0);
    cleanup();
    bump('logout');
    await open();
    expect(await box()).toHaveValue('');
  }, 40000);

  it('a question that was on its way at the reload comes back as one that may have arrived', async () => {
    await open();
    await userEvent.type(await box(), 'Hello{Enter}');
    await waitFor(() => expect(sent()).toHaveLength(1));
    reload();
    await open();
    expect(await box()).toHaveValue('Hello');
    expect(await screen.findByText(strings.unknown)).toBeInTheDocument();
    expect(sent()).toHaveLength(1);
  }, 40000);

  it('a session put aside or a late answer takes nothing out of the box, and a question on its way stays on its way', async () => {
    await open();
    await userEvent.type(await box(), 'Hello{Enter}');
    await waitFor(() => expect(sent()).toHaveLength(1));
    act(() => { bump('suspended'); bump('late'); });
    expect(await box()).toHaveValue('Hello');
    expect(screen.queryByText(strings.unknown)).toBeNull();
    act(() => sent()[0]!.onStart!('sent'));
    await waitFor(async () => expect(await box()).toHaveValue(''));
  }, 40000);

  it('the answer to a sending counts also after the box is gone', async () => {
    await open();
    await userEvent.type(await box(), 'Hello{Enter}');
    await waitFor(() => expect(sent()).toHaveLength(1));
    cleanup();
    act(() => sent()[0]!.onStart!('notSent'));
    await open();
    expect(await screen.findByText(strings.notSent)).toBeInTheDocument();
    expect(await box()).toHaveValue('Hello');
  }, 40000);

  it('a computer in several realms, all of them shown: asks for the realm first and sends nothing until one is chosen', async () => {
    const realms = fixtureWorld.realms.slice(0, 2).map((r) => r.id);
    await open({ computer: { ...atlas, name: 'atlas', realm_ids: realms } }, 'all');
    await userEvent.type(await box(), 'Hello{Enter}');
    expect(sent()).toHaveLength(0);
    expect(screen.getByText(strings.realmFirst)).toBeInTheDocument();
    // What a realm does stands over the open list, and a screen reader has it with the field.
    expect(within(await screen.findByRole('dialog', {}, { timeout: 8000 })).getByText(kitWords['realm.info'])).toBeInTheDocument();
    await userEvent.click((await screen.findAllByRole('option', {}, { timeout: 8000 }))[0]!);
    await waitFor(() => expect(screen.getByRole('button', { name: new RegExp(kitWords['realm.ask'].replace('?', '\\?')) })).toHaveAccessibleDescription(kitWords['realm.info']));
    expect(screen.queryByText(strings.realmFirst)).toBeNull();
    await userEvent.type(await box(), '{Enter}');
    await waitFor(() => expect(sent()).toHaveLength(1), { timeout: 8000 });
    expect(realms).toContain((sent()[0] as unknown as { realm?: string }).realm);
  }, 40000);

  it('a realm the agent\'s login does not reach is not offered; where it reaches none, that is said', async () => {
    const [one, two] = fixtureWorld.realms.slice(0, 2).map((r) => r.id) as [string, string];
    const both = { computer: { ...atlas, name: 'atlas', realm_ids: [one, two] } };
    await open(both, 'all', [two]);
    await userEvent.type(await box(), 'Hello');
    await waitFor(async () => {
      if (!sent().length) await userEvent.type(await box(), '{Enter}');
      expect(sent()).toHaveLength(1);
    }, { timeout: 8000 });
    expect((sent()[0] as unknown as { realm?: string }).realm).toBe(two);
    cleanup();
    kit.sent.length = 0;
    await open({ ...both, about: { kind: 'program', kindShown: 'Program', name: 'web', id: 'p-9' } }, 'all', ['f9f9f9f9f9f9f9f9f9f9f9f9']);
    await userEvent.type(await box(), 'Hello');
    expect((await screen.findAllByText(strings.outside, {}, { timeout: 8000 })).length).toBeGreaterThan(0);
    await userEvent.type(await box(), '{Enter}');
    expect(sent()).toHaveLength(0);
  }, 60000);

  it('the agent is signed in again with this realm in another tab: back here, a question can go', async () => {
    const [one] = fixtureWorld.realms.slice(0, 1).map((r) => r.id) as [string];
    const reaches = ['f9f9f9f9f9f9f9f9f9f9f9f9'];
    await open({ computer: { ...atlas, name: 'atlas', realm_ids: [one] } }, 'all', reaches);
    await userEvent.type(await box(), 'Hello');
    expect((await screen.findAllByText(strings.outside, {}, { timeout: 8000 })).length).toBeGreaterThan(0);
    reaches.push(one);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(screen.queryByText(strings.outside)).toBeNull(), { timeout: 8000 });
    await waitFor(async () => {
      if (!sent().length) await userEvent.type(await box(), '{Enter}');
      expect(sent()).toHaveLength(1);
    }, { timeout: 8000 });
  }, 60000);

  it('a question that waits for the models: its realm changes or the computer stops, and it is said to be unsent, the words kept', async () => {
    const [one, two] = fixtureWorld.realms.slice(0, 2).map((r) => r.id) as [string, string];
    const inOne = { ...atlas, name: 'atlas', realm_ids: [one] };
    kit.waitsIn = one;
    await open({ computer: inOne }, 'all');
    await userEvent.type(await box(), 'Hello');
    expect((await screen.findAllByText(strings.reading)).length).toBeGreaterThan(0);
    change({ computer: { ...inOne, realm_ids: [two] } });
    expect(await screen.findByText(strings.notSent)).toBeInTheDocument();
    expect(await box()).toHaveValue('Hello');
    change({ computer: inOne });
    await userEvent.type(await box(), '!');
    expect(screen.queryByText(strings.notSent)).toBeNull();
    change({ off: { why: 'Start atlas first.' } });
    change({ off: undefined });
    expect(await screen.findByText(strings.notSent)).toBeInTheDocument();
    expect(await box()).toHaveValue('Hello!');
  }, 60000);

  it('too long: says so and does not send', async () => {
    await open();
    await userEvent.click(await box());
    await userEvent.paste('x'.repeat(4001));
    expect((await screen.findAllByText(strings.tooLong)).length).toBeGreaterThan(0);
    await userEvent.keyboard('{Enter}');
    expect(sent()).toHaveLength(0);
  }, 40000);

  it('at most three examples; one fills the box and sends nothing', async () => {
    await open();
    expect(screen.queryByRole('button', { name: 'Four' })).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: 'Check that web runs well' }));
    expect(await box()).toHaveValue('Check that web runs well');
    expect(sent()).toHaveLength(0);
  }, 30000);

  it('the free Hoody AI of the server is used up: says until when, and its button opens the list of models', async () => {
    money.now = { ai: { left: 0, text: 'Limit reached · back about 5 PM' } };
    await open({ computer: { ...atlas, name: 'atlas', server_name: 'n12' } });
    const field = await box();
    expect(await screen.findByText(USED_UP, {}, { timeout: 15000 })).toBeInTheDocument();
    // What was learned later leaves the box as it is: the same field, the words and the keyboard in it.
    expect(await box()).toBe(field);
    // Its way to another AI says so also while the computer's models are still being read.
    expect(another()).not.toBeNull();
    // The list with the models, not the window that connects a provider.
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(another()!);
    // The rows come once the computer has answered; the list's own search field is there at once.
    const list = await screen.findByRole('dialog', {}, { timeout: 8000 });
    expect(await within(list).findByPlaceholderText(/provider/)).toBeInTheDocument();
  }, 40000);

  it('used up, in a realm where the agent can\'t be asked: no button for another AI, which could open nothing', async () => {
    money.now = { ai: { left: 0, text: 'Limit reached · back about 5 PM' } };
    await open({ computer: { ...atlas, name: 'atlas', server_name: 'n12' } }, 'all', ['f9f9f9f9f9f9f9f9f9f9f9f9']);
    await userEvent.type(await box(), 'Hello');
    expect(await screen.findByText(USED_UP, {}, { timeout: 15000 })).toBeInTheDocument();
    expect((await screen.findAllByText(strings.outside, {}, { timeout: 15000 })).length).toBeGreaterThan(0);
    expect(another()).toBeNull();
  }, 40000);

  it('used up, with no realm chosen yet: the way to another AI is the realm first', async () => {
    money.now = { ai: { left: 0, text: 'Limit reached · back about 5 PM' } };
    await open({ computer: { ...atlas, name: 'atlas', server_name: 'n12', realm_ids: fixtureWorld.realms.slice(0, 2).map((r) => r.id) } }, 'all');
    expect(await screen.findByText(USED_UP, {}, { timeout: 15000 })).toBeInTheDocument();
    expect(screen.getByText(kitWords['realm.none'])).toBeInTheDocument();
    await userEvent.click(another()!);
    expect((await screen.findAllByRole('option', {}, { timeout: 8000 })).length).toBeGreaterThan(1);
    expect(screen.getByText(strings.realmFirst)).toBeInTheDocument();
  }, 40000);

  it('where no agent can be asked there is no box, only why and the way on', async () => {
    await open({ off: { why: 'Start atlas first.', action: <button type="button">Start</button> } });
    expect(await screen.findByText('Start atlas first.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
  }, 30000);
});
