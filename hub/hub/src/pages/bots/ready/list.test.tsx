// What a person sees on the list of the ready-made Bots, and the ways that lead there.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from '../page';
import { KINDS, parseCatalogue } from './catalogue';
import own from './Pages.strings.en.json';
import words from './Ready.strings.en.json';
import sample from './sample/catalogue.json';
import { inOrder } from './words';

beforeAll(async () => {
  await Promise.all([import('../view'), import('./Ready')]);
}, 60_000);

const at = (path: string, state?: string) => renderPage(page, { path: `/bots${path}`, ...(state ? { state } : {}) });
const SAMPLE = parseCatalogue(sample as unknown);
/** The rows of the list, in order: the Bots, and the empty Bot last. */
const rows = async (): Promise<HTMLElement[]> => {
  await waitFor(() => expect(document.querySelector('tr[data-row-id]')).not.toBeNull(), { timeout: 5000 });
  return [...document.querySelectorAll<HTMLElement>('tr[data-row-id]')];
};
/** The titles of the Bots listed, in order. */
const titles = async (): Promise<string[]> => (await rows()).flatMap((row) => SAMPLE.find((b) => b.id === row.dataset.rowId)?.title ?? []);
const rowOf = async (title: string): Promise<HTMLElement> => {
  const row = (await rows()).find((one) => one.dataset.rowId === SAMPLE.find((b) => b.title === title)?.id);
  if (!row) throw new Error(`no row of ${title}`);
  return row;
};
/** The headings of the kinds, as read: the name and its number. */
const bands = (): string[] => screen.queryAllByRole('heading', { level: 3 }).flatMap((h) => h.closest('tr')?.textContent?.trim() ?? []);
const search = () => screen.findByPlaceholderText('What should it do?');

describe('the list', () => {
  it('shows every Bot with its line, and the empty Bot last', async () => {
    await at('/ready');
    expect(await titles()).toEqual(inOrder(SAMPLE).map((b) => b.title));
    for (const b of SAMPLE) expect(await rowOf(b.title)).toHaveTextContent(b.line);
    expect((await rows()).at(-1)).toHaveTextContent('Start with an empty Bot');
  });

  it('searches as the person types: the hit first and in the panel, all the others below; Back brings the words again', async () => {
    const { router } = await at('/ready');
    const before = await titles();
    await userEvent.type(await search(), 'recepits');
    expect(await screen.findByRole('button', { name: /^Fits best/ })).toBeVisible();
    expect(screen.getByRole('button', { name: /^The others/ })).toBeVisible();
    const after = await titles();
    expect(after[0]).toBe('Paper Clerk');
    expect([...after].sort()).toEqual([...before].sort());
    await userEvent.click(await screen.findByRole('button', { name: 'How it works: Paper Clerk' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/bots/ready/hoody/paper-clerk'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Paper Clerk' })).toBeInTheDocument();
    router.history.back();
    expect(await search()).toHaveValue('recepits');
    await waitFor(async () => expect((await titles())[0]).toBe('Paper Clerk'));
  });

  it('opens a shared link with its words and its kind; the others below are of that kind too', async () => {
    await at('/ready?q=dates&kind=office_and_papers');
    expect(await search()).toHaveValue('dates');
    await waitFor(async () => expect(await titles()).toEqual(['Contract Keeper', 'Paper Clerk']));
    expect(screen.getByRole('button', { name: /^Fits best/ })).toBeVisible();
  });

  it('a kind alone is one list without a heading', async () => {
    await at('/ready?kind=office_and_papers');
    await waitFor(async () => expect((await titles()).sort()).toEqual(['Contract Keeper', 'Paper Clerk']));
    expect(screen.queryByRole('button', { name: /^(Fits best|The others)/ })).toBeNull();
    expect(bands()).toEqual([]);
  });

  it('a link with an older kind opens the kind that holds its Bots, and the address says so', async () => {
    const { router } = await at('/ready?kind=paperwork');
    await waitFor(async () => expect((await titles()).sort()).toEqual(['Contract Keeper', 'Paper Clerk']));
    expect(router.state.location.search).toMatchObject({ kind: 'office_and_papers' });
  });

  it('a kind alone keeps the order of the whole list', async () => {
    const kind = 'keeping_watch';
    const wanted = inOrder(SAMPLE).filter((b) => b.kind === kind).map((b) => b.title);
    expect(wanted.length).toBeGreaterThan(1);
    await at(`/ready?kind=${kind}`);
    await waitFor(async () => expect(await titles()).toEqual(wanted));
  });

  it('stands under a heading for each kind that has an entry, with its number, and nothing there folds', async () => {
    await at('/ready');
    await titles();
    const kinds = KINDS.map((kind) => [words[`kind.${kind}`], SAMPLE.filter((b) => b.kind === kind).length] as const).filter(([, count]) => count > 0);
    expect(kinds.length).toBeLessThan(KINDS.length);
    expect(bands()).toEqual([...kinds.map(([name, count]) => `${name} ${count}`), own.end]);
    expect(screen.queryByRole('button', { name: new RegExp(`^${words['kind.keeping_watch']}`) })).toBeNull();
  });

  it('says that nothing fits, still shows every Bot, and leads to an empty one', async () => {
    const { router } = await at('/ready?q=dishwasher');
    expect(await screen.findByRole('button', { name: /^No ready-made Bot fits/ })).toBeVisible();
    expect(screen.getByText('Look through these, or start with an empty Bot.')).toBeVisible();
    expect(await titles()).toHaveLength(7);
    await userEvent.clear(await search());
    await waitFor(() => expect(screen.queryByRole('button', { name: /^No ready-made Bot fits/ })).toBeNull());
    expect(await titles()).toHaveLength(7);
    await userEvent.type(await search(), 'dishwasher');
    await screen.findByRole('button', { name: /^No ready-made Bot fits/ });
    await userEvent.click(screen.getByText('Start with an empty Bot'));
    await waitFor(() => expect(router.state.location.href).toBe('/bots?drawer=new'));
  });
});

describe('the panel beside the list', () => {
  const panel = () => within(screen.getByRole('region', { name: 'Details' }));
  const shows = (title: string) => waitFor(() => expect(panel().getByRole('heading', { name: title })).toBeVisible());

  it('shows the first Bot from the start, and the one pressed instead; the choice stands in the address', async () => {
    const { router } = await at('/ready');
    const [first = ''] = await titles();
    await shows(first);
    await userEvent.click(await rowOf('Site Guard'));
    await shows('Site Guard');
    expect(router.state.location.search).toMatchObject({ bot: 'hoody/site-guard' });
    router.history.back();
    await shows(first);
  });

  it('opens a shared link with its Bot', async () => {
    await at('/ready?bot=hoody%2Fpage-watch');
    await rows();
    await shows('Page Watch');
  });

  it('opens a link to a Bot that is not there with the first one', async () => {
    await at('/ready?bot=hoody%2Fgone');
    const [first = ''] = await titles();
    await shows(first);
  });

  it('says when it uses AI, what it asks and what it needs, true for that Bot', async () => {
    await at('/ready?bot=hoody%2Fpaper-clerk');
    await rows();
    await shows('Paper Clerk');
    // It works on the papers it is given, and reminds by itself.
    expect(panel().getByText('When you give it work or it has news')).toBeVisible();
    expect(panel().getByText('2 questions')).toBeVisible();
    await userEvent.click(await rowOf('Server Caretaker'));
    await shows('Server Caretaker');
    expect(panel().getByText('When there is news, and for one short line a week')).toBeVisible();
    expect(panel().getByText('No questions')).toBeVisible();
    expect(panel().getByText('1 computer')).toBeVisible();
    await userEvent.click(await rowOf('Morning Brief'));
    await shows('Morning Brief');
    expect(panel().getByText('Once a day')).toBeVisible();
    expect(panel().getByText('Not tested yet')).toBeVisible();
  });

  it('another search shows its own best answer, not the Bot looked at before', async () => {
    const { router } = await at('/ready?bot=hoody%2Fsite-guard');
    await rows();
    await shows('Site Guard');
    await userEvent.type(await search(), 'recepits');
    await shows('Paper Clerk');
    expect(router.state.location.search).not.toHaveProperty('bot');
  });

  it('is no drawer: it has no Close, and Escape leaves it', async () => {
    await at('/ready?bot=hoody%2Fsite-guard');
    await rows();
    await shows('Site Guard');
    expect(panel().queryByRole('button', { name: /Close/ })).toBeNull();
    (await rowOf('Site Guard')).focus();
    await userEvent.keyboard('{Escape}');
    await shows('Site Guard');
  });

  it('Add opens the questions of the Bot shown', async () => {
    const { router } = await at('/ready?bot=hoody%2Fsite-guard');
    await rows();
    await shows('Site Guard');
    await userEvent.click(panel().getByRole('button', { name: 'Add Site Guard' }));
    await waitFor(() => expect(router.state.location.href).toBe('/bots/ready/hoody/site-guard?drawer=add'));
  });
});

describe('where only the list fits', () => {
  // The page asks the shell's <main> how wide it is. No shell stands here, so one is put there, as wide as a phone.
  const main = document.createElement('main');
  main.id = 'hub-main';
  Object.defineProperty(main, 'clientWidth', { value: 390 });
  beforeEach(() => { document.body.append(main); });
  afterEach(() => { main.remove(); });

  it('there is no panel, a row says what a Bot needs beyond one computer, and leads to its page', async () => {
    const { router } = await at('/ready');
    await rows();
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Details' })).toBeNull());
    for (const b of SAMPLE.filter((one) => one.computers > 1)) expect(await rowOf(b.title)).toHaveTextContent(`Needs ${b.computers} computers`);
    expect(document.activeElement).toBe(document.body);
    await userEvent.click(await rowOf('Site Guard'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/bots/ready/hoody/site-guard'));
  });
});

describe('while no Bot is measured, as on live', () => {
  it('the list says there is none and offers an empty Bot', async () => {
    await at('/ready', 'readyNothing');
    expect(await screen.findByText('No ready-made Bots yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start with an empty Bot' })).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).toBeNull();
  });
  it('a Bot is not there by its address either', async () => {
    await at('/ready/hoody/site-guard', 'readyNothing');
    expect((await screen.findAllByText('This ready-made Bot does not exist')).length).toBeGreaterThan(0);
  });
  it('nothing leads to the list', async () => {
    await at('', 'readyNothing');
    await screen.findAllByRole('button', { name: /New Bot/ });
    expect(screen.queryByRole('button', { name: 'Ready-made Bots' })).toBeNull();
  });
});

describe('the ways in', () => {
  it('a button beside New Bot', async () => {
    const { router } = await at('');
    await userEvent.click(await screen.findByRole('button', { name: 'Ready-made Bots' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/bots/ready'));
  });
  it('the offer in an empty list, once', async () => {
    await at('', 'empty');
    expect(await screen.findByText('Make your first Bot')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Ready-made Bots' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'New Bot' })).toBeInTheDocument();
  });
  it('the line at the top of New Bot', async () => {
    const { router } = await at('?drawer=new&initial=c-atlas');
    await userEvent.click(await screen.findByRole('button', { name: 'Start from a ready-made Bot' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/bots/ready'));
  });
});
