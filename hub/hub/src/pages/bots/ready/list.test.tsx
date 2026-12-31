// What a person sees on the page of the ready-made Bots, in the window of one, and the ways that lead there.
import { beforeAll, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from '../page';
import { onShelf } from '../parts/newbot2/offered';
import raw from './catalogue.gen.json';
import { KINDS, isShown, parseCatalogue } from './catalogue';
import { beside, inLines } from './Everyone';
import words from './Ready.strings.en.json';
import type { Run } from './runs';

beforeAll(async () => {
  await Promise.all([import('../view'), import('./Ready')]);
}, 60_000);

const at = (path: string, state?: string) => renderPage(page, { path: `/bots${path}`, ...(state ? { state } : {}) });
const REAL = parseCatalogue(raw as unknown).filter((b) => isShown(b, false));
const EMPTY = 'Start with an empty Bot';
/** The names on the cards, in order. The empty Bot is a button in the head, no card. */
const names = async (): Promise<string[]> => {
  await screen.findByRole('button', { name: EMPTY }, { timeout: 5000 });
  return [...document.querySelectorAll('button:has([data-bot-figure]) > b')].map((b) => b.textContent ?? '');
};
const titles = names;
const card = (name: string) => screen.findByRole('button', { name }, { timeout: 5000 });
const search = () => screen.findByPlaceholderText('What should it do?');
const group = (name: string) => within(screen.getByRole('region', { name }));
const windowOf = async (name: string) => within(await screen.findByRole('dialog', { name }, { timeout: 5000 }));

describe('the cards', () => {
  it('are the Bots New Bot offers, as many as it says; the empty Bot is a button in the head', async () => {
    await at('/ready');
    const shown = await names();
    expect([...shown].sort()).toEqual(onShelf().map((b) => b.title).sort());
    expect(onShelf()).toHaveLength(10);
  });

  it('are Bots the real catalogue has, each with a figure of its own and a few words', async () => {
    for (const b of onShelf()) expect({ bot: b.slug, real: REAL.some((r) => r.slug === b.slug) }).toEqual({ bot: b.slug, real: true });
    await at('/ready');
    await names();
    for (const b of onShelf()) {
      const one = await card(b.title);
      expect(one.querySelector(`[data-bot-figure="${b.slug}"]`)).not.toBeNull();
      expect(one).toHaveAccessibleDescription(/\S/);
    }
  });

  it('stand under a heading for each kind that has one, with its number', async () => {
    await at('/ready');
    await names();
    for (const kind of KINDS) {
      const of = onShelf().filter((b) => b.kind === kind);
      if (of.length === 0) { expect(screen.queryByRole('region', { name: words[`kind.${kind}`] })).toBeNull(); continue; }
      expect(group(words[`kind.${kind}`]).getAllByRole('listitem')).toHaveLength(of.length);
      expect(group(words[`kind.${kind}`]).getByText(String(of.length))).toBeVisible();
    }
    expect(screen.getAllByRole('button', { name: EMPTY })).toHaveLength(1);
  });

  it('who made them is said once, above them', async () => {
    await at('/ready');
    await names();
    expect(screen.getAllByText(/\bby Hoody\b/)).toHaveLength(1);
  });

  it('the empty Bot leads to New Bot', async () => {
    const { router } = await at('/ready');
    await userEvent.click(await card(EMPTY));
    await waitFor(() => expect(router.state.location.href).toBe('/bots?drawer=new'));
  });
});

describe('the lines of cards', () => {
  const run = (id: string, n: number) => ({ id, label: id, text: undefined, bots: Array.from({ length: n }) }) as unknown as Run;
  const order = (...sizes: number[]) => inLines(sizes.map((n, i) => run(String(i), n))).map((r) => r.bots.length);
  const left = (across: number, ...sizes: number[]) => beside(sizes.map((n, i) => run(String(i), n)), across);
  it('small groups stand beside those that end their line of five, and the open line comes last', () => {
    expect(order(1, 2, 3, 4)).toEqual([1, 4, 2, 3]);
    expect(order(4, 3, 2)).toEqual([3, 2, 4]);
  });
  it('nobody is lost, also where no line fills', () => {
    expect(order(3, 3)).toEqual([3, 3]);
    expect(order(6)).toEqual([6]);
    expect(order(1, 1, 1, 1)).toHaveLength(4);
  });
  it('counts the places that stay empty: a group is never torn, and nothing stands beside the rest of a long one', () => {
    expect(left(5, 1, 4, 2, 3)).toEqual({ holes: 0, rows: 2 });
    expect(left(5, 3, 3)).toEqual({ holes: 4, rows: 2 });
    expect(left(5, 6, 1)).toEqual({ holes: 8, rows: 3 });
  });
});

describe('the search and the kind', () => {
  it('searches as the person types: the hit first, all the others below; Back brings the words again', async () => {
    const { router } = await at('/ready');
    const before = await titles();
    await userEvent.type(await search(), 'invocie');
    await waitFor(() => expect(group('Fits best').getByRole('button', { name: 'Invoice Desk' })).toBeVisible());
    expect(screen.getByRole('region', { name: 'The others' })).toBeVisible();
    const after = await titles();
    expect(after[0]).toBe('Invoice Desk');
    expect([...after].sort()).toEqual([...before].sort());
    await userEvent.click(await card('Invoice Desk'));
    await userEvent.click((await windowOf('Invoice Desk')).getByRole('button', { name: 'How it works: Invoice Desk' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/bots/ready/hoody/invoice-desk'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Invoice Desk' })).toBeInTheDocument();
    router.history.back();
    await windowOf('Invoice Desk');
    router.history.back();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await search()).toHaveValue('invocie');
    expect((await titles())[0]).toBe('Invoice Desk');
  });

  it('Enter opens the best answer', async () => {
    await at('/ready');
    await userEvent.type(await search(), 'invoice');
    await waitFor(() => expect(screen.getByRole('region', { name: 'Fits best' })).toBeVisible());
    await userEvent.keyboard('{Enter}');
    await windowOf('Invoice Desk');
  });

  it('opens a shared link with its words and its kind; the others below are of that kind too', async () => {
    await at('/ready?q=minutes&kind=office_and_papers');
    expect(await search()).toHaveValue('minutes');
    expect((await titles()).sort()).toEqual(['Invoice Desk', 'Meeting Notes']);
    expect((await titles())[0]).toBe('Meeting Notes');
  });

  it('a kind alone is one list without a heading, in the order of the whole page', async () => {
    await at('/ready?kind=keeping_watch');
    const shown = await titles();
    expect([...shown].sort()).toEqual(onShelf().filter((b) => b.kind === 'keeping_watch').map((b) => b.title).sort());
    expect(shown[0]).toBe('Site Guard');
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });

  it('a link with an older kind opens the kind that holds its Bots, and the address says so', async () => {
    const { router } = await at('/ready?kind=paperwork');
    expect((await titles()).sort()).toEqual(['Invoice Desk', 'Meeting Notes']);
    expect(router.state.location.search).toMatchObject({ kind: 'office_and_papers' });
  });

  it('says that nothing fits, still shows every Bot, and offers an empty one', async () => {
    await at('/ready?q=dishwasher');
    await names();
    expect(screen.getByRole('heading', { name: 'No ready-made Bot fits' })).toBeVisible();
    expect(screen.getByText('Look through these, or start with an empty Bot.')).toBeVisible();
    expect(await titles()).toHaveLength(10);
    await userEvent.clear(await search());
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'No ready-made Bot fits' })).toBeNull());
    expect(await titles()).toHaveLength(10);
  });
});

describe('the window of one Bot', () => {
  it('opens from its card and stands in the address; Escape closes it', async () => {
    const { router } = await at('/ready');
    await userEvent.click(await card('Site Guard'));
    const one = await windowOf('Site Guard');
    expect(router.state.location.search).toMatchObject({ bot: 'hoody/site-guard' });
    expect(one.getByText(/is down since/)).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location.search).not.toHaveProperty('bot');
  });

  it('a link to a Bot that is not there shows the cards alone', async () => {
    await at('/ready?bot=hoody%2Fgone');
    expect(await titles()).toHaveLength(10);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says when it uses AI, what it asks and what it needs, true for that Bot', async () => {
    await at('/ready?bot=hoody%2Finvoice-desk');
    // It works on what it is given, and reminds by itself.
    expect((await windowOf('Invoice Desk')).getByText('When you give it work or it has news')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await card('Server Caretaker'));
    const caretaker = await windowOf('Server Caretaker');
    expect(caretaker.getByText('When there is news, and for one short line a week')).toBeVisible();
    expect(caretaker.getByText('No questions')).toBeVisible();
    expect(caretaker.getByText('1 computer')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await card('Backup Keeper'));
    expect((await windowOf('Backup Keeper')).getByText('2 computers')).toBeVisible();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await card('Daily Desk'));
    expect((await windowOf('Daily Desk')).getByText('Other ready-made Bots')).toBeVisible();
  });

  it('shows the questions it asks before the start', async () => {
    await at('/ready?bot=hoody%2Fsite-guard');
    expect((await windowOf('Site Guard')).getByText('Which website should I watch?')).toBeVisible();
  });

  it('says which one is good to begin with, and never "Not tested yet" of a tested one', async () => {
    await at('/ready?bot=hoody%2Fsite-guard');
    const guard = await windowOf('Site Guard');
    expect(guard.getByText('Good first Bot')).toBeVisible();
    expect(guard.queryByText('Not tested yet')).toBeNull();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await card('Invoice Desk'));
    const invoice = await windowOf('Invoice Desk');
    expect(invoice.queryByText('Good first Bot')).toBeNull();
    expect(invoice.queryByText('Not tested yet')).toBeNull();
  });

  it('Add opens New Bot at the questions of this Bot', async () => {
    const { router } = await at('/ready?bot=hoody%2Fsite-guard');
    await userEvent.click((await windowOf('Site Guard')).getByRole('button', { name: 'Add Site Guard' }));
    await waitFor(() => expect(router.state.location).toMatchObject({ pathname: '/bots', search: { drawer: 'new', templateBot: 'hoody/site-guard' } }));
  });
});

describe('while no Bot is measured, as on live', () => {
  it('the page says there is none and offers an empty Bot', async () => {
    await at('/ready', 'readyNothing');
    expect(await screen.findByText('No ready-made Bots yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: EMPTY })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('What should it do?')).toBeNull();
  });
  it('a Bot is not there by its address either', async () => {
    await at('/ready/hoody/site-guard', 'readyNothing');
    expect((await screen.findAllByText('This ready-made Bot does not exist')).length).toBeGreaterThan(0);
  });
  it('nothing leads to the list', async () => {
    await at('?view=all', 'readyNothing');
    await screen.findAllByRole('button', { name: /New Bot/ });
    expect(screen.queryByRole('button', { name: 'Ready-made Bots' })).toBeNull();
  });
});

describe('the ways in', () => {
  it('a button beside New Bot', async () => {
    const { router } = await at('?view=all');
    await userEvent.click(await screen.findByRole('button', { name: 'Ready-made Bots' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/bots/ready'));
  });
  it('the offer in an empty list, once', async () => {
    await at('?view=all', 'empty');
    expect(await screen.findByText('Make your first Bot')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Ready-made Bots' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'New Bot' })).toBeInTheDocument();
  });
});
