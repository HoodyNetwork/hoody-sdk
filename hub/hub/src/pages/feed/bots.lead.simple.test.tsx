// drawn: which mark is yellow, and what a press opens, is known only to the drawn row
// The Bots lead the Feed: what stands in each one's place, what a press on it does, and what is said over the thing an answer went into.
// Also that a page a Bot made is shown in its own dark form when the Hub is dark.
import { render, screen, userEvent, within } from '@app/testing';
// eslint-disable-next-line no-restricted-imports -- a test harness for a part rendered without its page, not page code
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { describe, expect, test, vi } from 'vitest';
import { BotRow, MadeLine, MadeOf, Whose, itemsOf, tileOf, type BotTile, type MadeOfProps } from './parts/Bots';
import type { TrailRow } from './parts/Desk';
import { hasDarkForm, pictureOfPage } from './parts/paper';
import type { Card, Feed, Made, Outcome, Place, Ready } from './types';

const card = (over: Partial<Card>): Card => ({ id: 'c1', bot: 'chief', kind: 'question', title: 'What comes first?', ...over }) as Card;
const feed = (over: Partial<Feed> = {}): Feed => ({ id: 'f1', name: 'my-cli', folder: '', ...over }) as Feed;
const made = (over: Partial<Made>): Made => ({
  id: 'm1', title: 'Landing page', kind: 'page', file: 'index.html', state: 'draft', version: 1, before: '', restsOn: [], open: [], stale: false,
  since: [], madeFor: '', why: '', seen: false, at: 1000, putInPath: '', ...over,
});
const place = (over: Partial<Place>): Place => ({ id: 'p1', area: '', question: 'How is it installed?', state: 'decided', value: 'npm', short: '', bot: 'chief', card: '', at: 500, ...over });
const ready = (over: Partial<Outcome> = {}): Ready => ({
  card: 'c9', name: '', file: 0,
  outcome: { point: 0, state: 'done', question: 'How is it installed?', value: 'npm', title: 'The page has its install line', text: '', needs: '', link: '', linkAnswers: null, reply: null, files: [], ...over },
});

type Of = Parameters<typeof tileOf>[0];
const tile = (over: Partial<Of> = {}): BotTile => tileOf({
  id: 'chief', name: 'Chief', isFeed: false, feed: feed(), worker: 'chief', cards: [], count: 0, waits: false, isStopped: false, made: [], places: [], ready: [], ...over,
});

describe('what stands in the place of a Bot', () => {
  test('its question, and how many of them wait', () => {
    expect(tile({ cards: [card({})], count: 5 })).toMatchObject({ state: 'asks', title: 'What comes first?', waits: 5 });
  });

  test('a question the page has not read yet still counts as one', () => {
    expect(tile({ count: 2 })).toMatchObject({ state: 'asks', title: '', waits: 2 });
  });

  test('a yes it needs goes before everything else', () => {
    expect(tile({ cards: [card({ kind: 'approval' })], count: 1 }).state).toBe('yes');
    expect(tile({ cards: [card({})], count: 1, waits: true }).state).toBe('yes');
  });

  test('what it makes right now, and not once it was stopped', () => {
    const work = { state: 'working', bot: 'chief', making: { title: 'Demo', what: 'the demo' }, waiting: [], sent: [] } as unknown as NonNullable<Feed['work']>;
    expect(tile({ feed: feed({ work }) })).toMatchObject({ state: 'works', title: 'the demo' });
    expect(tile({ feed: feed({ work }), isStopped: true }).state).toBe('rest');
    expect(tile({ feed: feed({ work }), id: 'ledger' }).state).toBe('rest');
  });

  test('what was finished belongs to the Bot whose question it answers', () => {
    const its = { places: [place({ bot: 'ledger' })], ready: [ready()] };
    expect(tile({ ...its, id: 'ledger' })).toMatchObject({ state: 'done', title: 'The page has its install line' });
    expect(tile(its).state).toBe('rest');
  });

  test('without that question it belongs to the Bot that does the work, and a failed one is not called done', () => {
    expect(tile({ ready: [ready({ state: 'not_done', title: 'No access to npm' })] })).toMatchObject({ state: 'notDone', title: 'No access to npm' });
  });

  test('a finished draft that waits to be looked at, and a question goes before it', () => {
    const finished = card({ kind: 'result', title: 'Your January plan', restsOn: [] });
    expect(tile({ finished, count: 1 })).toMatchObject({ state: 'draft', title: 'Your January plan', isPlain: true });
    expect(tile({ finished: card({ kind: 'result', title: 'Price table', restsOn: ['p1'] }) })).toMatchObject({ state: 'draft', isPlain: false });
    expect(tile({ finished, cards: [card({})], count: 2 }).state).toBe('asks');
  });

  test('a new draft only where an answer to its own question is in it', () => {
    const its = { places: [place({})], made: [made({ restsOn: ['p1'] })] };
    expect(tile(its)).toMatchObject({ state: 'draft', title: 'Landing page' });
    expect(tile({ ...its, id: 'ledger' })).toMatchObject({ state: 'rest', title: '' });
    // Answered after the draft was finished: it cannot be in it.
    expect(tile({ ...its, places: [place({ at: 2000 })] })).toMatchObject({ state: 'rest', title: '' });
    // Looked at already: nothing new.
    expect(tile({ ...its, made: [made({ restsOn: ['p1'], seen: true })] })).toMatchObject({ state: 'rest', title: 'Landing page' });
  });
});

describe('the row of Bots', () => {
  const rest = (id: string, name: string): BotTile => ({ id, name, isFeed: false, state: 'rest', title: '', waits: 0 });
  const asks = (id: string, name: string, waits = 1): BotTile => ({ id, name, isFeed: false, state: 'asks', title: `${name} wants to know`, waits });

  test('the open one counts its questions, another one says what it asks, and only the open one is yellow', () => {
    const { container } = render(<BotRow tiles={[asks('chief', 'Chief', 5), asks('support', 'Support')]} chosen="chief" panel="p" slim={false} isKnown onChoose={() => undefined} />);
    const [chief, support] = within(screen.getByRole('group', { name: 'Bots of this Feed' })).getAllByRole('button');
    expect(chief).toHaveAttribute('aria-pressed', 'true');
    expect(chief).toHaveTextContent('5 questions for you');
    expect(chief).not.toHaveTextContent('Chief wants to know');
    expect(support).toHaveAttribute('aria-pressed', 'false');
    expect(support).toHaveTextContent('Asks: Support wants to know');
    expect(support).toHaveTextContent('Asks you');
    const yellow = container.querySelectorAll('[data-yellow]');
    expect(yellow).toHaveLength(1);
    expect(chief).toContainElement(yellow[0] as HTMLElement);
  });

  test('a press opens a Bot, also with the keyboard', async () => {
    const onChoose = vi.fn();
    render(<BotRow tiles={[asks('chief', 'Chief'), rest('notes', 'Notes')]} chosen="chief" panel="p" slim={false} isKnown onChoose={onChoose} />);
    await userEvent.click(screen.getByRole('button', { name: /^Notes/ }));
    screen.getByRole('button', { name: /^Chief/ }).focus();
    await userEvent.keyboard('{Enter}');
    expect(onChoose.mock.calls).toEqual([['notes'], ['chief']]);
  });

  test('nine Bots all stand there', () => {
    const nine = Array.from({ length: 9 }, (_, i) => rest(`b${i}`, `Bot ${i}`));
    const { container } = render(<BotRow tiles={nine} chosen="b0" panel="p" slim={false} isKnown onChoose={() => undefined} />);
    expect(screen.getAllByRole('button')).toHaveLength(9);
    expect(container.querySelector('[data-many]')).not.toBeNull();
  });

  test('on a small place a Bot at rest says that it has no questions, but not before the cards were read', () => {
    const six = [asks('b0', 'Bot 0'), ...Array.from({ length: 5 }, (_, i) => rest(`b${i + 1}`, `Bot ${i + 1}`))];
    const row6 = (isKnown: boolean): ReactNode => <BotRow tiles={six} chosen="b0" panel="p" slim={false} isKnown={isKnown} onChoose={() => undefined} />;
    const { rerender } = render(row6(true));
    expect(screen.getAllByText('No questions')).toHaveLength(5);
    expect(screen.getByRole('button', { name: /^Bot 0/ })).toHaveTextContent('Asks you');
    rerender(row6(false));
    expect(screen.queryByText('No questions')).toBeNull();
  });

  test('from six Bots on the panel begins with who asks and how many questions wait', () => {
    const six = [asks('b0', 'Bot 0', 4), ...Array.from({ length: 5 }, (_, i) => rest(`b${i + 1}`, `Bot ${i + 1}`))];
    const { container, rerender } = render(<Whose tiles={six} chosen="b0" />);
    expect(container).toHaveTextContent('Bot 04 questions for you');
    rerender(<Whose tiles={six.slice(0, 5)} chosen="b0" />);
    expect(container).toHaveTextContent('');
    expect(container.querySelector('[data-feed-lead]')).toBeNull();
  });
});

const held = (ui: ReactNode): ReactNode => <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>;
const row = (over: Partial<TrailRow> = {}): TrailRow => ({ key: 'a1', question: 'How is it installed?', value: 'npm', onPress: () => undefined, ...over });
const all = (over: Partial<MadeOfProps> = {}): MadeOfProps => ({
  feed: feed(), made: [], ready: [], places: [], running: [], answers: [], known: [], ahead: [], bot: 'Chief', onAll: () => undefined, onOpen: () => undefined, onReady: () => undefined, onFolder: () => undefined, ...over,
});

describe('what was made from the answers', () => {
  test('finished things first, then drafts: one that failed last, a new one before one that was looked at', () => {
    const list = [made({ id: 'failed', state: 'not_finished', at: 9000 }), made({ id: 'seen', seen: true, at: 8000 }), made({ id: 'new', kind: 'text', at: 1000 }), made({ id: 'writing', state: 'writing' })];
    expect(itemsOf([ready()], list).map((x) => x.key)).toEqual(['c9.0.0', 'new', 'seen', 'failed']);
  });

  test('nothing made yet is said only when the list was read', async () => {
    const { rerender } = render(held(<MadeOf {...all()} />));
    expect(screen.getByText('Nothing made yet')).toBeInTheDocument();
    const onAll = vi.fn();
    rerender(held(<MadeOf {...all({ made: undefined, unread: true, onAll })} />));
    expect(screen.queryByText('Nothing made yet')).toBeNull();
    expect(screen.getByText("What was made can't be read right now")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(onAll).toHaveBeenCalledOnce();
  });

  test('where answers were given and nothing was made of them, those stand there with what became of each', async () => {
    const onPress = vi.fn();
    render(held(<MadeOf {...all({ known: [row({ state: { tone: 'on', label: 'Done' }, onPress })], ahead: [{ id: 'c2', title: 'Where do the docs begin?' }] })} />));
    expect(screen.queryByText('Nothing made yet')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Your last answers' })).toBeInTheDocument();
    expect(screen.getByText('How is it installed?')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();
    expect(screen.getByText('Where do the docs begin?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /npm/ }));
    expect(onPress).toHaveBeenCalledOnce();
  });

  test('a draft that failed says why and can be looked at', async () => {
    const onOpen = vi.fn();
    render(held(<MadeOf {...all({ made: [made({ state: 'not_finished', why: 'The model stopped half way' })], onOpen })} />));
    expect(screen.getByText('The model stopped half way')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Look at it' }));
    expect(onOpen).toHaveBeenCalledWith('m1');
  });

  test('the folder and everything made are one press away', async () => {
    const onFolder = vi.fn(), onAll = vi.fn();
    render(held(<MadeOf {...all({ feed: feed({ folder: '/home/user/my-cli' }), made: [made({ state: 'not_finished' }), made({ id: 'm2', state: 'not_finished' })], onFolder, onAll })} />));
    await userEvent.click(screen.getByRole('button', { name: 'In /home/user/my-cli' }));
    await userEvent.click(screen.getByRole('button', { name: 'See all 2' }));
    expect(onFolder).toHaveBeenCalledOnce();
    expect(onAll).toHaveBeenCalledOnce();
  });
});

describe('the answer and what became of it', () => {
  const cause = (over: Partial<MadeOfProps>): HTMLElement | null => {
    const { container, unmount } = render(<MadeLine {...all(over)} />);
    const found = container.querySelector<HTMLElement>('[data-feed-cause]');
    const copy = found?.cloneNode(true) as HTMLElement | undefined;
    unmount();
    return copy ?? null;
  };

  test('a finished thing says which answer it comes from', () => {
    expect(cause({ ready: [ready()] })).toHaveTextContent('You: npmThe page has its install line');
  });

  test('an answer given after the draft is not said to be in it', () => {
    const list = [made({ restsOn: ['p1'] })];
    expect(cause({ made: list, places: [place({})] })?.textContent).toMatch(/^You: npmIn “Landing page” since /);
    expect(cause({ made: list, places: [place({ at: 2000 })] })).toHaveTextContent('Not in “Landing page” yet');
    expect(cause({ made: [made({ restsOn: ['p1'], stale: true })], places: [place({})] })).toHaveTextContent('Not in “Landing page” yet');
  });

  test('the answer of a moment ago goes first while something is written with it', () => {
    const running = [{ kind: 'draft' as const, title: 'Price table', made: 'm2', since: 1 }];
    expect(cause({ made: [made({})], running, answers: [row({ value: 'Three plans' })] })).toHaveTextContent('You: Three plans“Price table” is being written with it');
  });

  test('on a phone the last answer stands there while nothing was made, and nothing without one', () => {
    const { container, rerender } = render(<MadeLine {...all({ known: [row({ state: { tone: 'on', label: 'Done' } })] })} />);
    expect(container.querySelector('[data-feed-told]')).toHaveTextContent('You: npmHow is it installed?Done');
    rerender(<MadeLine {...all()} />);
    expect(container.querySelector('[data-feed-told]')).toBeNull();
  });

  test('without an answer in it nothing is claimed', () => {
    expect(cause({ made: [made({})], places: [place({})] })).toBeNull();
  });
});

describe('a made page in the dark', () => {
  const page = '<!doctype html><html><head><style>:root{color-scheme:light dark}body{background:#fff}@media (prefers-color-scheme: dark){body{background:#111}}</style></head><body><h1>my-cli</h1></body></html>';
  const drawn = (isDark: boolean): string => decodeURIComponent(pictureOfPage(page, { w: 400, h: 300, wide: 800, window: 600, isDark }));

  test('a page says itself whether it has a dark form', () => {
    expect(hasDarkForm(page)).toBe(true);
    expect(hasDarkForm('<meta name="color-scheme" content="light dark">')).toBe(false);
    expect(hasDarkForm('<style>body{background:#fff}</style>')).toBe(false);
  });

  test('its picture follows the choice in the Hub, not the one of the device', () => {
    expect(drawn(true)).toContain('@media (min-width:0px)');
    expect(drawn(true)).toContain('color-scheme:dark');
    expect(drawn(false)).toContain('@media (max-width:0px)');
    expect(drawn(false)).toContain('color-scheme:light');
    expect(drawn(true)).not.toContain('prefers-color-scheme');
  });
});
