// drawn: a whole walk through the running page, its line, its cards and the ways out of it, press by press
// The running Feed as somebody uses it, on the told sample: a card, its answers, the one line about the Bot, Undo, going on, and
// the tabs and the menu. Nothing is laid out here, so a card is at its place at once; how it scrolls is measured in a
// browser.
import { cryptIdleForTests } from '@core/cryptStore';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import { modelName } from './models';
import page from './page';

/** An answer waits 4 s, and the Bot of the sample needs up to 8 s for it. */
const SLOW = { timeout: 25_000 };
beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(async () => { dropDecks(); resetFixtureServer(); await cryptIdleForTests(); });

const PAGE = 'Your page is up. What should visitors see first?';
const NEXT = 'Two first lines for it. Which one sounds like you?';
const now = (): HTMLElement => document.querySelector<HTMLElement>('[data-now]')!;
const title = (): string => now().getAttribute('aria-label') ?? '';
const line = (): string => document.querySelector('[data-feed-line]')?.textContent ?? '';
const press = async (name: string | RegExp): Promise<void> => { await userEvent.click(within(now()).getByRole('button', { name })); };
/** On to the next card: "Later" on one that comes back, "Next" on one that does not; on a finished thing it says that it stays so. */
const goOn = async (): Promise<void> => {
  const comesBack = now().querySelector('[data-feed-card="question"]') !== null;
  await press(comesBack ? 'Later' : /^Next(, leave it as it is)?$/);
};
const start = async (): Promise<ReturnType<typeof renderPage>> => {
  const r = await renderPage(page, { state: 'chief', path: '/feed' });
  await expect.poll(() => document.querySelector('[data-now]') !== null && title(), SLOW).toBe(PAGE);
  return r;
};
/** What the Bot was told the day before, in one message, and nothing since. */
const BEFORE = [{ state: 'answered', items: [{ value: 'A small picture' }, { value: 'Every night' }, { value: 'All versions, in one place' }] }];
interface Sent { state: string; reply: number; items: { question: string; value: string }[] }
/** What the agent says about its Bot now. */
const work = (): { state: string; waiting: unknown[]; sent: Sent[] } => (engineOf('chief')!.list() as { feeds: { work: ReturnType<typeof work> }[] }).feeds[0]!.work;

test('one line for all of it: sent, working on it, answered; and never a second place on the page', async () => {
  await start();
  expect(line()).toBe('Chief is waiting for your answer.');
  const first = now();
  await press('The demo');
  expect(first.querySelector('[data-picked]')).toHaveTextContent('The demo');
  expect(line()).toBe('Sent to Chief. The result comes here as a card.Undo');
  await expect.poll(title, SLOW).toBe(NEXT);
  const said: string[] = [];
  await expect.poll(() => { if (said.at(-1) !== line()) said.push(line()); return line(); }, SLOW).toMatch(/^Done/);
  // The next card is on the screen by then, so the line says that this goes on beside it.
  expect(said).toEqual(['Sent to Chief. The result comes here as a card.Undo', 'Sent to Chief. The result comes here as a card.', 'Chief is working on your last answer.', 'Done: The demo is at the top now.Show it']);
  expect(document.querySelectorAll('[data-feed-line]')).toHaveLength(1);
  expect(first).not.toHaveTextContent(/Sent to|working on|Done/);
}, 30_000);

test('"Done" leads to its card, which comes right behind the one on the screen; there the line does not repeat it', async () => {
  await start();
  await press('The demo');
  await expect.poll(line, SLOW).toMatch(/^Done/);
  expect(title()).toBe(NEXT);
  expect(now().nextElementSibling?.getAttribute('aria-label')).toBe('The demo is at the top now.');
  await userEvent.click(screen.getByRole('button', { name: 'Show it' }));
  await expect.poll(title, SLOW).toBe('The demo is at the top now.');
  // The question that was left for it is not put off, and "Done" is not said once more.
  expect(line()).not.toMatch(/^What you skipped/);
  await expect.poll(() => { expect(line()).not.toMatch(/^Done/); return line(); }, SLOW).toBe('Chief has a question for you behind this card.');
}, 30_000);

test('a question that arrives between showing and pressing: "Show it" opens the card it named, and the question is said after it', async () => {
  await start();
  await press('The demo');
  await expect.poll(line, SLOW).toMatch(/^Done/);
  const engine = engineOf('chief')!;
  const feed = engine.feeds[0]!;
  const told = feed.told!;
  const back = told.by.different('The demo', { file: '', text: '' });
  engine['ended'](feed, told, told.dispatch.knew([{ item: { id: 'asked', what: 'decided', question: 'What next?', value: 'The demo', before: '' }, work: null, back }], Date.now()));
  engine.bump(feed);
  // The page has the question by now, and the line still names the finished thing.
  await expect.poll(() => [...document.querySelectorAll('[data-feed-stop]')].map((x) => x.getAttribute('aria-label')), { timeout: 5000 }).toContain(back.title);
  expect(line()).toBe('Done: The demo is at the top now.Show it');
  await userEvent.click(screen.getByRole('button', { name: 'Show it' }));
  await expect.poll(title, SLOW).toBe('The demo is at the top now.');
  await expect.poll(line, SLOW).toBe(`Chief asks: ${back.title}Show it`);
}, 30_000);

test('an answer that was only good to know: "Chief answered" leads into the chat, at that line', async () => {
  const { router } = await start();
  for (let i = 0; i < 14 && !title().startsWith('Three changes wait'); i++) await goOn();
  expect(title()).toBe('Three changes wait since November. Make them 1.5.0?');
  await press('Wait for the docs');
  await expect.poll(line, SLOW).toMatch(/^Chief answered/);
  const { reply } = work().sent[0]!;
  await userEvent.click(screen.getByRole('button', { name: 'Open the chat' }));
  await expect.poll(() => router.state.location.href, SLOW).toMatch(/^\/bots\?sel=.*chief.*/);
  expect(router.state.location.href).toContain(`line=${reply}`);
}, 30_000);

test('Undo in the line: the card is there again, open, and the Bot never hears of it', async () => {
  await start();
  await press('The price');
  await expect.poll(title, SLOW).toBe(NEXT);
  await userEvent.click(screen.getByRole('button', { name: 'Undo: The price' }));
  await expect.poll(title, SLOW).toBe(PAGE);
  expect(within(now()).getByRole('button', { name: 'The price' })).toBeEnabled();
  await new Promise((r) => { setTimeout(r, 9500); });
  expect(work()).toMatchObject({ state: 'idle', waiting: [], sent: BEFORE });
  expect(line()).toBe('Chief is waiting for your answer.');
}, 40_000);

test('one’s own words: Enter sends them as they are, Undo gives them back to the field', async () => {
  await start();
  await press('In my words');
  await userEvent.type(within(now()).getByRole('textbox', { name: 'In your words' }), 'A film of 10 seconds{Enter}');
  await expect.poll(title, SLOW).toBe(NEXT);
  await userEvent.click(screen.getByRole('button', { name: 'Undo: A film of 10 seconds' }));
  await expect.poll(() => within(now()).queryByRole('textbox', { name: 'In your words' }), SLOW).toHaveValue('A film of 10 seconds');
}, 30_000);

test.each([
  [/^Node 22/, 'So Node 22 it is. Should the tool say so by itself when it meets an older one?'],
  [/^Node 20/, 'If Node 20 is right: how long do you want to keep it?'],
])('the fourth card, answered with %s, brings a card of its own, the third in line', async (name, brings) => {
  await start();
  for (let i = 0; i < 3; i++) await goOn();
  expect(title()).toMatch(/^The README says Node 20/);
  await userEvent.click(within(now()).getByRole('button', { name }));
  const all = (): string[] => [...document.querySelectorAll('[data-feed-stop]')].map((x) => x.getAttribute('aria-label')!);
  await expect.poll(() => all().slice(4, 8), SLOW).toContain(brings);
}, 30_000);

test('whoever only goes on sees another card each time, finished things among them, and one that was left for later says so', async () => {
  await start();
  const seen: string[] = [];
  const again: string[] = [];
  const done: string[] = [];
  for (let i = 0; i < 32; i++) {
    await expect.poll(() => now().hasAttribute('data-feed-end'), SLOW).toBe(false);
    seen.push(title());
    if (now().textContent.includes('You left this for later')) again.push(title());
    if (now().querySelector('[data-feed-card="outcome"]')) done.push(title());
    expect(document.querySelector('[data-feed-run]')).not.toHaveTextContent('Nothing new right now.');
    await goOn();
  }
  expect(new Set(seen).size).toBe(31);
  expect(again).toEqual([PAGE]);
  expect(done).toEqual(['The picture for the browser tab is drawn.', 'The tests ran last night. All 41 passed.', 'The page with all versions is up.']);
}, 60_000);

test('a finished card says which answer it came of, and the line names it while it is still to come', async () => {
  await start();
  const said: string[] = [];
  for (let i = 0; i < 8 && title() !== 'The picture for the browser tab is drawn.'; i++) {
    await goOn();
    // For a moment it says what "Later" means.
    await expect.poll(line, SLOW).not.toMatch(/^What you skipped comes back|^You find it under Made/);
    said.push(line());
  }
  expect(said).toContain('Done: The picture for the browser tab is drawn.Show it');
  expect(line()).toBe('Chief has a question for you behind this card.');
  expect(now()).toHaveTextContent('After your answer “A small picture”');
  await expect.poll(() => now().querySelector('[data-real="picture"] img'), SLOW).not.toBeNull();
}, 60_000);

test('Later is no answer:the Bot hears nothing, and the card still takes one when one comes back', async () => {
  await start();
  await goOn();
  await expect.poll(line, SLOW).toBe('What you skipped comes back after some other cards.');
  await expect.poll(title, SLOW).toBe(NEXT);
  await userEvent.keyboard('{ArrowUp}');
  await expect.poll(title, SLOW).toBe(PAGE);
  expect(now()).toHaveTextContent('Left for later');
  expect(work()).toMatchObject({ waiting: [], sent: BEFORE });
  await press('The demo');
  await expect.poll(() => work().sent[0]?.items.map((i) => i.value), SLOW).toEqual(['The demo']);
}, 30_000);

test('no key answers a card, and what goes to others is only written here: it needs a yes in the chat', async () => {
  await start();
  await goOn();
  await goOn();
  await userEvent.keyboard('1234 ');
  expect(now().querySelector('[data-picked]')).toBeNull();
  await press('Good idea, do it');
  await expect.poll(line, SLOW).toMatch(/^Done: The reply is written\. Nobody has it yet\./);
  await userEvent.click(screen.getByRole('button', { name: 'Show it' }));
  await expect.poll(title, SLOW).toBe('The reply is written. Nobody has it yet.');
  expect(now()).toHaveTextContent('Sending it to the 17 needs your yes in the chat.');
}, 40_000);

test('the page has no tabs of its own: Map is a button that opens at the side, stays pressed, and has the keyboard again after it', async () => {
  await start();
  expect(document.querySelectorAll('[data-feed-run] [role="tablist"]')).toHaveLength(0);
  const map = () => screen.getByRole('button', { name: 'Map', hidden: true });
  expect(map()).toHaveAttribute('aria-pressed', 'false');
  await userEvent.click(map());
  expect(await screen.findByRole('dialog', { name: 'Map' }, SLOW)).toBeVisible();
  expect(map()).toHaveAttribute('aria-pressed', 'true');
  await userEvent.keyboard('{Escape}');
  await expect.poll(() => screen.queryByRole('dialog'), SLOW).toBeNull();
  expect(map()).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => document.activeElement, SLOW).toBe(map());
}, 30_000);

test('Map and New Feed stand above the card, everything else is in More', async () => {
  await start();
  for (const name of ['Map', /^New Feed/]) expect(screen.getByRole('button', { name })).toBeVisible();
  for (const word of ['Made', 'Learned', 'Improve', 'Skip']) expect(screen.queryByRole('button', { name: word })).toBeNull();
  expect(document.querySelector('[data-feed-run]')).not.toHaveTextContent(/\d+ of \d+ decided/);
  await userEvent.click(screen.getByRole('button', { name: 'More' }));
  expect((await screen.findAllByRole('menuitem')).map((x) => x.textContent)).toEqual(['Open the chat with Chief', 'Earlier cards', 'Improve this Feed', 'Learned', expect.stringMatching(/^Model: /), expect.stringMatching(/^Goal of this Feed: /), expect.stringMatching(/^Folder: /), 'Settings', 'Rename this Feed', 'Start this Feed over', 'Pause', 'New Feed: choose what it is about', expect.stringMatching(/^Delete this Feed(…|\.\.\.)$/)]);
}, 30_000);

test('three quick answers: the line says what is on its way in total, and gives the last one back', async () => {
  await start();
  for (const name of ['The demo', 'One command. Your app is online.', 'Good idea']) {
    const was = title();
    await userEvent.click(within(now()).getByRole('button', { name: new RegExp(`^${name}`) }));
    await expect.poll(title, SLOW).not.toBe(was);
  }
  await expect.poll(line, SLOW).toBe('3 things on their wayUndo');
  await userEvent.click(screen.getByRole('button', { name: 'Undo: Good idea, do it' }));
  await expect.poll(line, SLOW).toMatch(/^2 things on their way/);
}, 30_000);

test('the Bot’s favourite is said in words, and only where it has one', async () => {
  await start();
  expect(document.querySelector('[data-now] [data-feed-takes]')).toBeNull();
  for (let i = 0; i < 3; i++) await goOn();
  expect(title()).toMatch(/^The README says Node 20/);
  const all = within(now()).getAllByRole('button', { name: /^Node 2/ });
  expect(all.map((x) => /Chief would take this/.test(x.textContent))).toEqual([true, false]);
}, 30_000);

test('a finished page stands on its card, and opens whole: never a drawing in its place', async () => {
  // Nothing is laid out in a test, and without a width there is no picture.
  const wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390);
  onTestFinished(() => { wide.mockRestore(); });
  await start();
  await press('The demo');
  await expect.poll(line, SLOW).toMatch(/^Done/);
  await userEvent.keyboard('{PageDown}');
  await expect.poll(title, SLOW).toBe('The demo is at the top now.');
  expect(title()).toBe('The demo is at the top now.');
  expect(now().querySelector('[data-real="page"]')).not.toBeNull();
  expect(now().querySelector('[data-feed-art]')).toBeNull();
  await userEvent.click(within(now()).getByRole('button', { name: 'Look at it' }));
  await expect.poll(() => document.querySelector('[role="dialog"] [data-feed-whole] img')?.getAttribute('src') ?? '', SLOW).toMatch(/^data:image\/svg\+xml;/);
}, 50_000);

// ── four points from a walk on a phone ───────────────────────────────────────────

test('from the big page one press leads into the chat itself, not to the view over it', async () => {
  const { router } = await start();
  await userEvent.click(screen.getByRole('button', { name: 'More' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Open the chat with Chief' }));
  await expect.poll(() => router.state.location.href, SLOW).toMatch(/^\/bots\?sel=.*chief/);
  expect(router.state.location.href).not.toContain('details=');
}, 30_000);

test('without a connection the last card stays, one line says so, and a press is kept at once', async () => {
  await renderPage(page, { state: 'offline', path: '/feed' });
  await expect.poll(line, SLOW).toBe('No connection. It goes on by itself.');
  const first = title();
  await userEvent.click(now().querySelector<HTMLElement>('[data-feed-answers] button')!);
  expect(line()).toBe('No connection. Your answer is kept here and goes out later.Undo');
  await expect.poll(title, SLOW).not.toBe(first);
  for (let i = 0; i < 12; i++) await userEvent.keyboard('{PageDown}');
  expect(now().querySelector('[data-feed-card]')).not.toBeNull();
  expect(document.querySelector('[data-feed-end]')).toBeNull();
  expect(line()).not.toMatch(/\b0\b/);
}, 40_000);

test('the free model has its name', () => {
  expect(modelName('hoody-ai/hoody-free')).toBe('Hoody Free');
});

test('used up: the line says it whole, with how many cards are still here', async () => {
  await renderPage(page, { state: 'usedUp', path: '/feed' });
  await expect.poll(line, SLOW).toMatch(/^Your AI service is used up until .* \d\u00a0cards are still here\.Choose a model$/);
}, 30_000);
