// drawn: which buttons, words and thing a finished card shows in each state is put together only on the page
// What the Bot made, on the page: each state of a finished card and of the line over it, laid out as the engine's field sheet says it
// (sample/laid/fixtures.ts); the question back; the sign-in the Bot needs; and a card that is settled while somebody has it before them.
import { cryptIdleForTests } from '@core/cryptStore';
import { answers, reply, type FixtureRequest } from '@core';
import { render, renderPage, screen, userEvent, within } from '@app/testing';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { dropDecks, keyOut } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { BotLine } from './parts/BotLine';
import { routes } from './routes';
import { forgetTried } from './tried';
import type { Say } from './work';

beforeEach(() => { dropDecks(); resetFixtureServer(); forgetTried(); });
afterEach(async () => { dropDecks(); resetFixtureServer(); forgetTried(); await cryptIdleForTests(); });

const SOON = { timeout: 15_000 };
const now = (): HTMLElement => document.querySelector<HTMLElement>('[data-now]')!;
const title = (): string => now().getAttribute('aria-label') ?? '';
const line = (): string => document.querySelector('[data-feed-line]')?.textContent ?? '';
const names = (): string[] => within(now()).getAllByRole('button').map((x) => x.textContent);
const part = (req: FixtureRequest, n: number): string => decodeURIComponent(req.path.split('/')[n] ?? '');
type Body = Record<string, unknown>;

async function open(state: string) {
  const sent: Body[] = [];
  const r = await renderPage(page, {
    state, path: '/feed', rules: [reply(routes.answer, (req) => {
      sent.push(req.body as Body);
      return answers.ok(engineOf(state)!.answer(engineOf(state)!.feeds[0]!.wire.id, part(req, 4), keyOut(part(req, 4))!, req.body as Body));
    })],
  });
  await expect.poll(() => document.querySelector('[data-now] [data-feed-card]') !== null, SOON).toBe(true);
  return { ...r, sent };
}

test.each([
  // What can be looked at has "Look at it" in place of "Done".
  ['outPage', 'page', ['The demo is at the top now', 'Everything else moved one place down.'], ['Look at it', 'Looks good', 'Change it', 'In my words', 'Next']],
  ['outPicture', 'picture', ['The badge is ready'], ['Look at it', 'Looks good', 'Change it', 'In my words', 'Next']],
  ['outText', 'text', ['The release is packed', '+ deploy starts twice as fast'], ['Look at it', 'Looks good', 'Change it', 'In my words', 'Next']],
  ['outChanged', 'page', ['This file has changed again since.'], ['Look at it', 'Looks good', 'Change it', 'In my words', 'Next']],
  // Nothing to show, a file that is gone, an address that does not answer: a smaller card, and nothing in place of the thing.
  ['outNothing', null, ['Done', 'The tests run every night now'], ['Looks good', 'Change it', 'In my words', 'Next']],
  ['outGone', null, ['Done', 'The demo is at the top now'], ['Looks good', 'Change it', 'In my words', 'Next']],
  ['outNoAnswer', null, ['Done', 'Its address does not answer yet.'], ['Looks good', 'Change it', 'In my words', 'Next']],
  ['outNotDone', null, ['Not done yet', 'I have no access to the place where your addresses are.', 'Where did you buy this web address?'], ['Not needed', 'Later', 'Tell Chief']],
  ['outSaid', null, ['Answered', 'I looked at the 22 issues of December and'], ['Open the chat', 'Good', 'In my words', 'Next']],
])('%s: what it shows, and what can be pressed', async (state, real, words, buttons) => {
  await open(state);
  await expect.poll(() => now().querySelector('[data-real]')?.getAttribute('data-real') ?? null, SOON).toBe(real);
  await expect.poll(names, SOON).toEqual(buttons);
  for (const x of words) await expect.poll(() => now().textContent, SOON).toContain(x);
  expect(now().querySelector('[data-feed-art]')).toBeNull();
  if (!words.includes('Done')) expect(now()).not.toHaveTextContent('Done');
  // Never a name of the wire.
  expect(document.querySelector('[data-feed-run]')).not.toHaveTextContent(/c51|msg_|place_|turn_|a1b2|not_done/);
  // The card says it, so the line does not: it names whose question waits, here or behind this card.
  expect(line()).toBe('Chief is waiting for your answer.');
}, 20_000);

test.each([
  ['outPage', 'Where it is: index.html, in the folder Chief works in'],
  ['outText', 'Where it is: changes.md, in the folder Chief works in'],
  // Nothing was named, the file is gone, or it has an address.
  ['outNothing', null], ['outGone', null], ['outLink', null], ['outSaid', null],
])('%s: where the thing of the Bot lies, and no button that would move it', async (state, where) => {
  await open(state);
  await expect.poll(() => now().querySelector('[data-feed-where]')?.textContent ?? null, SOON).toBe(where);
  expect(now().querySelector('[data-feed-put]')).toBeNull();
}, 20_000);

test('an address nobody has tried opens in a tab of its own, and never stands in a frame', async () => {
  await open('outLink');
  expect(within(now()).getByRole('link', { name: /^Open the page/ })).toHaveAttribute('href', 'https://example.computers.hoody.com/shop');
  expect(now().querySelector('iframe')).toBeNull();
}, 20_000);

test('three results on one card: the first is large, the others are quiet lines, and a press on one makes that the large one', async () => {
  const { sent } = await open('outThree');
  const others = (): string[] => [...now().querySelectorAll('[data-feed-others] button')].map((x) => x.textContent!);
  const large = (): string | null => now().querySelector('[data-feed-question]')!.textContent;
  expect([large(), others()]).toEqual(['The demo is at the top now', ['The badge is ready', 'The page has no address of its own yet']]);
  expect(now().querySelector('[data-feed-others]')).toHaveTextContent('Not done yet');
  await userEvent.click(within(now()).getByRole('button', { name: 'The badge is ready' }));
  expect([large(), others()]).toEqual(['The badge is ready', ['The demo is at the top now', 'The page has no address of its own yet']]);
  await expect.poll(() => now().querySelector('[data-real="picture"] img'), SOON).not.toBeNull();
  // One's own words are about the one that is large, and go to the Bot with its number.
  await userEvent.click(within(now()).getByRole('button', { name: 'In my words' }));
  await userEvent.type(within(now()).getByRole('textbox', { name: 'What should be different?' }), 'bigger{Enter}');
  await expect.poll(() => sent.length, SOON).toBe(1);
  expect(sent[0]).toMatchObject({ kind: 'not_for_me', choice: '8', reason: 'bigger' });
}, 20_000);

test('"Change it" asks what should be different, and names the result with the words', async () => {
  const { sent } = await open('outPage');
  await userEvent.click(within(now()).getByRole('button', { name: 'Change it' }));
  await userEvent.type(within(now()).getByRole('textbox', { name: 'What should be different?' }), 'calmer');
  expect(sent).toEqual([]);
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => sent.length, SOON).toBe(1);
  expect(sent[0]).toMatchObject({ kind: 'not_for_me', choice: '7', reason: 'calmer' });
  expect(sent[0]).not.toHaveProperty('instead');
}, 20_000);

test('"Look at it" shows it whole, with the two answers of its card', async () => {
  const { sent } = await open('outPage');
  await userEvent.click(within(now()).getByRole('button', { name: 'Look at it' }));
  const sheet = await screen.findByRole('dialog');
  // The page is a picture of itself, so no frame has it: only the one that asks how high it is, where anything is laid out.
  await expect.poll(() => sheet.querySelector('[data-feed-whole] [data-feed-page]') !== null, SOON).toBe(true);
  expect(sheet.querySelector('iframe:not([data-feed-measure])')).toBeNull();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Looks good' }));
  await expect.poll(() => sent.map((x) => x.kind), SOON).toEqual(['good']);
  await expect.poll(line, SOON).toMatch(/^Noted/);
}, 20_000);

test('gone past, a finished card is not left for later: it still says "Done"', async () => {
  const { sent } = await open('outNothing');
  await userEvent.click(within(now()).getByRole('button', { name: 'Next' }));
  await expect.poll(() => sent.map((x) => x.kind), SOON).toEqual(['skip']);
  await userEvent.keyboard('{ArrowUp}');
  await expect.poll(title, SOON).toBe('The tests run every night now');
  expect(now()).toHaveTextContent('Done');
  expect(now()).not.toHaveTextContent('Left for later');
}, 20_000);

test('not done: what one writes there is what the Bot needs', async () => {
  const { sent } = await open('outNotDone');
  // The field is there from the start, and nothing goes out empty.
  expect(within(now()).getByRole('button', { name: 'Tell Chief' })).toBeDisabled();
  await userEvent.type(within(now()).getByRole('textbox', { name: 'Where did you buy this web address?' }), 'Hetzner');
  await userEvent.click(within(now()).getByRole('button', { name: 'Tell Chief' }));
  await expect.poll(() => sent[0], SOON).toMatchObject({ kind: 'not_for_me', choice: '9', reason: 'Hetzner' });
  await expect.poll(line, SOON).toMatch(/^Sent to Chief|^Nothing/);
}, 20_000);

test('the question back is an ordinary card, from the Bot, and says which answer it is about', async () => {
  const { sent } = await open('outAsks');
  expect(now().querySelector('[data-feed-card]')).toHaveAttribute('data-feed-card', 'question');
  for (const x of ['Chief', 'Asks back', 'Which address is yours?', 'I found two with this name.', 'About your answer “my-cli.dev”']) expect(now()).toHaveTextContent(x);
  await userEvent.click(within(now()).getByRole('button', { name: 'mycli.dev' }));
  await expect.poll(() => sent[0], SOON).toMatchObject({ kind: 'choice', choice: 'b' });
}, 20_000);

const MEANWHILE = 'Meanwhile Chief is working on your last answer.';
test('where no open card stands on the screen, the line says how far the Bot is with it', () => {
  const says = (say: Say, isMeanwhile = false): string => {
    const r = render(
      <BotLine
        bot="Chief" standing={null} yes={null} say={say} isMeanwhile={isMeanwhile} asker="" isOlder={false} onTheWay={1} answer=""
        onUndo={() => {}} onUnwish={() => {}} onChat={undefined} onAddBot={() => {}} onCard={() => undefined}
        signIn={{ wasThere: () => false, onOpen: () => {}, onAgain: () => {}, isBusy: false }}
      />,
    );
    const words = r.container.textContent;
    r.unmount();
    return words;
  };
  const ago = (s: number): Say => ({ is: 'working', since: Date.now() - s * 1000 });
  expect([ago(20), ago(190), { is: 'helps' } as const].map((x) => says(x))).toEqual(['Chief is working on it.', 'Chief is still working on it.', 'Chief replied, a helper is still at it.']);
  expect([ago(20), ago(190), { is: 'helps' } as const].map((x) => says(x, true))).toEqual([MEANWHILE, MEANWHILE, MEANWHILE]);
});

test.each([
  ['outWorks', MEANWHILE], ['outStill', MEANWHILE], ['outHelps', MEANWHILE],
  ['outStopped', 'No answer from Chief.Open the chat'], ['outLimit', 'Chief has reached its limit.Open the chat'], ['outFailed', 'Chief could not finish. The chat says why.Open the chat'],
  ['noCardFell', 'No card fitted your last answer.'], ['noCardNothing', 'Nothing more to ask about your last answer.'], ['noCardFailed', 'No card came of your last answer this time.'],
])('%s: one line, and no red box', async (state, words) => {
  await open(state);
  await expect.poll(line, SOON).toBe(words);
  expect(document.querySelectorAll('[data-feed-line]')).toHaveLength(1);
  expect(screen.queryByRole('alert')).toBeNull();
}, 20_000);

test('the Bot needs a sign-in: the answer is kept, one button leads there, and afterwards it is sent again', async () => {
  const { router } = await open('outSignedOut');
  await expect.poll(line, SOON).toBe('Chief needs a sign-in. Your answer is kept.Sign in');
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await expect.poll(() => router.state.location.href, SOON).toMatch(/^\/bots.*chief/);
  router.history.back();
  // A visit to the sign-in proves no sign-in: the way there stays.
  await expect.poll(line, SOON).toBe('Chief needs a sign-in. Your answer is kept.Send againSign in');
  await userEvent.click(screen.getByRole('button', { name: 'Send again' }));
  await expect.poll(line, SOON).toBe('Sent to Chief. The result comes here as a card.');
}, 60_000);

test('the next card is coming: its place names the answer it goes on from, from the press on', async () => {
  await open('coming');
  await userEvent.click(within(now()).getByRole('button', { name: 'The dark one' }));
  await expect.poll(() => now().hasAttribute('data-feed-end'), SOON).toBe(true);
  const all: string[] = [];
  for (let i = 0; i < 12; i++) {
    all.push(now().textContent);
    await new Promise((r) => { setTimeout(r, 150); });
  }
  // Also after the agent has taken the answer, and never without it in between.
  expect(new Set(all)).toEqual(new Set(['The next card is coming.It goes on from your answer “The dark one”.']));
}, 20_000);

test('a card says which answer it goes on from, and which one the Bot would take', async () => {
  await open('goesOn');
  expect(now()).toHaveTextContent('After your answer “The demo”');
  expect(within(now()).getAllByRole('button').map((x) => /Chief would take this/.test(x.textContent))).toEqual([false, true, false, false, false]);
}, 20_000);

// ── settled while somebody has it before them ────────────────────────────────────

const PAGE = 'Your page is up. What should visitors see first?';
const NEXT = 'Two first lines for it. Which one sounds like you?';
/** The Bot has its answer from the chat: the agent puts the card away. */
const answerInChat = (): void => {
  const engine = engineOf('chief')!;
  const f = engine.feeds[0]!;
  const card = f.cards.find((c) => c.title === title())!;
  Object.assign(card, { state: 'withdrawn', from: 'bot' });
  f.gone.push({ id: card.id, revision: f.wire.revision + 1 });
  engine.patch(f.wire.id, {});
};

test('put away while it is on the screen: it says so, and the next one comes by itself', async () => {
  await open('chief');
  expect(title()).toBe(PAGE);
  answerInChat();
  await expect.poll(() => now().textContent, SOON).toContain('Put away. It needs no answer now.');
  await expect.poll(title, SOON).toBe(NEXT);
}, 20_000);

test('put away while somebody writes: nothing moves, and what they wrote stays to be read', async () => {
  await open('chief');
  await userEvent.click(within(now()).getByRole('button', { name: 'In my words' }));
  await userEvent.type(within(now()).getByRole('textbox', { name: 'In your words' }), 'A film of 10 seconds');
  answerInChat();
  await expect.poll(() => now().textContent, SOON).toContain('Put away.');
  await new Promise((r) => { setTimeout(r, 2500); });
  expect(title()).toBe(PAGE);
  expect(now()).toHaveTextContent('A film of 10 secondsNot sent');
}, 20_000);

test('answered on another device: the page goes on to the first card of the agent, without a word', async () => {
  await open('chief');
  const engine = engineOf('chief')!;
  const f = engine.feeds[0]!;
  engine.answer(f.wire.id, f.cards.find((c) => c.title === PAGE)!.id, 'elsewhere', { kind: 'choice', choice: 'a' });
  await expect.poll(title, SOON).toBe(NEXT);
}, 20_000);
