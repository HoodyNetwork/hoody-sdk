// A message taken back to the panel's box comes with what it was sent with, or with nothing, whatever is open by then; and one too long
// for the thing it is about says so in place of going without it.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootFixtureCore, chooseComputer, CoreQueryProvider, fixtureWorld } from '@core';
import { resetApproversForTests } from '@kit/agent/approver-live';
import { queuedOf, setQueued } from '@kit/agent/queuedSend';
import { agentStartText, parseAskMessage, resetAskForTests } from '@kit/ask';
import { tellAbout, type AskAbout } from '@kit/askAbout';
import { aboutContext } from '@kit/askAbout.pure';
import { aboutEnded } from '@kit/askAboutEnded';
import { ShellDataProvider, type ShellData } from '../shell/context';
import { AskPanel } from './AskPanel';
import { heldKey } from './Composer';
import { purgeDrafts } from './drafts';
import { resetPageForTests } from './journal/pageReset';
import { setPanelView } from './panelView';
import { allEngines, resetRegistryForTests } from './registry';
import strings from './strings.en.json';

configure({ asyncUtilTimeout: 8000 });
vi.setConfig({ testTimeout: 30_000 });

const atlas = fixtureWorld.computers[0]! as unknown as AskAbout['computer'];
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };
const roadmap = (id = 'n~roadmap'): AskAbout => ({ id, kind: 'note', title: 'Roadmap', sign: 'book', computer: atlas, context: 'open now', asks: [{ id: 'sum', label: 'Sum it up', words: 'Sum up this note.' }] });
/** A message as it was sent about the note `id`. */
const sentWith = (words: string, id: string, part?: string, title = 'Pricing') =>
  agentStartText(words, aboutContext(id, [`The note ${title}`], part), { contextLabel: part ? `${title} · ${part}` : title })!;

let tell: () => void = () => {};
const open = (a: AskAbout | null) => act(() => { tell(); tell = a ? tellAbout(a) : () => {}; });
beforeEach(() => { localStorage.clear(); resetApproversForTests(); resetAskForTests(); act(() => { setPanelView({ k: 'new' }); }); });
afterEach(() => { open(null); cleanup(); purgeDrafts(null); resetRegistryForTests(); resetApproversForTests(); resetPageForTests(); });

const box = () => screen.getByRole('textbox') as HTMLTextAreaElement;
const type = (value: string) => act(async () => { fireEvent.change(box(), { target: { value } }); });
const engine = () => allEngines().find((e) => e.slot.computer === atlas.id)! as any;
const wire = () => Object.values(engine().getSnapshot().conv.users as Record<string, { text: string }>).map((u) => parseAskMessage(u.text));
const enter = () => act(async () => { fireEvent.keyDown(box(), { key: 'Enter' }); });

async function panel() {
  bootFixtureCore({});
  act(() => { chooseComputer(atlas as never); });
  const router = createRouter({ routeTree: createRootRoute({ component: AskPanel }), history: createMemoryHistory({ initialEntries: ['/notes'] }) });
  await act(async () => {
    render(<ShellDataProvider value={shell}><main id="hub-main"><CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider></main></ShellDataProvider>);
    await router.load();
  });
}
async function takeBack(...texts: string[]) {
  const eng = engine();
  const take = eng.takeBack, restorable = eng.restorable;
  let once = true;
  eng.restorable = () => { if (!once) return []; once = false; return texts.map((_, i) => String(i)); };
  eng.takeBack = (uid: string) => texts[Number(uid)] ?? null;
  await act(async () => { eng.publish(); await Promise.resolve(); });
  eng.takeBack = take; eng.restorable = restorable;
}

describe('a message taken back', () => {
  it('is its words, with what it was sent with over the box, and goes with that again', async () => {
    await panel();
    open(roadmap());
    await takeBack(sentWith('Make this shorter', 'n~a1', 'selected text'));
    expect(box().value).toBe('Make this shorter');
    expect(screen.getByText('Pricing · selected text')).toBeInTheDocument();
    expect(screen.queryByText('Roadmap')).toBeNull();
    await enter();
    await waitFor(() => expect(wire()).toHaveLength(1));
    expect(wire()[0]).toMatchObject({ text: 'Make this shorter', contextLabel: 'Pricing · selected text' });
    expect(wire()[0]!.context).toContain('n~a1');
  });

  it('an emptied box goes with what is open again', async () => {
    await panel();
    open(roadmap());
    await takeBack(sentWith('Make this shorter', 'n~a2'));
    await type('');
    await type('Something else');
    expect(screen.queryByText('Pricing')).toBeNull();
    expect(screen.getByText('Roadmap')).toBeInTheDocument();
  });

  it('that went with a page goes with it again, also where the chat was told of that page before', async () => {
    await panel();
    const page = agentStartText('List the logs', 'The Hub shows Files, folder /srv/logs', { contextLabel: 'Files · /srv/logs' })!;
    for (const n of [1, 2]) {
      await takeBack(page);
      expect(screen.getByText('Files · /srv/logs')).toBeInTheDocument();
      // The box as a send leaves it, with the page marked as told; the chat itself does not matter here.
      const eng = engine(), send = eng.send, went: string[] = [];
      eng.send = (text: string) => { went.push(text); return true; };
      await enter();
      eng.send = send;
      expect(went.map((x) => parseAskMessage(x)), `send ${String(n)}`).toMatchObject([{ text: 'List the logs', contextLabel: 'Files · /srv/logs' }]);
      expect(box().value).toBe('');
    }
  });

  it('by Stop, and taken out of the box: the next words go with what is open', async () => {
    await panel();
    open(roadmap('n~stop'));
    await takeBack(sentWith('Make this shorter', 'n~a7'));
    const key = heldKey(engine(), engine().getSnapshot().conv.sid);
    act(() => { setQueued(key, 'stopped'); });
    expect(screen.getByText('Pricing')).toBeInTheDocument();
    await type('');
    expect(queuedOf(key)).toBeNull();
    await type('Something else');
    expect(screen.queryByText('Pricing')).toBeNull();
    expect(screen.getByText('Roadmap')).toBeInTheDocument();
  });

  it('keeps what it went with when an idea is pressed under its words; pressed in an empty box, an idea goes with what is open', async () => {
    await panel();
    open(roadmap('n~idea'));
    const idea = () => act(async () => { fireEvent.click(screen.getAllByRole('button', { name: /Sum it up/ })[0]!); });
    await takeBack(sentWith('Make this shorter', 'n~a9'));
    await idea();
    expect(box().value).toBe('Make this shorter\nSum up this note.');
    expect(screen.getByText('Pricing')).toBeInTheDocument();
    await type('');
    await idea();
    expect(box().value).toBe('Sum up this note.');
    expect(screen.queryByText('Pricing')).toBeNull();
  });

  it.each([['it went without anything', 'Restart it'], ['its note ended', sentWith('Restart it', 'n~idea-ended')]])('an idea pressed under its words goes with what is open where %s', async (_why, sent) => {
    await panel();
    open(roadmap('n~idea-open'));
    act(() => aboutEnded('n~idea-ended'));
    await takeBack(sent);
    expect(screen.queryByText('Roadmap')).toBeNull();
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: /Sum it up/ })[0]!); });
    expect(box().value).toBe('Restart it\nSum up this note.');
    expect(screen.getByText('Roadmap')).toBeInTheDocument();
  });

  it('leaves a word for a reload while it stands in the box, and none once the box is empty', async () => {
    const rows = () => Object.keys(sessionStorage).filter((k) => k.includes('|page:'));
    await panel();
    await takeBack(sentWith('Make this shorter', 'n~a8'));
    expect(rows()).toHaveLength(1);
    await type('');
    expect(rows()).toHaveLength(0);
  });

  it('that went without anything gets nothing from the note open now', async () => {
    await panel();
    open(roadmap('n~none'));
    await takeBack('Restart it');
    expect(box().value).toBe('Restart it');
    expect(screen.queryByText('Roadmap')).toBeNull();
    await enter();
    await waitFor(() => expect(wire()).toHaveLength(1));
    expect(wire()[0]).toMatchObject({ text: 'Restart it', context: null });
  });

  it.each([['before it came back', true], ['while it stood in the box', false]])('goes with nothing once its note was taken back %s', async (_when, before) => {
    const id = `n~ended-${String(before)}`;
    await panel();
    open(roadmap());
    if (before) act(() => aboutEnded(id));
    await takeBack(sentWith('Make this shorter', id));
    if (!before) { expect(screen.getByText('Pricing')).toBeInTheDocument(); act(() => aboutEnded(id)); }
    expect(box().value).toBe('Make this shorter');
    expect(screen.queryByText('Pricing')).toBeNull();
    expect(screen.queryByText('Roadmap')).toBeNull();
    await enter();
    await waitFor(() => expect(wire()).toHaveLength(1));
    expect(wire()[0]!.context).toBeNull();
  });

  it('into a draft that has words already: the draft keeps its own', async () => {
    await panel();
    open(roadmap());
    await type('And also');
    await takeBack(sentWith('Make this shorter', 'n~a4'));
    expect(box().value).toBe('And also\nMake this shorter');
    expect(screen.queryByText('Pricing')).toBeNull();
    expect(screen.getByText('Roadmap')).toBeInTheDocument();
  });

  it('joined messages: the only note comes back, two different ones are not guessed', async () => {
    await panel();
    await takeBack(`${sentWith('Check prices', 'n~a5')}\n\nCompare`);
    expect(box().value).toBe('Check prices\n\nCompare');
    expect(screen.getByText('Pricing')).toBeInTheDocument();
    await type('');
    await takeBack(`${sentWith('Check prices', 'n~a5')}\n\n${sentWith('Check dates', 'n~a6', undefined, 'Dates')}`);
    expect(box().value).toBe('Check prices\n\nCheck dates');
    expect(screen.queryByText('Pricing')).toBeNull();
    expect(screen.queryByText('Dates')).toBeNull();
  });
});

it('a message too long for its note says so and stays; without the note, or shorter, it goes', async () => {
  await panel();
  open(roadmap('n~long'));
  await type('x'.repeat(3990));
  expect(screen.getByText(strings['ask.pageTooLong'])).toBeInTheDocument();
  await enter();
  expect(wire()).toHaveLength(0);
  await type('Short');
  expect(screen.queryByText(strings['ask.pageTooLong'])).toBeNull();
  await type('x'.repeat(3990));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Don\'t send “Roadmap”' })); });
  expect(screen.queryByText(strings['ask.pageTooLong'])).toBeNull();
  await enter();
  await waitFor(() => expect(wire()).toHaveLength(1));
  expect(wire()[0]!.context).toBeNull();
});
