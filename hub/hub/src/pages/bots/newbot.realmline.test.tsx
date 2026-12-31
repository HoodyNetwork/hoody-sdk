// Vitest: the New Bot window says before the send which realm the Bot goes in: "Belongs to" under "More", with its help.
// All realms with the account: a Global Bot. One realm: that realm. A token session pinned to All realms (an all-realms key, no realm menu) makes a Global Bot
// too, said in the key's words; a Global Bot's link is account-only (core refuses it unsent in a token session), so the
// link switch is off there and says why.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
const cleanupNow = cleanup;
import { answers, bootFixtureCore, CoreQueryProvider, fixtureSession, reply, suggestBotName } from '@core';
import { BOT_NAMES } from '@core/botNames';
import { describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { createBotFlow, registerTargets, ROUTES, type BotRow, type Change, type Computer, type NewBotResult, type NewBotVars } from './data';
import { openMore } from './newbot.testkit';
import { NewBotWindow } from './parts/newbot2/NewBotWindow';
import words from './parts/newbot2/strings.en.json';
import strings from './strings.en.json';

// The drawer takes its computer's create from data.ts (useCreateBot): these cases hand it the stub instead.
const h = vi.hoisted(() => ({ create: undefined as unknown }));
vi.mock('./data', async (real) => ({ ...(await real<typeof Data>()), useCreateBot: () => h.create }));

const atlas: Computer = { id: 'c1', name: 'Atlas', server: 'srv-c1', flag: '🇸🇬', state: 'running', listState: 'ok', suspended: 0, hasMore: false };
const create = {
  run: async () => ({ outcome: 'done' as const }), outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false,
  readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
} as unknown as Change<NewBotResult, NewBotVars>;
const TOKEN_ALL = fixtureSession({ kind: 'token', caps: ['computers.read', 'projects.read'], realm: 'all' });

async function mount(bots: BotRow[] = []) {
  h.create = create;
  registerTargets([{ id: atlas.id, project_id: 'p-1', server_name: atlas.server }]);
  const ui = <NewBotWindow open onClose={() => undefined} computers={[atlas]} realms={[]} bots={bots} models={[]} offer={undefined} initialComputer="c1" onOpenBot={() => undefined} />;
  const router = createRouter({ routeTree: createRootRoute({ component: () => ui }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  const d = await screen.findByRole('dialog', { name: strings['newBot.title'] });
  await openMore(d);
  return { d, createButton: within(d).getByRole('button', { name: strings['newBot.create'] }) };
}

/** "Belongs to" under "More": what stands beside it, and its help, opened by a press. */
const belongs = (d: HTMLElement) => within(d).getByText(words['sum.realm']);
const belongsTo = (d: HTMLElement) => belongs(d).closest('div')?.querySelector('dd');

describe('New Bot: the realm it belongs to', () => {
  it('All realms, signed in with the account: it says that it will be a Global Bot', async () => {
    bootFixtureCore({ realm: 'all' });
    const { d, createButton } = await mount();
    expect(belongsTo(d)).toHaveTextContent(words['sum.realm.all']);
    await userEvent.click(belongs(d));
    expect(await screen.findByText(strings['newbot.global'])).toBeInTheDocument();
    expect(createButton).not.toBeDisabled();
  });

  it('one realm selected: the realm stands there, and nothing about a Global Bot', async () => {
    bootFixtureCore({ realm: 'aaaaaaaaaaaaaaaaaaaaaaa1' });
    const { d } = await mount();
    expect(belongsTo(d)).not.toHaveTextContent(words['sum.realm.all']);
    await userEvent.click(belongs(d));
    await screen.findByText(strings['newbot.selectedRealm']);
    expect(screen.queryByText(strings['newbot.global'])).toBeNull();
  });

  it('a token session pinned to All realms: it says that it will be a Global Bot, Create is on, the link switch is off and says why', async () => {
    bootFixtureCore({ realm: 'all', rules: [TOKEN_ALL] });
    const { d, createButton } = await mount();
    await userEvent.click(belongs(d));
    expect(await screen.findByText(strings['newBot.realmTokenAll'])).toBeInTheDocument();
    expect(screen.queryByText(strings['newbot.global'])).toBeNull();
    await userEvent.keyboard('{Escape}');
    expect(createButton).not.toBeDisabled();
    const link = within(d).getByRole('switch', { name: strings['newBot.link'] });
    expect(link).toBeDisabled();
    expect(link).not.toBeChecked();
    expect(within(d).getByText(strings['newBot.linkTokenAll'])).toBeVisible();
  });

  it('signed in with the account in All realms, the link switch stays on offer', async () => {
    bootFixtureCore({ realm: 'all' });
    const { d } = await mount();
    expect(within(d).getByRole('switch', { name: strings['newBot.link'] })).not.toBeDisabled();
    expect(within(d).queryByText(strings['newBot.linkTokenAll'])).toBeNull();
  });
});

describe('New Bot: a token session pinned to All realms', () => {
  it('the create is sent once and makes a Global Bot', async () => {
    const sent: string[] = [];
    bootFixtureCore({ realm: 'all', rules: [TOKEN_ALL, reply(ROUTES.create, () => {
      sent.push('create');
      return answers.ok({ id: 'support', realm: 'global', uid: 'u-1' });
    })] });
    registerTargets([{ id: atlas.id, project_id: 'p-1', server_name: atlas.server }]);
    const r = await createBotFlow({ name: 'Support', computerId: 'c1', model: '', instructions: '', withLink: false, label: '', yolo: true });
    expect(sent).toEqual(['create']);
    expect(r).toMatchObject({ state: 'done', botKey: 'c1~global~support' });
  });
});

describe('New Bot: a taken name is one of the same realm', () => {
  const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
  const R2 = 'bbbbbbbbbbbbbbbbbbbbbbb2';
  const row = (realm: string): BotRow => ({ key: `c1~${realm}~ops`, id: 'ops', computerId: 'c1', realm }) as unknown as BotRow;
  const typeName = async (d: HTMLElement) => {
    const { userEvent } = await import('@app/testing');
    const field = within(d).getByRole('textbox', { name: strings['newBot.name'] });
    await userEvent.clear(field);
    await userEvent.type(field, 'ops');
  };
  it('a Bot of that name in another realm of the computer does not take it', async () => {
    bootFixtureCore({ realm: R1 });
    const { d } = await mount([row(R2), row('global')]);
    await typeName(d);
    expect(within(d).queryByText(strings['newBot.name.taken'])).toBeNull();
  });
  it('one in the same realm does', async () => {
    bootFixtureCore({ realm: R1 });
    const { d } = await mount([row(R1)]);
    await typeName(d);
    expect(within(d).getByText(strings['newBot.name.taken'])).toBeInTheDocument();
  });
  it('All realms makes a Global Bot: a Global one of that name takes it, a realm one does not', async () => {
    bootFixtureCore({ realm: 'all' });
    const { d } = await mount([row(R1)]);
    await typeName(d);
    expect(within(d).queryByText(strings['newBot.name.taken'])).toBeNull();
    cleanupNow();
    const again = await mount([row('global')]);
    await typeName(again.d);
    expect(within(again.d).getByText(strings['newBot.name.taken'])).toBeInTheDocument();
  });
});

// The name the form suggests (on opening, and Suggest another) is never one the computer and realm
// the Bot goes in already hold; one taken only in another realm is still offered.
// It comes from core's suggestBotName (crypto.getRandomValues), never from Math.random: a page part
// that draws Math.random first (Board's count reader) cannot move it in the terminal goldens (scripts/term/clock.ts).
describe('New Bot: the suggested name avoids the names taken where the Bot goes', () => {
  const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
  const R2 = 'bbbbbbbbbbbbbbbbbbbbbbb2';
  const ONE_WORD = /^[A-Z][a-z]{2,8}$/;
  const FIRST = suggestBotName([], '', () => 0); // core's first name: every pick 0
  const row = (realm: string, id = FIRST.toLowerCase()): BotRow => ({ key: `c1~${realm}~${id}`, id, computerId: 'c1', realm }) as unknown as BotRow;
  const nameOf = (d: HTMLElement) => (within(d).getByRole('textbox', { name: strings['newBot.name'] }) as HTMLInputElement).value;
  /** core's secure draws (one Uint32 per pick) answer 0: the first free name; other draws stay real. */
  const pinPicks = () => {
    const real = crypto.getRandomValues.bind(crypto);
    return vi.spyOn(crypto, 'getRandomValues').mockImplementation(<T extends ArrayBufferView | null>(a: T): T => {
      if (a instanceof Uint32Array && a.length === 1) { a[0] = 0; return a; }
      return real(a as never) as T;
    });
  };
  it('one word, from core suggestBotName (crypto), not Math.random', async () => {
    const picks = pinPicks();
    const rnd = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    try {
      const { d } = await mount();
      expect(FIRST).toMatch(ONE_WORD);
      expect(nameOf(d)).toBe(FIRST);
      expect(picks).toHaveBeenCalled();
    } finally {
      rnd.mockRestore();
      picks.mockRestore();
    }
  });
  it('taken in the same realm: another name is offered, and the form does not refuse it', async () => {
    const picks = pinPicks();
    try {
      bootFixtureCore({ realm: R1 });
      const { d } = await mount([row(R1)]);
      expect(nameOf(d)).not.toBe(FIRST);
      expect(nameOf(d)).toMatch(ONE_WORD);
      expect(within(d).queryByText(strings['newBot.name.taken'])).toBeNull();
    } finally {
      picks.mockRestore();
    }
  });
  it('"Suggest another name" gives another one at each press, never the same twice in a row', async () => {
    const picks = pinPicks();
    try {
      const { d } = await mount();
      for (let i = 0; i < 3; i++) {
        const before = nameOf(d);
        await userEvent.click(within(d).getByRole('button', { name: strings['newBot.reroll'] }));
        expect(nameOf(d)).toMatch(ONE_WORD);
        expect(nameOf(d)).not.toBe(before);
      }
    } finally {
      picks.mockRestore();
    }
  });
  it('taken only in another realm: the name is free here and is offered', async () => {
    const picks = pinPicks();
    try {
      bootFixtureCore({ realm: R1 });
      const { d } = await mount([row(R2), row('global')]);
      expect(nameOf(d)).toBe(FIRST);
    } finally {
      picks.mockRestore();
    }
  });
  it('every single name taken: a second word, never a name the form would refuse', async () => {
    const picks = pinPicks();
    try {
      bootFixtureCore({ realm: R1 });
      const { d } = await mount(BOT_NAMES.map((n) => row(R1, n.toLowerCase())));
      expect(nameOf(d)).toBe(`${FIRST} Two`);
      expect(within(d).queryByText(strings['newBot.name.taken'])).toBeNull();
    } finally {
      picks.mockRestore();
    }
  });
});
