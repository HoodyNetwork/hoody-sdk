// Vitest: the New Bot drawer says before the send which realm the Bot goes in, as the
// computer field's own description (beside the picker, not the row's help). All realms with the account: a Global Bot.
// One realm: nothing to say. A token session pinned to All realms (an all-realms key, no realm menu) makes a Global Bot
// too, said in the key's words; a Global Bot's link is account-only (core refuses it unsent in a token session), so the
// link switch is off there and says why.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, within } from '@app/testing';
const cleanupNow = cleanup;
import { answers, bootFixtureCore, CoreQueryProvider, fixtureSession, reply, suggestName } from '@core';
import { describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { createBotFlow, registerTargets, ROUTES, type BotRow, type Change, type Computer, type NewBotResult, type NewBotVars } from './data';
import { NewBotDrawer } from './parts/NewBotDrawer';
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
  const ui = <NewBotDrawer open onClose={() => undefined} computers={[atlas]} realms={[]} bots={bots} models={[]} offer={undefined} initialComputer="c1" onOpenBot={() => undefined} />;
  const router = createRouter({ routeTree: createRootRoute({ component: () => ui }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  const d = await screen.findByRole('dialog', { name: strings['newBot.title'] });
  return { d, picker: within(d).getByRole('button', { name: new RegExp(strings['picker.computer.label']) }), createButton: within(d).getByRole('button', { name: strings['newBot.create'] }) };
}

describe('New Bot: the realm line beside the computer', () => {
  it('All realms, signed in with the account: the computer field says it will be a Global Bot', async () => {
    bootFixtureCore({ realm: 'all' });
    const { d, picker, createButton } = await mount();
    expect(picker).toHaveAccessibleDescription(expect.stringContaining(strings['newbot.global']));
    expect(within(d).getByText(strings['newbot.global'])).toBeVisible();
    expect(createButton).not.toBeDisabled();
  });

  it('one realm selected: no All-realms Global Bot warning', async () => {
    const { d, picker } = await mount();
    expect(within(d).queryByText(strings['newbot.global'])).toBeNull();
    expect(picker).not.toHaveAccessibleDescription(expect.stringContaining(strings['newbot.global']));
  });

  it('a token session pinned to All realms: the field says it will be a Global Bot, Create is on, the link switch is off and says why', async () => {
    bootFixtureCore({ realm: 'all', rules: [TOKEN_ALL] });
    const { d, picker, createButton } = await mount();
    expect(picker).toHaveAccessibleDescription(expect.stringContaining(strings['newBot.realmTokenAll']));
    expect(within(d).queryByText(strings['newbot.global'])).toBeNull();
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
// It comes from core's suggestName (crypto.getRandomValues, as the Computers drawer), never from Math.random: a page part
// that draws Math.random first (Board's count reader) cannot move it in the terminal goldens (scripts/term/clock.ts).
describe('New Bot: the suggested name avoids the names taken where the Bot goes', () => {
  const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
  const R2 = 'bbbbbbbbbbbbbbbbbbbbbbb2';
  const FIRST = suggestName(() => 0); // core's first name: every pick 0
  const row = (realm: string): BotRow => ({ key: `c1~${realm}~${FIRST}`, id: FIRST, computerId: 'c1', realm }) as unknown as BotRow;
  const nameOf = (d: HTMLElement) => (within(d).getByRole('textbox', { name: strings['newBot.name'] }) as HTMLInputElement).value;
  /** core suggestName's secure draws (one Uint32 per pick) answer `first` zeros, then 1s; other draws stay real. */
  const pinPicks = (first = Infinity) => {
    const real = crypto.getRandomValues.bind(crypto);
    let n = 0;
    return vi.spyOn(crypto, 'getRandomValues').mockImplementation(<T extends ArrayBufferView | null>(a: T): T => {
      if (a instanceof Uint32Array && a.length === 1) { a[0] = n++ < first ? 0 : 1; return a; }
      return real(a as never) as T;
    });
  };
  it('the name comes from core suggestName (crypto), not Math.random', async () => {
    const picks = pinPicks();
    const rnd = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    try {
      const { d } = await mount();
      expect(FIRST).toMatch(/^[a-z]+-[a-z]+-[a-z]+$/);
      expect(nameOf(d)).toBe(FIRST);
      expect(picks).toHaveBeenCalled();
    } finally {
      rnd.mockRestore();
      picks.mockRestore();
    }
  });
  it('taken in the same realm: another name is offered, and the form does not refuse it', async () => {
    const picks = pinPicks(3); // the first name is FIRST, the next one another
    try {
      bootFixtureCore({ realm: R1 });
      const { d } = await mount([row(R1)]);
      expect(nameOf(d)).not.toBe(FIRST);
      expect(nameOf(d)).toMatch(/^[a-z]+-[a-z]+-[a-z]+$/);
      expect(within(d).queryByText(strings['newBot.name.taken'])).toBeNull();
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
  it('every draw taken: the field is left empty for a typed name, never a name the form would refuse', async () => {
    const picks = pinPicks();
    try {
      bootFixtureCore({ realm: R1 });
      const { d } = await mount([row(R1)]);
      expect(nameOf(d)).toBe('');
      expect(within(d).queryByText(strings['newBot.name.taken'])).toBeNull();
    } finally {
      picks.mockRestore();
    }
  });
});
