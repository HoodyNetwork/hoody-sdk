// Vitest: the New Bot drawer's "may have gone through" warning is its computer's own. Each computer's create is its own
// change (useCreateBot: the id carries the computer), so a create held for another computer shows no warning here, does not
// hold this computer's Create and is never freed from here; the drawer's Stop tracking frees its own computer's held create
// and nothing else; picking the other computer shows that computer's warning. The real core and the page's own change hook
// over a fake fetch: every create's answer is lost (502).
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { CoreQueryProvider, queryClient, useComputerBots } from '@core';
import { boot, calls, onFetch, settle } from '@core/test/env';
import kitStates from '@kit/states/strings.en.json';
import lost$ from '@kit/states/lostAnswer.strings.en.json';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { registerTargets, useCreateBot, type Change, type Computer, type NewBotResult, type NewBotVars } from './data';
import { NewBotWindow } from './parts/newbot2/NewBotWindow';
import words from './parts/newbot2/strings.en.json';
import strings from './strings.en.json';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const comp = (id: string, name: string): Computer => ({ id, name, server: `srv-${id}`, flag: '🇸🇬', state: 'running', listState: 'ok', suspended: 0, hasMore: false });
const computers: Computer[] = [comp('c1', 'Atlas'), comp('c2', 'Borealis')];
const vars = (computerId: string): NewBotVars => ({ name: 'Support', computerId, model: '', instructions: '', withLink: false, label: '', yolo: true });

// The page's hook once more for each computer: the same changes as the drawer's own (core keeps a change's holds by its id,
// for every mount), as an earlier opening of the drawer on that computer would have left them. The drawer opens on Atlas.
let atlas!: Change<NewBotResult, NewBotVars>;
let borealis!: Change<NewBotResult, NewBotVars>;
function Page() {
  atlas = useCreateBot('c1');
  borealis = useCreateBot('c2');
  return <NewBotWindow open onClose={() => undefined} computers={computers} realms={[]} bots={[]} models={[]} offer={undefined} initialComputer="c1" onOpenBot={() => undefined} />;
}
async function show(page = <Page />): Promise<void> {
  const router = createRouter({ routeTree: createRootRoute({ component: () => page }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(
      <CoreQueryProvider>
        <RouterProvider router={router} />
      </CoreQueryProvider>,
    );
    await router.load();
  });
}
/** The creates that went out (POST /bots on a computer's agent). */
const creates = () => calls.filter((c) => c.method === 'POST' && new URL(c.url).pathname.endsWith('/bots')).length;
/** A create for one computer through that computer's hook, as a press there sends it. */
async function press(computerId: 'c1' | 'c2') {
  let r: Awaited<ReturnType<Change<NewBotResult, NewBotVars>['run']>> | undefined;
  await act(async () => {
    r = await (computerId === 'c1' ? atlas : borealis).run(vars(computerId));
    await settle();
  });
  return r!;
}
/** The window's warning (kit LostAnswer): its title, and the menu that holds Stop tracking. */
const warned = () => screen.queryAllByText(lost$.title).length > 0;
const stopButton = () => screen.queryByRole('button', { name: lost$.more });
const createButton = () => screen.getByRole('button', { name: strings['newBot.create'] });
/** While the answer is unknown there is no Create at all, only Close and Check again. */
const noCreate = () => {
  expect(screen.queryByRole('button', { name: strings['newBot.create'] })).toBeNull();
  expect(screen.getByRole('button', { name: lost$.check })).toBeInTheDocument();
};
const picker = () => screen.getByRole('button', { name: new RegExp(strings['picker.computer.label']) });
/** The bar's menu, its Stop tracking, then the kit's warning confirmed. */
async function stopTracking() {
  await userEvent.click(await screen.findByRole('button', { name: lost$.more }));
  await userEvent.click(await screen.findByRole('menuitem', { name: kitStates['err.stopTracking'] }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
  await act(async () => {
    await settle();
  });
}

beforeEach(() => {
  boot({ realm: R1 });
  queryClient.clear();
  registerTargets(computers.map((c) => ({ id: c.id, project_id: 'p1', server_name: c.server })));
  onFetch((c) => (c.method === 'POST' ? { status: 502, body: {} } : { status: 200, body: { data: {} } }));
});
afterEach(() => cleanup());

describe("New Bot: the warning is the drawer's computer's own", () => {
  it('a create held for another computer shows nothing here and does not hold this Create', async () => {
    await show();
    expect((await press('c2')).outcome).toBe('pending');
    expect(borealis.outcome).toBe('pending');
    // On Atlas: no warning, no Stop tracking, Create offered: Borealis's create is its own change,
    // so it does not show here, hold Create, or answer to this Stop tracking.
    expect(warned()).toBe(false);
    expect(stopButton()).toBeNull();
    expect(createButton()).not.toBeDisabled();
    expect(atlas.outcome).toBe('idle');
    // Atlas's own create goes out.
    expect((await press('c1')).outcome).toBe('pending');
    expect(creates()).toBe(2);
  });

  it("Stop tracking frees Atlas's held create only: Borealis's stays held, and pressed again is read back first", async () => {
    await show();
    expect((await press('c1')).outcome).toBe('pending');
    expect((await press('c2')).outcome).toBe('pending');
    expect(creates()).toBe(2);
    expect(await screen.findByRole('button', { name: lost$.more })).toBeInTheDocument();
    await stopTracking();
    expect(stopButton()).toBeNull();
    expect(warned()).toBe(false);
    // Borealis is still held: nothing is sent.
    expect(await press('c2')).toMatchObject({ outcome: 'not_sent', code: 'READ_BACK_FIRST' });
    expect(creates()).toBe(2);
    // Atlas was freed: its create goes out again.
    expect((await press('c1')).outcome).toBe('pending');
    expect(creates()).toBe(3);
  });

  it("picking Borealis shows Borealis's own warning, and its Stop tracking frees Borealis's create", async () => {
    await show();
    expect((await press('c2')).outcome).toBe('pending');
    expect(stopButton()).toBeNull();
    await userEvent.click(picker());
    await userEvent.click(within(await screen.findByRole('dialog', { name: strings['picker.computer.label'] })).getByText('Borealis'));
    expect(await screen.findByRole('button', { name: lost$.more })).toBeInTheDocument();
    expect(warned()).toBe(true);
    noCreate();
    await stopTracking();
    expect(stopButton()).toBeNull();
    expect((await press('c2')).outcome).toBe('pending');
    expect(creates()).toBe(2);
  });
});

// Check again reads the computer's own list. A Bot of the sent name that was not there at the press proves the create: the
// drawer ends as after a Create that answered. It never goes back to the form, where a second press would make a second Bot.
describe('New Bot: Check again after a lost answer', () => {
  /** What Atlas's GET /bots lists. */
  let listed: Array<Record<string, unknown>>;
  let opened: string[];
  let closed: number;
  beforeEach(() => {
    listed = [];
    opened = [];
    closed = 0;
    onFetch((c) => {
      if (c.method === 'POST') return { status: 502, body: {} };
      return new URL(c.url).pathname.endsWith('/bots') ? { status: 200, body: { items: listed, meta: { total: listed.length }, suspended_count: 0 } } : { status: 200, body: { data: {} } };
    });
  });
  function Live({ on }: { on: Computer }) {
    const [open, setOpen] = useState(true);
    atlas = useCreateBot('c1');
    useComputerBots({ project: { id: 'p1' }, container: { id: 'c1', server_name: 'srv-c1' } });
    return <NewBotWindow open={open} onClose={() => { closed += 1; setOpen(false); }} computers={[on]} realms={[]} bots={[]} models={[]} offer={undefined} initialComputer="c1" onOpenBot={(key) => opened.push(key)} />;
  }
  /** The drawer on Atlas with a create whose answer was lost, sent as the form sends it. */
  async function lost(o: Partial<NewBotVars> = {}, on: Computer = computers[0]!) {
    await show(<Live on={on} />);
    await act(async () => {
      await atlas.run({ ...vars('c1'), realm: R1, unlisted: true, ...o });
      await settle();
    });
    expect(warned()).toBe(true);
    noCreate();
  }
  async function checkAgain() {
    await userEvent.click(screen.getByRole('button', { name: lost$.check }));
    await act(async () => {
      for (let i = 0; i < 20; i++) await settle();
    });
  }
  const support = { id: 'support', realm: R1, uid: 'u1', name: 'Support' };

  it('while the list does not show the Bot the warning stays; once it does, the drawer closes and the Bot opens', async () => {
    await lost();
    await checkAgain();
    expect(warned()).toBe(true);
    expect(screen.getByText(words['lost.notYet'])).toBeInTheDocument();
    noCreate();
    expect(opened).toEqual([]);
    listed = [support];
    await checkAgain();
    expect(opened).toEqual([`c1~${R1}~support`]);
    expect(closed).toBe(1);
    expect(creates()).toBe(1);
  });

  it('with a public link asked for, it says the Bot is made and the link may not be, with no Create left', async () => {
    await lost({ withLink: true });
    listed = [support];
    await checkAgain();
    expect(screen.getByText(strings['newBot.stop.linkmaybe.title'])).toBeInTheDocument();
    expect(warned()).toBe(false);
    expect(screen.queryByRole('button', { name: strings['newBot.create'] })).toBeNull();
    expect(opened).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: strings['newBot.open'] }));
    expect(opened).toEqual([`c1~${R1}~support`]);
  });

  it.each([
    ['the press did not know what the computer listed', { unlisted: undefined }, support],
    ['the Bot listed is of another realm', {}, { ...support, realm: 'bbbbbbbbbbbbbbbbbbbbbbb2' }],
  ])('proves nothing when %s', async (_why, sent, row) => {
    await lost(sent);
    listed = [row];
    await checkAgain();
    expect(warned()).toBe(true);
    expect(opened).toEqual([]);
  });
});
