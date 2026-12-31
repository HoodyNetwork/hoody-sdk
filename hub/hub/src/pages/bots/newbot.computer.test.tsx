// Vitest: the New Bot drawer picks its computer with the kit ComputerPicker: each running computer
// shows its name, its place (city · server: server names are public) and its realm, and the list can be
// searched. A stopped computer, or one of another realm, is not offered.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, bootFixtureCore, containersRoute, CoreQueryProvider, reply } from '@core';
import { said } from '@kit/layouts/faq.testing';
import pickWords from '@kit/pick/strings.en.json';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { registerTargets, type Change, type Computer, type LinkOffer, type NewBotResult, type NewBotVars, type RealmInfo } from './data';
import lost$ from '@kit/states/lostAnswer.strings.en.json';
import { createAnyway, jobField, openMore } from './newbot.testkit';
import openWords from './parts/ChatOpen.strings.en.json';
import { NewBotWindow } from './parts/newbot2/NewBotWindow';
import words from './parts/newbot2/strings.en.json';
import strings from './strings.en.json';

// The drawer takes its computer's create from data.ts (useCreateBot): these cases hand it the stub instead.
const h = vi.hoisted(() => ({ create: undefined as unknown }));
vi.mock('./data', async (real) => ({ ...(await real<typeof Data>()), useCreateBot: () => h.create }));

const comp = (id: string, name: string, more: Partial<Computer> = {}): Computer => ({ id, name, server: `srv-${id}`, flag: '🇸🇬', state: 'running', listState: 'ok', suspended: 0, hasMore: false, ...more });
const REALMS: RealmInfo[] = [{ id: 'r1', name: 'Acme client', isGlobal: false }];
const runs: NewBotVars[] = [];
const create = {
  run: async (v: NewBotVars) => { runs.push(v); return { outcome: 'done' as const }; }, outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false,
  readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
} as unknown as Change<NewBotResult, NewBotVars>;

async function mount(computers: Computer[], initialComputer?: string, currentComputer?: string, offer?: LinkOffer) {
  h.create = create;
  runs.length = 0;
  registerTargets(computers.map((c) => ({ id: c.id, project_id: 'p-1', server_name: c.server })));
  const ui = <NewBotWindow open onClose={() => undefined} computers={computers} realms={REALMS} bots={[]} models={[]} offer={offer} initialComputer={initialComputer} currentComputer={currentComputer} onOpenBot={() => undefined} />;
  const router = createRouter({ routeTree: createRootRoute({ component: () => ui }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  await openMore();
}
async function createBot() {
  await userEvent.type(jobField(), 'Read the build log');
  await createAnyway();
  await waitFor(() => expect(runs).toHaveLength(1));
}
const trigger = () => screen.getByRole('button', { name: new RegExp(strings['picker.computer.label']) });

describe('New Bot: Auto-approve', () => {
  it('starts On with its effect in words, is created On, and Off when the person turned it off first', async () => {
    await mount([comp('c1', 'Atlas')], 'c1');
    const sw = () => screen.getByRole('switch', { name: strings['newBot.auto'] });
    expect(sw()).toBeChecked();
    // The switch's help: what On does, then how to turn it off later (one help line).
    expect(screen.getByText(`${strings['allow.newOn']} ${strings['allow.laterOn']}`)).toBeInTheDocument();
    await createBot();
    expect(runs.map((v) => v.yolo)).toEqual([true]);
    await userEvent.click(sw());
    expect(sw()).not.toBeChecked();
    expect(screen.getByText(`${strings['allow.newOff']} ${strings['allow.laterOff']}`)).toBeInTheDocument();
    await createAnyway();
    await waitFor(() => expect(runs.map((v) => v.yolo)).toEqual([true, false]));
  });

  it('says before Create Bot what the Bot may do, on or off, and the line leads to the switch', async () => {
    await mount([comp('c1', 'Atlas')], 'c1');
    const sw = screen.getByRole('switch', { name: strings['newBot.auto'] });
    const line = (rights = words['rights.all']) => screen.queryByRole('button', { name: words['rights.go'].replace('{{rights}}', rights) });
    expect(line()).toHaveTextContent(words['rights.all']);
    // In the footer that always shows, before its button.
    const create = screen.getByRole('button', { name: strings['newBot.create'] });
    expect(line()!.compareDocumentPosition(create) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(line()!);
    await waitFor(() => expect(sw).toHaveFocus());
    // It only leads there: the switch stays as it was.
    expect(sw).toBeChecked();
    await userEvent.click(sw);
    expect(sw).not.toBeChecked();
    expect(line()).toBeNull();
    expect(line(words['rights.asks'])).toHaveTextContent(words['rights.asks']);
  });

  it('turning it back On after Off names the effect first; Cancel leaves it Off', async () => {
    await mount([comp('c1', 'Atlas')], 'c1');
    const sw = () => screen.getByRole('switch', { name: strings['newBot.auto'] });
    await userEvent.click(sw());
    expect(sw()).not.toBeChecked();
    await userEvent.click(sw());
    const d = await screen.findByRole('alertdialog');
    expect(within(d).getByText(strings['allow.confirmTitle'])).toBeInTheDocument();
    // Nothing exists yet: the dialog says the setting takes effect when the Bot is created, and its button only sets the draft.
    expect(within(d).getByText(strings['allow.confirmNew'])).toBeInTheDocument();
    expect(sw()).not.toBeChecked();
    await userEvent.click(within(d).getByRole('button', { name: 'Cancel' }));
    expect(sw()).not.toBeChecked();
    await userEvent.click(sw());
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['allow.confirmDraft'] }));
    expect(sw()).toBeChecked();
    expect(runs).toHaveLength(0);
  });
});

describe('New Bot: the computer picker', () => {
  it('lists running computers with their place and realm, finds one by typing, and picks it', async () => {
    bootFixtureCore({ realm: 'all' });
    try {
      await mount([
        comp('c1', 'Atlas', { city: 'Singapore', placement: { city: 'Singapore', display: 'Swift Otter' }, realmIds: ['r1'] }),
        comp('c2', 'Borealis'),
        comp('c3', 'Cinder', { state: 'stopped' }),
        comp('c4', 'Dune', { listState: 'other_realm' }),
      ]);
      await userEvent.click(trigger());
      const list = await screen.findByRole('dialog', { name: strings['picker.computer.label'] });
      // The place stands in the row; an internal server name never does.
      const atlas = within(list).getByRole('option', { name: /^Atlas/ });
      expect(atlas).toHaveTextContent('Singapore');
      expect(list).not.toHaveTextContent(/srv-c[12]/);
      expect(list).toHaveTextContent('Acme client');
      expect(within(list).queryByRole('option', { name: /Cinder|Dune/ })).toBeNull();
      // Typing in the open list searches, also where the list is too short for a search box of its own.
      await userEvent.keyboard('bor');
      await waitFor(() => expect(within(list).queryByRole('option', { name: /^Atlas/ })).toBeNull());
      await userEvent.click(within(list).getByRole('option', { name: /^Borealis/ }));
      expect(screen.queryByRole('dialog', { name: strings['picker.computer.label'] })).toBeNull();
      expect(trigger()).toHaveTextContent('Borealis');
      // The computer picked is the one the Bot is created on.
      await createBot();
      expect(runs.map((v) => v.computerId)).toEqual(['c2']);
    } finally {
      bootFixtureCore({});
    }
  });

  it('a realm with more computers than the page lists: the picker says that the rest is missing', async () => {
    const rows = [{ id: 'c1' }, { id: 'c2' }];
    bootFixtureCore({ realm: 'all', rules: [reply(containersRoute, () => answers.ok({ data: { computers: rows, pagination: { total: 150, page: 1, limit: 100, totalPages: 2 } } }))] });
    try {
      await mount([comp('c1', 'Atlas'), comp('c2', 'Borealis')]);
      await userEvent.click(trigger());
      const list = await screen.findByRole('dialog', { name: strings['picker.computer.label'] });
      expect(await within(list).findByText(pickWords.moreMissing)).toBeInTheDocument();
    } finally {
      bootFixtureCore({});
    }
  });

  it('starts on the computer the page opened it for, and creates the Bot there', async () => {
    await mount([comp('c1', 'Atlas'), comp('c2', 'Borealis')], 'c2');
    expect(trigger()).toHaveTextContent('Borealis');
    await createBot();
    expect(runs.map((v) => v.computerId)).toEqual(['c2']);
  });

  it('with no running computer says so, and no model is offered yet', async () => {
    await mount([comp('c3', 'Cinder', { state: 'stopped' })]);
    expect(screen.getByText(strings['newBot.host.none'])).toBeInTheDocument();
    expect(trigger()).toHaveTextContent(strings['picker.computer.placeholder']);
    expect(screen.queryByRole('button', { name: new RegExp(words.model) })).toBeNull();
    expect(screen.getByRole('button', { name: strings['newBot.create'] })).toBeDisabled();
  });
});

describe('New Bot: starts on the computer the top bar shows', () => {
  it('preselects the shown computer when it runs in this realm, and creates the Bot there', async () => {
    await mount([comp('c1', 'Atlas'), comp('c2', 'Borealis'), comp('c5', 'Ember')], undefined, 'c2');
    expect(trigger()).toHaveTextContent('Borealis');
    expect(screen.queryByText(/Choose another computer/)).toBeNull();
    await createBot();
    expect(runs.map((v) => v.computerId)).toEqual(['c2']);
  });

  it('the computer the page opened it for wins over the shown one', async () => {
    await mount([comp('c1', 'Atlas'), comp('c2', 'Borealis')], 'c1', 'c2');
    expect(trigger()).toHaveTextContent('Atlas');
  });

  it('a shown computer that is not running is not picked: one line says why and the choice stays open', async () => {
    await mount([comp('c1', 'Atlas'), comp('c3', 'Cinder', { state: 'stopped' })], undefined, 'c3');
    expect(trigger()).toHaveTextContent(strings['picker.computer.placeholder']);
    expect(screen.getByText(strings['newBot.host.notRunning'].replace('{{name}}', 'Cinder'))).toBeInTheDocument();
    // The line leaves once the person chooses.
    await userEvent.click(trigger());
    await userEvent.click(within(await screen.findByRole('dialog', { name: strings['picker.computer.label'] })).getAllByText('Atlas')[0]!);
    expect(trigger()).toHaveTextContent('Atlas');
    expect(screen.queryByText(/Choose another computer/)).toBeNull();
  });

  it('a shown computer that serves another realm is not picked, and the line says so', async () => {
    await mount([comp('c1', 'Atlas'), comp('c2', 'Borealis'), comp('c4', 'Dune', { listState: 'other_realm' })], undefined, 'c4');
    expect(trigger()).toHaveTextContent(strings['picker.computer.placeholder']);
    expect(screen.getByText(strings['newBot.host.otherRealm'].replace('{{name}}', 'Dune'))).toBeInTheDocument();
  });

  it('a shown computer the list does not hold says nothing; the only running computer is picked as before', async () => {
    await mount([comp('c1', 'Atlas'), comp('c3', 'Cinder', { state: 'stopped' })], undefined, 'c-gone');
    expect(trigger()).toHaveTextContent('Atlas');
    expect(screen.queryByText(/Choose another computer/)).toBeNull();
  });

  it('computers that arrive after the drawer opened still start it on the shown one, never over the person\'s own pick', async () => {
    runs.length = 0;
    h.create = create;
    const list = [comp('c1', 'Atlas'), comp('c2', 'Borealis')];
    registerTargets(list.map((c) => ({ id: c.id, project_id: 'p-1', server_name: c.server })));
    // The page's reads as they change over time: the computers list arrives, then the top bar moves.
    let set: (v: { computers: Computer[]; current: string }) => void = () => undefined;
    function Host() {
      const [v, setV] = useState<{ computers: Computer[]; current: string }>({ computers: [], current: 'c2' });
      set = setV;
      return <NewBotWindow open onClose={() => undefined} computers={v.computers} realms={REALMS} bots={[]} models={[]} offer={undefined} currentComputer={v.current} onOpenBot={() => undefined} />;
    }
    const router = createRouter({ routeTree: createRootRoute({ component: Host }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
    await act(async () => {
      render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
      await router.load();
    });
    expect(trigger()).toHaveTextContent(strings['picker.computer.placeholder']);
    act(() => set({ computers: list, current: 'c2' }));
    await waitFor(() => expect(trigger()).toHaveTextContent('Borealis'));
    // The person picks Atlas; the top bar moving afterwards changes nothing here.
    await userEvent.click(trigger());
    await userEvent.click(within(await screen.findByRole('dialog', { name: strings['picker.computer.label'] })).getAllByText('Atlas')[0]!);
    act(() => set({ computers: list, current: 'c5' }));
    act(() => set({ computers: [...list, comp('c5', 'Ember')], current: 'c5' }));
    expect(trigger()).toHaveTextContent('Atlas');
  });
});

describe('New Bot: Public link', () => {
  const said = () => screen.getByRole('switch', { name: strings['newBot.link'] });
  const will = (address: string) => strings['newbot.linkWill'].replace('{{address}}', address);

  it('off, it names the Bot domain of this platform, read from the offer, and no address yet', async () => {
    await mount([comp('c1', 'Atlas')], 'c1', undefined, { door: 'ready', suggestedLabel: 'quiet-heron', zone: 'bot.example.test' });
    expect(said()).toHaveAccessibleDescription(strings['newbot.linkOff'].replace('{{zone}}', '.bot.example.test'));
    expect(screen.queryByText(/quiet-heron/)).toBeNull();
  });

  it('off, with the domain not known it promises none', async () => {
    await mount([comp('c1', 'Atlas')], 'c1');
    expect(said()).toHaveAccessibleDescription(strings['newbot.linkOffAny']);
  });

  it.each(['off', 'unsupported', 'unavailable'] as const)('off, where links cannot be made (%s) it says that instead of an address', async (door) => {
    await mount([comp('c1', 'Atlas')], 'c1', undefined, { door, suggestedLabel: '', zone: door === 'off' ? '' : 'bot.example.test' });
    expect(said()).toHaveAccessibleDescription(strings[`link.door.${door}`]);
    expect(screen.queryByText(/bot\.example\.test/)).toBeNull();
  });

  it('turning it on and off by keyboard keeps focus on the switch while the address line comes and goes', async () => {
    await mount([comp('c1', 'Atlas')], 'c1', undefined, { door: 'ready', suggestedLabel: 'quiet-heron', zone: 'bot.example.test' });
    const sw = () => screen.getByRole('switch', { name: strings['newBot.link'] });
    act(() => sw().focus());
    expect(sw()).toHaveFocus();
    await userEvent.keyboard(' ');
    expect(sw()).toBeChecked();
    expect(await screen.findByText(will('quiet-heron.bot.example.test'))).toBeInTheDocument();
    expect(sw()).toHaveFocus();
    await userEvent.keyboard(' ');
    expect(sw()).not.toBeChecked();
    expect(screen.queryByText(will('quiet-heron.bot.example.test'))).toBeNull();
    expect(sw()).toHaveFocus();
  });

  it('the address it shows is the one the link is created with, whatever the Bot is named', async () => {
    await mount([comp('c1', 'Atlas')], 'c1', undefined, { door: 'ready', suggestedLabel: 'quiet-heron', zone: 'bot.example.test' });
    const nameField = screen.getByRole('textbox', { name: strings['newBot.name'] });
    await userEvent.clear(nameField);
    await userEvent.type(nameField, 'Atlas Helper');
    await userEvent.click(screen.getByRole('switch', { name: strings['newBot.link'] }));
    expect(await screen.findByText(will('quiet-heron.bot.example.test'))).toBeInTheDocument();
    expect(screen.queryByText(/atlas-helper\.bot\.example\.test/)).toBeNull();
    // The address does not replace who can use it: only with a key; Create makes the first, whose secret appears once.
    expect(screen.getByText(strings['newbot.shared'])).toBeInTheDocument();
    // What a holder of that key can ask the Bot for: said under the switch while the link is on, gone with it.
    expect(screen.getByText(openWords.warn)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: strings['newBot.link'] }));
    expect(screen.queryByText(openWords.warn)).toBeNull();
    await userEvent.click(screen.getByRole('switch', { name: strings['newBot.link'] }));
    await createBot();
    expect(runs.map((v) => [v.withLink, v.label])).toEqual([[true, 'quiet-heron']]);
  });

  it('a create that may have gone through keeps the address it was sent with, although another name is suggested by then', async () => {
    runs.length = 0;
    registerTargets([{ id: 'c1', project_id: 'p-1', server_name: 'srv-c1' }]);
    let suggest: (label: string) => void = () => undefined;
    function Host() {
      const [label, setLabel] = useState('quiet-heron');
      const [outcome, setOutcome] = useState('idle');
      suggest = setLabel;
      h.create = { ...create, outcome, run: async (v: NewBotVars) => { runs.push(v); setOutcome('pending'); setLabel('calm-otter'); return { outcome: 'pending' as const }; }, dismiss: () => setOutcome('idle') };
      return <NewBotWindow open onClose={() => undefined} computers={[comp('c1', 'Atlas')]} realms={REALMS} bots={[]} models={[]} offer={{ door: 'ready', suggestedLabel: label, zone: 'bot.example.test' }} initialComputer="c1" onOpenBot={() => undefined} />;
    }
    const router = createRouter({ routeTree: createRootRoute({ component: Host }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
    await act(async () => {
      render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
      await router.load();
    });
    await openMore();
    await userEvent.click(said());
    // Before the press the line follows the suggestion.
    act(() => suggest('brave-ibis'));
    expect(await screen.findByText(will('brave-ibis.bot.example.test'))).toBeInTheDocument();
    await createBot();
    expect(runs.map((v) => v.label)).toEqual(['brave-ibis']);
    expect(await screen.findByText(lost$.title)).toBeInTheDocument();
    expect(screen.getByText(will('brave-ibis.bot.example.test'))).toBeInTheDocument();
    expect(screen.queryByText(/calm-otter/)).toBeNull();
  });

  it('with a platform domain and no suggested name it says that there is no address yet, not half a sentence', async () => {
    await mount([comp('c1', 'Atlas')], 'c1', undefined, { door: 'ready', suggestedLabel: '', zone: 'bot.example.test', zoneFrom: 'platform' });
    await userEvent.click(said());
    expect(await screen.findByText(strings['link.noZone'])).toBeInTheDocument();
    expect(screen.queryByText(strings['link.platformPreview'].replace('{{url}}', '').trim(), { exact: false })).toBeNull();
  });
});

// Auto-approve Off is the agent's default mode for the Bot's helpers: rules and hooks can let a step run without asking,
// so no Off text promises asking before risky steps.
describe('Auto-approve Off text promises no asking it cannot keep', () => {
  it('every Off description is qualified', () => {
    const PROMISE = /\b(asks?|ask you)( you)? (before|first)\b/i;
    const off = [strings['newBot.autoOff'], strings['behaviour.yoloOff']];
    for (const s of off) {
      expect(s).not.toMatch(PROMISE);
      expect(s).toMatch(/rules and hooks can let a step run without asking/);
    }
  });
  // Without "Allow everything" the agent asks for its file tools and a short list of dangerous commands; other commands just run.
  it('the Off words of Settings and New Bot name what asks, that rules can allow it, and that other commands run without asking and can change files', () => {
    for (const s of [strings['allow.settingOff'], strings['allow.newOff']]) {
      expect(s).toMatch(/ask before their file tools change files and before some dangerous commands/);
      expect(s).toMatch(/Other commands run without asking and can change files too/);
    }
    // Settings says the part about rules in the tip beside the name; New Bot has no tip.
    expect(strings['allow.newOff']).toMatch(/unless your rules allow it/);
    expect(strings['allow.scope']).toMatch(/^Your rules can allow a step without asking\. Deny rules win/);
    // What a Bot is says how a new one starts; what Off means stands in the answer about Allow everything alone.
    expect(said(strings['faq.whatIsBot.a'])).toMatch(/A Bot you make yourself starts with Allow everything on: its tasks run without asking\./);
    expect(said(strings['faq.autoApprove.a'])).toMatch(/Turned off: file tool changes and some dangerous commands wait for your yes, unless your rules allow it\. Other commands run and can change files/);
  });
  it('no short line promises to ask before every risky step', () => {
    for (const s of [strings['bot.autoApproveOff'], strings['about.behaviour.ask']]) expect(s).not.toMatch(/risky|dangerous|every|any/i);
  });
});
