// New chat on a person's own Claude plan, whatever state that plan is in: a message is never lost and never answered by Hoody
// Free without the person's word. Claude is switched on only by a Send (or a press on its model), once, in the realm the chat is
// made in, and only when the computer says it is off. On real core (fixture transport) with a fake starter.
import { accountPref, answers, bootFixtureCore, chooseComputer, fixtureWorld, plan, providers, queryClient, reply, type FixtureRequest, type FixtureRule } from '@core';
import { provideActiveConversations, type ShellData, type StartOpts, type StartState, type Starter } from '@kit';
import { catalogue7k } from '@kit/pickers/fixtures/catalogue7k';
import listWords from '@kit/pick/strings.en.json';
import pickStrings from '@kit/pickers/ModelPick.strings.en.json';
import planStrings from '@kit/pickers/PlanSignIn.strings.en.json';
import headStrings from '@kit/pickers/ProviderHead.strings.en.json';
import { PLAN_NAMING } from '@kit/pickers/usePlanNaming';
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
import { routes } from '../routes';
import AiTab from '../tab';
import { newChatRules } from './fixtures';
import levels from '@kit/agent/ThinkLevel.strings.en.json';
import { sendInNewChat } from './goOn';
import { parseRemembered } from './logic';
import { PREF_KEY } from './NewChat';
import strings from './NewChat.strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const PERSONAL = fixtureWorld.realms[0]!.id;
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const second = fixtureWorld.computers[1]!;
const shell: ShellData = { realms: [], realmId: PERSONAL, computers: [{ id: atlas.id, name: 'atlas', running: true }, { id: second.id, name: 'second', running: true }] as ShellData['computers'] };
const OPUS = 'claude-code/claude-opus-5-6';
const SONNET = 'claude-code/claude-sonnet-5-6';

/** The computer's Claude: signed in or not, on or off for the realm; `unread`: its agent answers with an error; `named`: it names its models. */
let claude = { signedIn: true, on: true, unread: false, named: true };
/** So many answers from now on do not know of the sign-in yet. */
let lateReads = 0;
/** Every switch that was sent: the realm and what was asked. */
let switches: { realm: unknown; body: unknown }[] = [];
/** The realm the last call named. An agent call carries it in its address alone, so it is read at the transport. */
let realmSent: string | null = null;
/** The computer's own default, when it has one, and what its answer waits for. */
let byDefault: { is: string; after: Promise<void>; model?: string } | null = null;

function world(): FixtureRule[] {
  const r = catalogue7k('threeReady');
  const pid = (req: FixtureRequest) => req.path.split('/')[2] ?? '';
  return [
    reply(providers.providerRoutes.providers, r.providers),
    reply(providers.providerRoutes.models, (req) => (req.query.ready === 'true' ? r.ready : r.models)),
    reply(providers.providerRoutes.auth, (req) => r.auth(pid(req))),
    reply(plan.planRoutes.acp, () => {
      if (claude.unread) return answers.refused(500, 'internal_error');
      const isIn = claude.signedIn && !(lateReads > 0 && lateReads-- > 0);
      return answers.ok({
        status: 'ok',
        report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: isIn ? 'logged_in' : 'logged_out', enabled: claude.on, startable: isIn }] },
        claude_code: { models: claude.named ? [{ id: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6' }, { id: 'claude-opus-5-6', label: 'Claude Opus 5.6' }] : [], aliases: [], efforts: ['low'] },
      });
    }),
    reply(plan.planRoutes.acpEnabled, (req) => {
      switches.push({ realm: realmSent, body: req.body });
      claude = { ...claude, on: true };
      return answers.ok({ status: 'ok' });
    }),
    ...(byDefault?.model !== undefined ? [reply(routes.acpDefault, () => (byDefault!.model === 'unread' ? answers.refused(500, 'internal_error') : answers.ok({ delegated_agent: byDefault!.is, model: byDefault!.model, effort: '' })))] : []),
    ...newChatRules({ claude: {}, noLevel: !takesLevel, ...(byDefault ? { acpDefault: byDefault.is } : {}) }),
  ];
}

/** The computer's agent takes a thinking level with a new chat. */
let takesLevel = true;
let starts: { text: string; opts: StartOpts }[] = [];
/** One starter per computer: a start goes on while its page is away, and a test says what came of it (`turns`). */
const places = new Map<string, { starter: Starter; turns: (phase: StartState['phase']) => void }>();
function place(id: string) {
  const was = places.get(id);
  if (was) return was;
  const subs = new Set<() => void>();
  let state: StartState = { door: { ok: true }, phase: { k: 'none' } };
  const turns = (phase: StartState['phase']) => { state = { ...state, phase }; for (const f of [...subs]) f(); };
  const starter: Starter = {
    state: () => state,
    subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; },
    start: (text, opts) => {
      if (state.phase.k !== 'none') return false;
      starts.push({ text, opts });
      turns({ k: 'starting' });
      return true;
    },
    check: () => {},
    settle: (shown) => { if (shown !== state.phase) return false; turns({ k: 'none' }); return true; },
    release: () => {},
  };
  const made = { starter, turns };
  places.set(id, made);
  return made;
}
function fakeStarter() {
  places.clear();
  provideActiveConversations({ open: () => null, starter: (_account, at) => place(at.computer.id).starter });
}

/** `again`: the same Hub load drawn again, as after a look at another page. */
async function open(o: { again?: boolean; remembered?: object; path?: string } = {}): Promise<{ state: { location: { pathname: string } } }> {
  if (!o.again) {
    const wire = bootFixtureCore({ rules: world() });
    const fetchIt = wire.fetch.bind(wire);
    wire.fetch = async (url, init, meta) => {
      if (byDefault && new URL(url, 'http://fixture.invalid').pathname.endsWith('/acp/default')) await byDefault.after;
      if (init.method === 'PUT') realmSent = new URL(url, 'http://fixture.invalid').searchParams.get('realm');
      return fetchIt(url, init, meta);
    };
    act(() => chooseComputer(atlas));
  }
  // The list of models stands in the address (?win=), so the page needs its own route: under the root alone that change leads to "/".
  const root = createRootRoute();
  const tab = createRoute({ getParentRoute: () => root, path: '/ai/$', component: AiTab });
  const router = createRouter({ routeTree: root.addChildren([tab]), history: createMemoryHistory({ initialEntries: [o.path ?? '/ai/new'] }) });
  await act(async () => {
    render(
      <ShellDataProvider value={shell}>
        <main id="hub-main">
          <QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>
        </main>
      </ShellDataProvider>,
    );
    await router.load();
  });
  await screen.findByRole('heading', { name: strings.title });
  const kept = o.remembered;
  if (!kept) return router;
  await waitFor(() => expect(accountPref(PREF_KEY, parseRemembered).set(parseRemembered({ v: 2, agent: null, approvals: 'default', ...kept }))).toBe(true));
  cleanup();
  return open({ again: true });
}
/** The closed model field in the message box; its provider's mark stands beside the name, which leaves the provider out. */
const chip = () => document.querySelector<HTMLElement>('[data-model-box] [data-pick-field]')!;
const chipIs = (name: string) => waitFor(() => expect(chip().textContent?.trim()).toMatch(new RegExp(`^${name.replace(/^Claude (?=\S)/, '').replace(/\./g, '\\.')}\\b`)), { timeout: 5000 });
/** Opens the one model list; its window. */
const openList = async () => {
  await waitFor(() => expect(chip()).not.toBeNull());
  await userEvent.click(chip());
  return theList();
};
const theList = async () => (await screen.findByRole('group', { name: listWords['model.makers'] })).closest<HTMLElement>('[role="dialog"]')!;
/** Claude on top of the open list, while it isn't connected: the press starts its sign-in, in a window of its own. */
const pressClaude = async () => userEvent.click(await screen.findByRole('button', { name: `Claude ${listWords['model.signIn']}` }, { timeout: 5000 }));
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 5000 });
const box = () => screen.getByRole('textbox', { name: /.*/ });
const typeAndSend = async (text: string) => {
  await userEvent.type(screen.getByPlaceholderText(strings.placeholder), text);
  await waitFor(() => expect(screen.getByRole('button', { name: /^Send/ })).not.toHaveAccessibleDescription(strings['send.agentLoading']));
  await userEvent.click(screen.getByRole('button', { name: /^Send/ }));
};
const signedOut = fill(strings['plan.out.claude'], { computer: 'atlas' });

beforeEach(() => {
  claude = { signedIn: true, on: true, unread: false, named: true };
  switches = [];
  lateReads = 0;
  byDefault = null;
  takesLevel = true;
  starts = [];
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 1300 });
  fakeStarter();
});
afterEach(() => {
  cleanup();
  plan.endPlanJobs();
  provideActiveConversations(null);
  queryClient.clear();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

describe('New chat on a person\'s own Claude plan', () => {
  it('two presses: the chip, then "Claude Sonnet 5.6" in the one list; it is remembered, and the chat starts on exactly that model', async () => {
    await open();
    const list = await openList();
    const row = await within(list).findByRole('option', { name: /^Sonnet 5\.6/ });
    expect(await within(list).findByRole('button', { name: `Claude ${listWords['model.connected']}` })).toBeInTheDocument();
    await userEvent.click(row);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await chipIs('Claude Sonnet 5.6');
    await waitFor(() => expect(accountPref(PREF_KEY, parseRemembered).get()).toMatchObject({ runsWith: 'claude', model: SONNET }));
    await typeAndSend('hello');
    expect(starts).toEqual([{ text: 'hello', opts: expect.objectContaining({ claude: { model: SONNET } }) }]);
    // It was on already: nothing is switched.
    expect(switches).toEqual([]);
  });

  it('how hard it thinks stands beside the model, and the level picked goes with the start', async () => {
    await open({ remembered: { runsWith: 'claude', approvals: 'default' } });
    await userEvent.click(await screen.findByRole('button', { name: 'How hard it thinks: Default' }));
    await userEvent.click(await screen.findByRole('menuitemradio', { name: /^Low/ }));
    await screen.findByRole('button', { name: 'How hard it thinks: Low' });
    await typeAndSend('hello');
    await waitFor(() => expect(starts).toHaveLength(1));
    expect(starts[0]!.opts).toMatchObject({ effort: 'low' });
  });

  it('an agent that does not say it takes a level: the control is off and says so, and the start says nothing of one', async () => {
    takesLevel = false;
    await open({ remembered: { runsWith: 'claude', approvals: 'default' } });
    await chipIs('Claude Opus 5.6');
    expect(screen.queryByRole('button', { name: /^How hard it thinks/ })).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: levels['tl.title'] })).toHaveAccessibleDescription(levels['tl.why.old']));
    await typeAndSend('hello');
    await waitFor(() => expect(starts).toHaveLength(1));
    expect(starts[0]!.opts).not.toHaveProperty('effort');
  });

  it('a remembered Claude that is only off: opening the page switches nothing on, Send does it once in the chat\'s realm, and the message goes to Claude', async () => {
    claude = { ...claude, on: false };
    await open({ remembered: { runsWith: 'claude', approvals: 'strict' } });
    await chipIs('Claude Opus 5.6');
    expect(switches).toEqual([]);
    expect(screen.queryByText(signedOut)).toBeNull();
    await typeAndSend('fix the build');
    await waitFor(() => expect(starts).toHaveLength(1));
    // The permission the person chose is the one the chat starts with.
    expect(starts[0]).toEqual({ text: 'fix the build', opts: expect.objectContaining({ claude: { model: OPUS }, strict: true }) });
    expect(switches).toEqual([{ realm: PERSONAL, body: { enabled: true } }]);
  });

  it('signed out: it is said, Send starts nothing and opens the sign-in under the model; once signed in the message goes by itself, once', async () => {
    claude = { ...claude, signedIn: false, on: false };
    const router = await open({ remembered: { runsWith: 'claude', model: OPUS } });
    expect(await screen.findByText(signedOut)).toBeInTheDocument();
    await chipIs('Claude Opus 5.6');
    await typeAndSend('fix the build');
    const list = await screen.findByRole('dialog', { name: strings['model.title'] });
    expect(starts).toEqual([]);
    expect(router.state.location.pathname).toBe('/ai/new');
    // The person signs in (this computer's terminal is not in this world, so its sign-in stops with "Try again", which reads).
    claude = { ...claude, signedIn: true };
    await userEvent.click(await within(list).findByRole('button', { name: planStrings.again }));
    await waitFor(() => expect(starts).toHaveLength(1), { timeout: 5000 });
    expect(starts[0]).toMatchObject({ text: 'fix the build', opts: { claude: { model: OPUS } } });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText(signedOut)).toBeNull();
  });

  it('signed out, a message waits, and the person looks at Bot: it no longer goes by itself', async () => {
    claude = { ...claude, signedIn: false, on: false };
    await open({ remembered: { runsWith: 'claude', model: OPUS } });
    await chipIs('Claude Opus 5.6');
    await typeAndSend('fix the build');
    await screen.findByRole('dialog', { name: strings['model.title'] });
    await userEvent.keyboard('{Escape}');
    await closed();
    await userEvent.click(screen.getByRole('tab', { name: /^Bot/ }));
    await userEvent.click(screen.getByRole('tab', { name: /^Agent/ }));
    const list = await openList();
    claude = { ...claude, signedIn: true };
    const again = within(list).queryByRole('button', { name: planStrings.again });
    if (again) await userEvent.click(again); else await pressClaude();
    await waitFor(() => expect(screen.queryByText(signedOut)).toBeNull(), { timeout: 5000 });
    expect(starts).toEqual([]);
  });

  it('signed out and only "Claude" pressed: signed in, its models stand there with the newest Claude Opus selected, remembered as a pick is; Send sends on it', async () => {
    claude = { ...claude, signedIn: false, on: false };
    await open();
    await openList();
    claude = { ...claude, signedIn: true };
    await pressClaude();
    await chipIs('Claude Opus 5.6');
    await waitFor(() => expect(accountPref(PREF_KEY, parseRemembered).get()).toMatchObject({ runsWith: 'claude', model: OPUS }));
    // The sign-in's window has nothing left to say.
    await closed();
    const list = await openList();
    expect(await within(list).findByRole('option', { name: /^Opus 5\.6/ })).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{Escape}');
    await closed();
    await typeAndSend('hello');
    expect(starts).toEqual([{ text: 'hello', opts: expect.objectContaining({ claude: { model: OPUS } }) }]);
  });

  it('the same, with the computer\'s own default for new chats among them: that one is selected', async () => {
    byDefault = { is: 'claude', after: Promise.resolve(), model: 'claude-sonnet-5-6' };
    claude = { ...claude, signedIn: false };
    await open({ remembered: { runsWith: 'hoody' } });
    await openList();
    claude = { ...claude, signedIn: true };
    await pressClaude();
    await chipIs('Claude Sonnet 5.6');
    await closed();
  });

  it('signed out and only "Claude" pressed, another model than the selected one is picked: it is the chat\'s', async () => {
    claude = { ...claude, signedIn: false, on: false };
    await open();
    await openList();
    claude = { ...claude, signedIn: true };
    await pressClaude();
    // The sign-in is done and its window closed; another one is a press in the list away.
    await chipIs('Claude Opus 5.6');
    await closed();
    await userEvent.click(await within(await openList()).findByRole('option', { name: /^Sonnet 5\.6/ }));
    await closed();
    await chipIs('Claude Sonnet 5.6');
    await waitFor(() => expect(accountPref(PREF_KEY, parseRemembered).get()).toMatchObject({ runsWith: 'claude', model: SONNET }));
    await typeAndSend('hello');
    expect(starts).toEqual([{ text: 'hello', opts: expect.objectContaining({ claude: { model: SONNET } }) }]);
  });

  it('signed in, and the next reads do not know of it yet: it says once that the models are on their way, also after the list was closed; nothing goes back to the sign-in', async () => {
    claude = { ...claude, signedIn: false };
    await open();
    await openList();
    let done = false;
    const back = new Set<string>();
    const watch = new MutationObserver(() => {
      if (!done) return;
      const text = document.body.textContent ?? '';
      for (const w of [signedOut, pickStrings['row.signClaude'], planStrings['sign.claude'], planStrings['work.link']]) if (text.includes(w)) back.add(w);
    });
    watch.observe(document.body, { subtree: true, childList: true, characterData: true });
    const off = plan.onPlanReady(() => { done = true; lateReads = 6; });
    try {
      claude = { ...claude, signedIn: true };
      await pressClaude();
      const list = await screen.findByRole('dialog', { name: strings['model.title'] });
      expect(await within(list).findByText(planStrings['done.claude'], undefined, { timeout: 5000 })).toBeInTheDocument();
      expect(list.textContent?.split(planStrings['models.claude'])).toHaveLength(2);
      await userEvent.keyboard('{Escape}');
      await closed();
      // Its button in the list leads back to the same wait, never to a second sign-in.
      const tile = within(await openList()).getByRole('button', { name: /^Claude/ });
      expect(tile).toHaveAccessibleName(`Claude ${listWords['model.connected']}`);
      await userEvent.click(tile);
      const again = await screen.findByRole('dialog', { name: strings['model.title'] });
      expect(await within(again).findByText(planStrings['done.claude'])).toBeInTheDocument();
      expect(within(again).getByText(planStrings['models.claude'])).toBeInTheDocument();
      await waitFor(() => expect(chip().textContent).toMatch(/^Opus 5\.6/), { timeout: 15_000 });
      expect([...back]).toEqual([]);
    } finally {
      watch.disconnect();
      off();
    }
  }, 60_000);

  it('a Claude remembered without a model, signed out: the chip says Claude, and a Send that waited comes to the list: Claude Opus is selected, and the message waits for its press', async () => {
    claude = { ...claude, signedIn: false, on: false };
    await open({ remembered: { runsWith: 'claude' } });
    await screen.findByText(signedOut);
    await chipIs('Claude');
    await typeAndSend('hello');
    const list = await screen.findByRole('dialog', { name: strings['model.title'] });
    claude = { ...claude, signedIn: true };
    await userEvent.click(await within(list).findByRole('button', { name: planStrings.again }));
    await chipIs('Claude Opus 5.6');
    await act(async () => { await new Promise((r) => setTimeout(r, 1000)); });
    expect(starts, 'it does not go on a model that was not shown').toEqual([]);
    await closed();
    await userEvent.click(screen.getByRole('button', { name: /^Send/ }));
    await waitFor(() => expect(starts).toEqual([{ text: 'hello', opts: expect.objectContaining({ claude: { model: OPUS } }) }]));
  });

  it('a message sent in a folder\'s box goes on by itself only once the computer\'s default is known, and then on that one', async () => {
    let known = () => {};
    byDefault = { is: 'claude', after: new Promise((r) => { known = r; }), model: 'claude-sonnet-5-6' };
    await open({ path: `/ai/new?folder=/srv/relay&on=${atlas.id.slice(-12)}` });
    sendInNewChat({ cid: atlas.id, realm: PERSONAL, folder: '/srv/relay' }, 'hello');
    await userEvent.type(screen.getByPlaceholderText(strings.placeholder), 'hello');
    await waitFor(() => expect(screen.getByRole('button', { name: /^Send/ })).not.toHaveAttribute('aria-disabled', 'true'));
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(starts, 'it does not start on Hoody Free meanwhile').toEqual([]);
    known();
    await waitFor(() => expect(starts).toEqual([{ text: 'hello', opts: expect.objectContaining({ claude: { model: SONNET } }) }]));
  });

  it('a model picked while that message still waits is no Send: it stays in the box for the person\'s own press', async () => {
    let known = () => {};
    byDefault = { is: 'claude', after: new Promise((r) => { known = r; }), model: 'claude-sonnet-5-6' };
    await open({ path: `/ai/new?folder=/srv/relay&on=${atlas.id.slice(-12)}` });
    sendInNewChat({ cid: atlas.id, realm: PERSONAL, folder: '/srv/relay' }, 'hello');
    await userEvent.type(screen.getByPlaceholderText(strings.placeholder), 'hello');
    await userEvent.click(await within(await openList()).findByRole('option', { name: /^Opus 5\.6/ }));
    await closed();
    await chipIs('Claude Opus 5.6');
    known();
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(starts).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: /^Send/ }));
    await waitFor(() => expect(starts).toEqual([{ text: 'hello', opts: expect.objectContaining({ claude: { model: OPUS } }) }]));
  });

  describe('Claude is this computer\'s default for new chats, signed out, and the person sends a message and signs in', () => {
    const defaultIs = (model: string) => { byDefault = { is: 'claude', after: Promise.resolve(), model }; claude = { ...claude, signedIn: false }; };
    const sendAndSignIn = async () => {
      await screen.findByText(signedOut);
      await typeAndSend('hello');
      const list = await screen.findByRole('dialog', { name: strings['model.title'] });
      expect(starts).toEqual([]);
      claude = { ...claude, signedIn: true };
      await userEvent.click(await within(list).findByRole('button', { name: planStrings.again }));
    };

    it('the default names its model: the message goes on that model by itself, with no second choice', async () => {
      defaultIs('claude-sonnet-5-6');
      await open();
      await chipIs('Claude Sonnet 5.6');
      await sendAndSignIn();
      await waitFor(() => expect(starts).toEqual([{ text: 'hello', opts: expect.objectContaining({ claude: { model: SONNET } }) }]), { timeout: 5000 });
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    it.each([['changed to another model', 'claude-opus-5-6'], ['changed to no model', ''], ['not readable any more', 'unread']])('while the message waits the default is %s: it does not go on a model that was not shown', async (_what, next) => {
      defaultIs('claude-sonnet-5-6');
      await open();
      await chipIs('Claude Sonnet 5.6');
      await typeAndSend('hello');
      const list = await screen.findByRole('dialog', { name: strings['model.title'] });
      expect(starts).toEqual([]);
      byDefault!.model = next;
      await act(async () => { await queryClient.invalidateQueries(); });
      await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
      claude = { ...claude, signedIn: true };
      const go = within(list).queryByRole('button', { name: planStrings.again });
      if (go) await userEvent.click(go);
      await act(async () => { await new Promise((r) => setTimeout(r, 3000)); });
      expect(starts).toEqual([]);
      expect(screen.getByPlaceholderText(strings.placeholder)).toHaveValue('hello');
    });

    it('the default names none: the newest Claude Opus is selected, and the message waits for its press', async () => {
      defaultIs('');
      await open();
      await chipIs('Claude');
      await sendAndSignIn();
      await chipIs('Claude Opus 5.6');
      await act(async () => { await new Promise((r) => setTimeout(r, 1000)); });
      expect(starts).toEqual([]);
    });

    it('the person\'s own remembered model goes before the default', async () => {
      defaultIs('claude-sonnet-5-6');
      await open({ remembered: { runsWith: 'claude', model: OPUS } });
      await chipIs('Claude Opus 5.6');
      await sendAndSignIn();
      await waitFor(() => expect(starts).toEqual([{ text: 'hello', opts: expect.objectContaining({ claude: { model: OPUS } }) }]), { timeout: 5000 });
    });
  });

  it('the default names a model that this computer does not list: none takes its place, and the list names the missing one', async () => {
    byDefault = { is: 'claude', after: Promise.resolve(), model: 'claude-fable-5-1' };
    await open();
    await chipIs('Claude');
    await typeAndSend('hello');
    expect(await within(await theList()).findByText(fill(pickStrings['row.gone'], { missing: 'Claude Fable 5.1', name: 'Claude' }))).toBeInTheDocument();
    expect(starts).toEqual([]);
  });

  it('Hoody Free answers only on the person\'s own press, for this chat alone; Claude stays the remembered choice', async () => {
    claude = { ...claude, signedIn: false };
    await open({ remembered: { runsWith: 'claude' } });
    await screen.findByText(signedOut);
    await typeAndSend('hello');
    await screen.findByRole('dialog', { name: strings['model.title'] });
    expect(starts).toEqual([]);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText(new RegExp(strings['plan.waits']))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: fill(strings['plan.free'], { free: providers.FREE_NAME }) }));
    expect(starts).toEqual([{ text: 'hello', opts: expect.objectContaining({ model: providers.FREE }) }]);
    expect(starts[0]!.opts.claude).toBeUndefined();
    expect(accountPref(PREF_KEY, parseRemembered).get().runsWith).toBe('claude');
  });

  it('words changed while the message waits are never sent by themselves', async () => {
    claude = { ...claude, signedIn: false };
    await open({ remembered: { runsWith: 'claude', model: OPUS } });
    await screen.findByText(signedOut);
    await typeAndSend('hello');
    await screen.findByRole('dialog', { name: strings['model.title'] });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.type(screen.getByPlaceholderText(strings.placeholder), ' there');
    claude = { ...claude, signedIn: true, on: true };
    // Signed in meanwhile: the press finds that out by itself, and the list closes again.
    await userEvent.click(screen.getByRole('button', { name: strings['plan.sign.claude'] }));
    await waitFor(() => expect(screen.queryByText(new RegExp(signedOut))).toBeNull(), { timeout: 5000 });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: 5000 });
    expect(starts).toEqual([]);
    expect(screen.getByPlaceholderText(strings.placeholder)).toHaveValue('hello there');
  });

  it('signed out, "Claude" pressed and the list closed: the chat is on no model of it, and Send starts nothing', async () => {
    claude = { ...claude, signedIn: false, on: false };
    await open();
    await openList();
    await pressClaude();
    await screen.findByRole('dialog', { name: strings['model.title'] });
    await userEvent.keyboard('{Escape}');
    await closed();
    await chipIs('Claude');
    expect(accountPref(PREF_KEY, parseRemembered).get().runsWith, 'the next chat starts as before').toBe('hoody');
    await typeAndSend('hello');
    expect(await screen.findByRole('dialog', { name: strings['model.title'] })).toBeInTheDocument();
    expect(starts).toEqual([]);
  });

  it('only "Claude" pressed and its state could not be read: its window says so and looks again, and the chat stays on the model it had', async () => {
    claude = { ...claude, unread: true };
    await open();
    // Nothing is known of it: its button says so, and the press looks.
    await openList();
    await userEvent.click(await screen.findByRole('button', { name: `Claude ${listWords['model.notKnown']}` }));
    // A window about one provider carries its name.
    const looks = await screen.findByRole('dialog', { name: fill(headStrings.title, { provider: headStrings['name.anthropic'] }) });
    expect(await within(looks).findByText(/^Couldn’t check all account sign-ins/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(within(looks).getByRole('button', { name: strings['runs.claudeRetry'] })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await closed();
    await chipIs('Hoody Free');
    expect(starts).toEqual([]);
  });

  it('a remembered Claude model that this computer does not list: none takes its place, and the list names the missing one', async () => {
    await open({ remembered: { runsWith: 'claude', model: 'claude-code/claude-fable-5-1' } });
    await chipIs('Claude');
    await typeAndSend('hello');
    const list = await theList();
    expect(await within(list).findByText(fill(pickStrings['row.gone'], { missing: 'Claude Fable 5.1', name: 'Claude' }))).toBeInTheDocument();
    for (const r of within(list).getAllByRole('option')) expect(r).toHaveAttribute('aria-selected', 'false');
    expect(starts).toEqual([]);
    await userEvent.click(within(list).getByRole('option', { name: /^Sonnet 5\.6/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: /^Send/ }));
    expect(starts).toEqual([{ text: 'hello', opts: expect.objectContaining({ claude: { model: SONNET } }) }]);
  });

  it('a state that could not be read stops nobody and changes nothing: the chat starts on Claude as chosen', async () => {
    claude = { ...claude, unread: true };
    await open({ remembered: { runsWith: 'claude', model: SONNET } });
    await chipIs('Claude Sonnet 5.6');
    await typeAndSend('hello');
    expect(starts).toEqual([{ text: 'hello', opts: expect.objectContaining({ claude: { model: SONNET } }) }]);
    expect(switches).toEqual([]);
  });

  it('a plan that names no model, pressed again: its own choice answers this chat, and the next new chat too', async () => {
    const was = { ...PLAN_NAMING };
    Object.assign(PLAN_NAMING, { everyMs: 100, forMs: 400 });
    try {
      claude = { ...claude, signedIn: false, on: false, named: false };
      await open();
      await openList();
      claude = { ...claude, signedIn: true };
      await pressClaude();
      // The wait for its models ends in the list, which says what a press on it does now.
      const list = (await screen.findByText(fill(pickStrings['row.noneNamed'], { name: 'Claude' }), undefined, { timeout: 8000 })).closest<HTMLElement>('[role="dialog"]')!;
      expect(accountPref(PREF_KEY, parseRemembered).get().runsWith).toBe('hoody');
      await userEvent.click(within(list).getByRole('option', { name: /^Claude/ }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await waitFor(() => expect(accountPref(PREF_KEY, parseRemembered).get().runsWith).toBe('claude'));
      cleanup();
      await open({ again: true });
      await chipIs('Claude');
      await typeAndSend('two');
      expect(starts).toEqual([{ text: 'two', opts: expect.objectContaining({ claude: { model: '' } }) }]);
    } finally { Object.assign(PLAN_NAMING, was); }
  });

  it('only "Claude" pressed, then the approvals changed: they are remembered, the plan nobody picked a model of is not', async () => {
    claude = { ...claude, signedIn: false, on: false };
    await open();
    await openList();
    await pressClaude();
    await screen.findByRole('dialog', { name: strings['model.title'] });
    await userEvent.keyboard('{Escape}');
    await closed();
    await userEvent.click(screen.getByRole('button', { name: /^Options/ }));
    await userEvent.click(await screen.findByRole('menuitemradio', { name: new RegExp(`^${strings['approvals.strict']}`) }));
    await waitFor(() => expect(accountPref(PREF_KEY, parseRemembered).get().approvals).toBe('strict'));
    expect(accountPref(PREF_KEY, parseRemembered).get().runsWith).toBe('hoody');
    // On this page Claude stays what was pressed.
    await chipIs('Claude');
  });

  it('a look at another page and back keeps the message', async () => {
    await open();
    await userEvent.type(screen.getByPlaceholderText(strings.placeholder), 'half a thought');
    cleanup();
    await open({ again: true });
    expect(box()).toHaveValue('half a thought');
  });

  it('a Hoody model picked before the computer has said its default (Claude) stays picked when it does', async () => {
    let says = () => {};
    byDefault = { is: 'claude', after: new Promise((r) => { says = r; }) };
    await open();
    await openList();
    await userEvent.keyboard('gpt-6 astra');
    await userEvent.click((await screen.findAllByRole('option', { name: /^GPT-6 Astra/ }))[0]!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await chipIs('GPT-6 Astra');
    await act(async () => { says(); await new Promise((r) => setTimeout(r, 1000)); });
    await chipIs('GPT-6 Astra');
  });
});

describe('the message of a chat that is being started', () => {
  const text = () => screen.getByPlaceholderText(strings.placeholder);
  const SENT = 'delete the old backups';
  const send = async () => { await open(); await typeAndSend(SENT); expect(starts).toMatchObject([{ text: SENT }]); };
  const to = (c: typeof atlas) => act(async () => { chooseComputer(c); await new Promise((r) => setTimeout(r, 300)); });
  const OPENED: StartState['phase'] = { k: 'opened', ref: { computer: 'atlas', realm: PERSONAL, sid: 's-new' } };

  it('it is no draft on another computer; on its own it stands in the box until its chat opens, then nowhere', async () => {
    await send();
    expect(text()).toHaveValue(SENT);
    await to(second);
    expect(text()).toHaveValue('');
    await to(atlas);
    expect(text()).toHaveValue(SENT);
    cleanup();
    act(() => place(atlas.id).turns(OPENED));
    await to(second);
    await open({ again: true });
    expect(text()).toHaveValue('');
  });

  it('words written since are not wiped when that chat opens', async () => {
    await send();
    await to(second);
    await userEvent.type(text(), 'a long new request');
    act(() => place(atlas.id).turns(OPENED));
    await to(atlas);
    cleanup();
    await open({ again: true });
    expect(text()).toHaveValue('a long new request');
  });

  it('it was not sent: it comes back, under what was written since', async () => {
    await send();
    await to(second);
    await userEvent.type(text(), 'a long new request');
    act(() => place(atlas.id).turns({ k: 'notSent', why: '' }));
    await to(atlas);
    await waitFor(() => expect(text()).toHaveValue(`a long new request\n\n${SENT}`));
    expect(starts).toHaveLength(1);
  });

  it('its chat opened while the person was elsewhere, and a start of another page in the same place fails: the words already sent do not come back', async () => {
    await send();
    cleanup();
    act(() => {
      place(atlas.id).turns(OPENED);
      place(atlas.id).turns({ k: 'starting' });
      place(atlas.id).turns({ k: 'notSent', why: '' });
    });
    await open({ again: true });
    expect(text()).toHaveValue('');
  });

  it('nobody knows whether it went, and the person stops tracking it: its words stay in the box', async () => {
    await send();
    act(() => place(atlas.id).turns({ k: 'unknown' }));
    expect(text()).toHaveValue(SENT);
    await userEvent.click(screen.getByRole('button', { name: strings['start.untrack'] }));
    expect(text()).toHaveValue(SENT);
    expect(starts).toHaveLength(1);
  });
});
