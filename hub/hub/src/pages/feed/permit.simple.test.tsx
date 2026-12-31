// A Bot that waits for the person's yes. Wrong once (29 December, for real): the page said "Page maker is making a small page" for eight
// minutes while it waited, because the agent's card of the kind "approval" was dropped without a word.
// Then "Earlier cards" and the tabs, as somebody meets them who has just opened the page again.
import { CoreQueryProvider, answers, botsListRoute, fixtureWorld, reply } from '@core';
import { cryptIdleForTests } from '@core/cryptStore';
import { render, renderPage, screen, userEvent, within } from '@app/testing';
import { fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { withoutAnswered, type Waits } from './bots';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import { arrange } from './line';
import page from './page';
import { cardOf, workOf } from './parse';
import { ApprovalCard, type ApprovalCardProps } from './parts/ApprovalCard';
import { MadeSheet } from './parts/MadeSheet';
import run from './parts/Run.strings.en.json';
import type { Feed, Ready } from './types';
import { forgetTried } from './tried';
import { useUnderPointer } from './underPointer';
import { sayOf } from './work';

const start = (): void => { dropDecks(); resetFixtureServer(); forgetTried(); };
beforeEach(start);
afterEach(async () => { start(); await cryptIdleForTests(); });

const SOON = { timeout: 15_000 };
const LONG = 40_000;
const now = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-now] [data-feed-card]');
const line = (): string => document.querySelector('[data-feed-line]')?.textContent ?? '';
const approval = { session_id: 's1', gate_id: 'g1', question: false, helper: '', tool: 'write_file', summary: 'Change a file', cut: false, state: 'open', outcome: '' };
const wire = { id: 'c1', kind: 'approval', title: 'Your Bot needs your yes.', can: ['skip'], state: 'waiting', approval };

describe('a permission that waits', () => {
  it('is read with the request it is, and never without one', () => {
    expect(cardOf(wire)?.approval).toMatchObject({ session: 's1', gate: 'g1', state: 'open' });
    // Without it nothing can be allowed, but it is never left out: its text stands there, with "Later" alone.
    expect(cardOf({ ...wire, approval: null })).toMatchObject({ kind: 'notice', title: wire.title, can: ['skip'], choices: [] });
    expect(cardOf({ ...wire, approval: { ...approval, gate_id: '' } })).toMatchObject({ kind: 'notice', body: 'Change a file' });
  });

  it('a card of a kind this page does not know stands there with its text, and takes no answer but "Later"', () => {
    const odd = { id: 'c2', kind: 'poll', title: 'Which day?', body: 'Three of you vote.', can: ['choice', 'good', 'skip'], state: 'waiting', choices: [{ id: 'a', text: 'Monday' }] };
    expect(cardOf(odd)).toMatchObject({ kind: 'notice', title: 'Which day?', body: 'Three of you vote.', can: ['skip'], choices: [] });
    expect(cardOf({ ...odd, title: '' })).toMatchObject({ title: 'Three of you vote.', body: '' });
  });

  it('is the first card, and the line says that it waits and not that something is being made', async () => {
    await renderPage(page, { state: 'outPermit', path: '/feed' });
    await expect.poll(() => now()?.getAttribute('data-feed-card'), SOON).toBe('approval');
    await expect.poll(line, SOON).toBe('Chief waits for your yes.');
    expect(document.querySelector('[data-feed-run]')).not.toHaveTextContent('is making');
  }, LONG);

  it('is the first card also where the agent puts it second', async () => {
    const first = await renderPage(page, { state: 'outPermit', path: '/feed' });
    await expect.poll(() => now(), SOON).not.toBeNull();
    const f = engineOf('outPermit')!.feeds[0]!;
    const at = f.cards.findIndex((c) => c.kind === 'approval');
    const [permit] = f.cards.splice(at, 1);
    f.cards.splice(1, 0, permit!);
    engineOf('outPermit')!.bump(f);
    first.unmount();
    dropDecks();
    await renderPage(page, { state: 'outPermit', path: '/feed' });
    await expect.poll(() => now()?.getAttribute('data-feed-card'), SOON).toBe('approval');
  }, LONG);

  // Wrong once (29 December): the line named the second Bot, and beside it stood the figure and the chat of the first.
  it.each(['a question', 'a permission'])('%s of the second Bot of the Feed: the line names it, and "Open the chat" leads to that Bot', async (what) => {
    const first = await renderPage(page, { state: 'asksPhoto', path: '/feed' });
    let { router } = first;
    await expect.poll(line, SOON).toBe('Release notes is waiting for your answer.');
    if (what === 'a permission') {
      // A card on the screen stays what it is, so the page is opened anew.
      const f = engineOf('asksPhoto')!.feeds[0]!;
      Object.assign(f.cards.find((c) => c.bot === 'release-notes' && c.state === 'waiting')!, { kind: 'approval', can: ['skip'], wants: '', save_as: '', approval });
      engineOf('asksPhoto')!.bump(f);
      first.unmount();
      dropDecks();
      ({ router } = await renderPage(page, { state: 'asksPhoto', path: '/feed' }));
      await expect.poll(line, SOON).toMatch(/^Release notes waits for your yes\./);
    }
    await userEvent.click(screen.getByRole('button', { name: 'Open the chat' }));
    await expect.poll(() => router.state.location.href, SOON).toMatch(/^\/bots\?.*release-notes/);
  }, LONG);

  it.each([
    ['nothing was ever sent to the Bot, and the second Bot asks', 'asksPhoto', 'Release notes is waiting for your answer.'],
    ['the second Bot waits at its own page and has no card here', 'needs', 'Release notes waits for your yes.'],
  ])('%s: the line names it, and "Open the chat" leads to that Bot', async (what, state, words) => {
    const first = await renderPage(page, { state, path: '/feed' });
    await expect.poll(() => now(), SOON).not.toBeNull();
    const f = engineOf(state)!.feeds[0]!;
    // The Bot that does the work is the first one, so its chat would be the wrong one.
    const work = { state: 'idle', bot: 'support-desk', sends_at: null, trouble: '', waiting: [], sent: [], others: [], on_the_way: 0 };
    f.over = { ...f.over, work };
    engineOf(state)!.bump(f);
    first.unmount();
    dropDecks();
    // Only Release notes waits at its own page, or nobody does.
    const bots = [{ id: 'support-desk', name: 'Support desk' }, { id: 'release-notes', name: 'Release notes' }];
    const isAtItsPage = state === 'needs';
    const list = reply(botsListRoute, answers.ok({
      items: fixtureWorld.realms.flatMap((r) => bots.map((b) => ({ ...b, realm: r.id, pending_gate: isAtItsPage && b.id === 'release-notes' ? { gate_id: 'gate-2', tool: 'send_email' } : null }))),
    }));
    const { router } = await renderPage(page, { state, path: '/feed', rules: [list] });
    await expect.poll(line, SOON).toContain(words);
    expect(sayOf({ given: {}, feed: { work: workOf(work) } as Feed }, undefined, { fresh: [], cardOf: () => undefined, isAhead: () => false }), what).toEqual({ is: 'none' });
    if (isAtItsPage) expect(f.cards.filter((c) => c.kind === 'approval')).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Open the chat' }));
    await expect.poll(() => router.state.location.href, SOON).toMatch(/^\/bots\?.*release-notes/);
  }, LONG);

  it('a line that has one keeps what was seen before it', () => {
    const [a, b, permit] = ['a', 'b', 'p'].map((id) => cardOf({ ...wire, id, ...(id === 'p' ? {} : { kind: 'idea' }) })!);
    const stops = [{ key: 'a/0', card: a! }, { key: 'b/0', card: b! }];
    expect(arrange(stops, [permit!, a!, b!], { fixed: 1, isDue: () => false, drops: () => false }).map((x) => x.card.id)).toEqual(['a', 'p', 'b']);
  });
});

describe('a permission that was answered and left', () => {
  it('stays over when somebody goes back to it, and shows no later request of the same task', () => {
    const card = cardOf(wire)! as ApprovalCardProps['card'];
    const at = (over: Partial<ApprovalCardProps>) => <CoreQueryProvider><ApprovalCard card={card} bot="Chief" botKey="c~r~chief" computer="c" isNear gone={false} onAnswered={() => {}} onNext={() => {}} onOpen={() => {}} {...over} /></CoreQueryProvider>;
    const { rerender } = render(at({}));
    expect(screen.queryByText(run['card.gone'])).toBeNull();
    rerender(at({ gone: true }));
    expect(screen.queryByText(run['card.gone'])).toBeNull();
    rerender(at({ gone: true, isNear: false }));
    rerender(at({ gone: true, isNear: true }));
    expect(screen.getByText(run['card.gone'])).toBeInTheDocument();
    expect(screen.getByText('Change a file')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Allow/ })).toBeNull();
  });
});

describe('a press right after the one before', () => {
  it('reaches nothing on the request until the card has stood for a moment; a key always does', () => {
    const card = cardOf(wire)! as ApprovalCardProps['card'];
    let stands = false;
    render(<CoreQueryProvider><ApprovalCard card={card} bot="Chief" botKey="c~r~chief" computer="c" isNear gone stands={() => stands} onAnswered={() => {}} onNext={() => {}} onOpen={() => {}} /></CoreQueryProvider>);
    const inside = screen.getByText('Change a file');
    const heard: string[] = [];
    for (const kind of ['pointerdown', 'mousedown', 'click']) inside.addEventListener(kind, () => { heard.push(kind); });
    const click = (): void => { fireEvent.pointerDown(inside); fireEvent.mouseDown(inside); fireEvent.click(inside, { detail: 1 }); };
    click();
    expect(heard).toEqual([]);
    fireEvent.click(inside, { detail: 0 });
    expect(heard).toEqual(['click']);
    stands = true;
    click();
    expect(heard).toEqual(['click', 'pointerdown', 'mousedown', 'click']);
  });
  it('shows no mark under the mouse until that has moved', () => {
    const el = document.createElement('div');
    document.body.append(el);
    onTestFinished(() => { el.remove(); });
    renderHook(() => { useUnderPointer({ current: el }); });
    const send = (kind: string, x: number, pointerType = 'mouse'): void => {
      const e = new MouseEvent(kind, { bubbles: true, clientX: x, clientY: 10 });
      Object.defineProperty(e, 'pointerType', { value: pointerType });
      el.dispatchEvent(e);
    };
    send('pointerup', 10, 'touch');
    expect(el).not.toHaveAttribute('data-unmoved');
    send('pointerup', 10);
    // Only the page has moved, or the hand trembled.
    send('pointermove', 10);
    send('pointermove', 12);
    expect(el).toHaveAttribute('data-unmoved');
    send('pointermove', 20);
    expect(el).not.toHaveAttribute('data-unmoved');
  });
});

describe('a task that was just answered', () => {
  const waits = (tasks: number, approval = false): Waits => ({ count: tasks + (approval ? 1 : 0), known: true, bots: [{ id: 'chief', name: 'Chief', approval, tasks }] });
  it('waits no more, though the list of Bots still names it', () => {
    expect(withoutAnswered(waits(1), { bot: 'chief', tasks: 1 })).toEqual({ count: 0, known: true, bots: [] });
    expect(withoutAnswered(waits(2), { bot: 'chief', tasks: 2 })).toMatchObject({ count: 1, bots: [{ tasks: 1 }] });
    expect(withoutAnswered(waits(1, true), { bot: 'chief', tasks: 1 })).toMatchObject({ count: 1, bots: [{ approval: true, tasks: 0 }] });
  });
  it('is not taken off twice, nor from another Bot', () => {
    expect(withoutAnswered(waits(1), { bot: 'chief', tasks: 2 })).toEqual(waits(1));
    expect(withoutAnswered(waits(1), { bot: 'support', tasks: 1 })).toEqual(waits(1));
    expect(withoutAnswered(waits(1), null)).toEqual(waits(1));
  });
});

describe('Made', () => {
  it('tells the files of one result apart by their names', async () => {
    const outcome = { point: 1, value: 'Ten pages', files: [{ path: 'red-01.html' }, { path: 'red-02.html' }] } as unknown as Ready['outcome'];
    const ready: Ready[] = [0, 1].map((file) => ({ card: 'c1', name: 'Ten red stories', file, outcome }));
    const onReady = vi.fn();
    render(<CoreQueryProvider><MadeSheet feed={{ id: 'f', bots: [], state: 'running' } as unknown as Feed} open="" ready={ready} onReady={onReady} onOpen={() => {}} onSettings={() => {}} onClose={() => {}} /></CoreQueryProvider>);
    await userEvent.click(await screen.findByRole('button', { name: 'Open red-02.html' }, SOON));
    expect(onReady).toHaveBeenCalledWith(ready[1]);
  }, LONG);
});

describe('after a reload', () => {
  it('"Earlier cards" has the answers from before, and each opens', async () => {
    const first = await renderPage(page, { state: 'chief', path: '/feed' });
    await expect.poll(() => now(), SOON).not.toBeNull();
    // The agent names the card of an answer; one it does not name leads to the Map alone.
    const f = engineOf('chief')!.feeds[0]!;
    const decided = f.places.filter((x) => x.state === 'decided');
    expect(decided.length).toBeGreaterThan(1);
    decided[0]!.card = f.cards[0]!.id;
    engineOf('chief')!.bump(f);
    first.unmount();
    dropDecks();
    await renderPage(page, { state: 'chief', path: '/feed?sheet=earlier' });
    const sheet = within(await screen.findByRole('dialog', { name: 'Earlier cards' }, SOON));
    const open = await sheet.findAllByRole('button', { name: /^Open / }, SOON);
    expect(sheet.getAllByRole('button', { name: /^Change / })).toHaveLength(decided.length - 1);
    expect(sheet.queryByText('No answer yet')).toBeNull();
    const question = open[0]!.getAttribute('aria-label')!.replace(/^Open /, '');
    await userEvent.click(open[0]!);
    const card = within(await screen.findByRole('dialog', undefined, SOON));
    expect(await card.findByText('Your answer', undefined, SOON)).toBeVisible();
    await userEvent.click(await card.findByRole('button', { name: `Change ${question}` }, SOON));
    expect(await screen.findByRole('dialog', { name: 'Map' }, SOON)).toBeVisible();
  }, LONG);
});
