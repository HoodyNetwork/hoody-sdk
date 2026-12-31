// What New chat keeps: the files of its first message (filesKeep.ts), and the model last picked on a computer with how hard it
// thinks (logic.ts PickedOn). On real core (fixture transport) with a fake starter.
import { accountPref, bootFixtureCore, chooseComputer, fixtureWorld, providers, queryClient, reply, type FixtureRequest } from '@core';
import { provideActiveConversations, type ShellData, type StartOpts, type StartState, type Starter } from '@kit';
import listWords from '@kit/pick/strings.en.json';
import { catalogue7k } from '@kit/pickers/fixtures/catalogue7k';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab's routes, not page code
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '@app/fixtures';
import convStrings from '../parts/Conversation.strings.en.json';
import AiTab from '../tab';
import { filesBack, removeFile } from './filesKeep';
import { newChatRules } from './fixtures';
import { parseRemembered } from './logic';
import { PREF_KEY } from './NewChat';
import strings from './NewChat.strings.en.json';

const atlas = fixtureWorld.computers[0]!, second = fixtureWorld.computers[1]!;
const PERSONAL = fixtureWorld.realms[0]!.id;
const shell: ShellData = { realms: [], realmId: PERSONAL, computers: [{ id: atlas.id, name: 'atlas', running: true }, { id: second.id, name: 'second', running: true }] as ShellData['computers'] };
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');

let starts: { text: string; opts: StartOpts }[] = [];
let turns: (phase: StartState['phase']) => void = () => {};
function fakeStarter() {
  const subs = new Set<() => void>();
  let state: StartState = { door: { ok: true }, phase: { k: 'none' } };
  turns = (phase) => { state = { ...state, phase }; for (const f of [...subs]) f(); };
  const starter: Starter = {
    state: () => state,
    subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; },
    start: (text, opts) => {
      if (state.phase.k !== 'none' && state.phase.k !== 'notSent') return false;
      starts.push({ text, opts });
      turns({ k: 'starting' });
      return true;
    },
    check: () => {},
    settle: (shown) => { if (shown !== state.phase) return false; turns({ k: 'none' }); return true; },
    release: () => {},
  };
  provideActiveConversations({ open: () => null, starter: () => starter });
}

/** What the computer answers when the Hub asks for one model that its list lacks: a real one says 404 for a model it does not know. */
const NOT_THERE = { status: 404, body: { error: { code: 'not_found', message: 'unknown model spec' } } };
let one: { status: number; body: unknown } = NOT_THERE;
let asked = 0;

async function open(again = false): Promise<void> {
  if (!again) {
    const r = catalogue7k('threeReady');
    bootFixtureCore({ rules: [
      reply(providers.providerRoutes.modelOfTwo, () => { asked += 1; return one; }),
      reply(providers.providerRoutes.providers, r.providers),
      reply(providers.providerRoutes.models, (req) => (req.query.ready === 'true' ? r.ready : r.models)),
      reply(providers.providerRoutes.auth, (req: FixtureRequest) => r.auth(req.path.split('/')[2] ?? '')),
      ...newChatRules({ claude: {} }),
    ] });
    act(() => chooseComputer(atlas));
  }
  const root = createRootRoute();
  const tab = createRoute({ getParentRoute: () => root, path: '/ai/$', component: AiTab });
  const router = createRouter({ routeTree: root.addChildren([tab]), history: createMemoryHistory({ initialEntries: ['/ai/new'] }) });
  await act(async () => {
    render(
      <ShellDataProvider value={shell}>
        <main id="hub-main"><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></main>
      </ShellDataProvider>,
    );
    await router.load();
  });
  await screen.findByRole('heading', { name: strings.title });
}

beforeEach(() => {
  starts = [];
  one = NOT_THERE;
  asked = 0;
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1300 });
  fakeStarter();
});
afterEach(() => {
  cleanup();
  provideActiveConversations(null);
  queryClient.clear();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

describe('files with the first message', () => {
  const add = async (...files: File[]) => userEvent.upload(document.querySelector('input[type="file"]') as HTMLInputElement, files, { applyAccept: false });
  const notes = () => new File(['first line\nsecond line\n'], 'notes.txt', { type: 'text/plain' });
  const box = () => screen.getByPlaceholderText(strings.placeholder);
  const send = async (text: string) => {
    await userEvent.type(box(), text);
    await waitFor(() => expect(screen.getByRole('button', { name: /^Send/ })).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(screen.getByRole('button', { name: /^Send/ }));
  };

  it('a text file stands at the box, stays while another page is open, goes with Send and is gone from the box', async () => {
    await open();
    await add(notes());
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    cleanup();
    await open(true);
    expect(screen.getByText('notes.txt')).toBeInTheDocument();
    await send('read this');
    expect(starts).toEqual([{ text: 'read this', opts: expect.objectContaining({ files: [{ name: 'notes.txt', text: 'first line\nsecond line\n' }] }) }]);
    expect(starts[0]!.opts.images).toBeUndefined();
    await waitFor(() => expect(screen.queryByText('notes.txt')).toBeNull());
    act(() => turns({ k: 'opened', ref: { computer: 'atlas', realm: PERSONAL, sid: 's-new' } } as StartState['phase']));
    // Its chat is open: nothing brings the file back.
    act(() => filesBack(`${atlas.id}|${PERSONAL}`));
    expect(screen.queryByText('notes.txt')).toBeNull();
  });

  it('a start that sent nothing gives the file back; taken away, it does not go', async () => {
    await open();
    await add(notes());
    await screen.findByText('notes.txt');
    await send('read this');
    act(() => turns({ k: 'notSent', why: '' } as StartState['phase']));
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /notes\.txt/ }));
    await waitFor(() => expect(screen.queryByText('notes.txt')).toBeNull());
    await waitFor(() => expect(box()).toHaveValue('read this'));
    // Beside Send stands the line "Send it now" of the start that did not go.
    await userEvent.click(screen.getByRole('button', { name: /^Send(?! it now)/ }));
    expect(starts).toHaveLength(2);
    expect(starts[1]!.opts.files).toBeUndefined();
  });

  it('a file that is neither text nor an image is refused by its name, and nothing stands at the box', async () => {
    await open();
    await add(new File([new Uint8Array([0, 1, 2, 255, 254])], 'tool.bin'));
    expect(await screen.findByText(fill(convStrings['conv.att.notText'], { name: 'tool.bin' }))).toBeInTheDocument();
    await send('hello');
    expect(starts).toMatchObject([{ text: 'hello' }]);
    expect(starts[0]!.opts.files).toBeUndefined();
    removeFile('none');
  });
});

describe('the model last picked on a computer', () => {
  const chip = () => document.querySelector<HTMLElement>('[data-model-box] [data-pick-field]')!;
  const chipIs = (name: string) => waitFor(() => expect(chip().textContent?.startsWith(name)).toBe(true), { timeout: 4000 });
  const theList = () => screen.findByRole('group', { name: listWords['model.makers'] });
  const kept = () => accountPref(PREF_KEY, parseRemembered).get();
  const pick = async (name: RegExp) => {
    await userEvent.click(chip());
    await theList();
    await userEvent.keyboard('astra');
    await userEvent.click((await screen.findAllByRole('option', { name }))[0]!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  };

  it('a new chat starts with it again, on another computer too', async () => {
    await open();
    await pick(/^GPT-6 Astra/);
    await chipIs('GPT-6 Astra');
    cleanup();
    await open(true);
    await chipIs('GPT-6 Astra');
    // One memory for the whole Hub (kit lastModel): New chat keeps none of its own for a computer any more.
    expect(kept().on ?? []).toEqual([]);
    await act(async () => { chooseComputer(second); await new Promise((r) => setTimeout(r, 300)); });
    await chipIs('GPT-6 Astra');
    await act(async () => { chooseComputer(atlas); await new Promise((r) => setTimeout(r, 300)); });
    await chipIs('GPT-6 Astra');
  });

  const gone = { cid: atlas.id, runsWith: 'hoody' as const, model: 'openai/gpt-0-gone', level: 'high' };
  const line = fill(strings['model.gone'], { model: 'GPT-0 Gone', computer: 'atlas', free: providers.FREE_NAME });
  /** New chat, opened on a computer where that model was picked last. */
  const openKept = async () => {
    await open();
    await waitFor(() => expect(accountPref(PREF_KEY, parseRemembered).set(parseRemembered({ v: 2, agent: null, approvals: 'default', runsWith: 'hoody', on: [gone] }))).toBe(true));
    cleanup();
    await open(true);
  };

  it('one the computer does not know any more: the free model stands there, one line says why, and it is not forgotten', async () => {
    await openKept();
    await chipIs(providers.FREE_NAME);
    expect(await screen.findByText(line)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['model.another'] }));
    expect(await theList()).toBeInTheDocument();
    expect(kept().on).toEqual([gone]);
  });

  it('what starts then is the free model, without the level that was picked for the other one', async () => {
    await openKept();
    await screen.findByText(line);
    await userEvent.type(screen.getByPlaceholderText(strings.placeholder), 'hello');
    await waitFor(() => expect(screen.getByRole('button', { name: /^Send/ })).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(screen.getByRole('button', { name: /^Send/ }));
    expect(starts).toMatchObject([{ text: 'hello', opts: { model: providers.FREE } }]);
    expect(starts[0]!.opts.effort).toBeUndefined();
    expect(kept().on).toEqual([gone]);
  });

  it.each([
    ['the computer could not say', { status: 503, body: { error: 'unavailable' } }],
    ['the computer knows it', { status: 200, body: { model: { spec: gone.model, display_name: 'gpt-0-gone' } } }],
  ])('%s: nothing is called gone, and the pick stands', async (_what, answer) => {
    one = answer;
    await openKept();
    await waitFor(() => expect(asked).toBeGreaterThan(0));
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(screen.queryByText(line)).toBeNull();
    // By the name the computer gives ("gpt-0-gone"), else by one written from the id ("GPT-0 Gone").
    expect(chip()).toHaveTextContent(/gpt-0.gone/i);
  });
});
