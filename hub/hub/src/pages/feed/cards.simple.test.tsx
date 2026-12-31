// drawn: which frame or picture stands in front, and how the paper lies in it, is known only to the drawn card
// Three cards for things on paper, as somebody uses them: a sheet with "Look at it" and "Looks good", a gap that an answer fills, and what
// the Bot is making while no card waits. The sample's states are in sample/cards/fixtures.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cryptIdleForTests } from '@core/cryptStore';
import { answers, reply, type FixtureRequest } from '@core';
import { Icon } from '@kit';
import { render, renderPage, screen, userEvent, within } from '@app/testing';
// eslint-disable-next-line no-restricted-imports -- a test harness for a part rendered without its page, not page code
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { changes, dropDecks, keyOut } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import { noteBare } from './measured';
import { openTyped, typedAbout, typedFor } from './own';
import page from './page';
import { cardOf, feedOf, workOf } from './parse';
import { OneCard } from './parts/OneCard';
import { closer, cutOf, isSheet, whole, wordsInGap, written } from './parts/paper';
import { routes } from './routes';
import { item, message } from './sample/laid/fixtures';
import { notice, priceList, signHoursFirst, signPricesFirst, slipHalfDone } from './sample/sheets/fixtures';
import { pageHtml } from './sample/things/fixtures';
import { forgetTried } from './tried';

/** How large each place is: nothing is laid out in a test. */
let size = { w: 0, h: 0 };
beforeEach(() => {
  size = { w: 390, h: 844 };
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => size.w);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => size.h);
  dropDecks();
  resetFixtureServer();
  forgetTried();
  // As once a first frame has said that styles count in it. How a sheet stands before that is in measured.simple.test.tsx.
  noteBare(false);
});
afterEach(async () => {
  vi.restoreAllMocks();
  dropDecks();
  resetFixtureServer();
  forgetTried();
  await cryptIdleForTests();
});

const SOON = { timeout: 15_000 };
type Body = Record<string, unknown>;
const now = (): HTMLElement => document.querySelector<HTMLElement>('[data-now]')!;
const title = (): string => now().getAttribute('aria-label') ?? '';
const line = (): string => document.querySelector('[data-feed-line]')?.textContent ?? '';
const names = (): string[] => within(now()).getAllByRole('button').map((x) => x.textContent);
const press = (name: string): Promise<void> => userEvent.click(within(now()).getByRole('button', { name }));
const part = (req: FixtureRequest, n: number): string => decodeURIComponent(req.path.split('/')[n] ?? '');
const feedIn = (state: string) => engineOf(state)!.feeds[0]!;
const framesAt = (place: number): Element[] => [...document.querySelectorAll(`[data-feed-stop="${place}"] [data-real] iframe`)];
/** What the page of the card at this place holds; for a sheet the one in front. */
const sheetAt = (place: number): string => (framesAt(place).find((x) => x.matches('[data-front]')) ?? framesAt(place)[0])?.getAttribute('srcdoc') ?? '';
const gapIn = (html: string): HTMLElement | null => new DOMParser().parseFromString(html, 'text/html').querySelector('mark');
const lies = (): string => (now().querySelector('[data-real] iframe')?.parentElement as HTMLElement | null)?.style.transform ?? '';
const wait = (ms: number): Promise<void> => new Promise((done) => { setTimeout(done, ms); });

/** `sent`: what went out for a card, `told`: about what is being made. */
async function open(state: string, isTaken = true) {
  const [sent, told]: [Body[], Body[]] = [[], []];
  const r = await renderPage(page, {
    state, path: '/feed', rules: [
      reply(routes.answer, (req) => {
        sent.push(req.body as Body);
        return isTaken ? answers.ok(engineOf(state)!.answer(feedIn(state).wire.id, part(req, 4), keyOut(part(req, 4))!, req.body as Body)) : answers.lost();
      }),
      reply(routes.tellMaking, (req) => {
        told.push(req.body as Body);
        return isTaken ? answers.ok({}) : answers.refused(400, 'bad_request');
      }),
    ],
  });
  await expect.poll(() => document.querySelector('[data-now] [data-feed-card], [data-now] [data-feed-waiting]') !== null, SOON).toBe(true);
  return { ...r, sent, told };
}

// ── 1. a sheet ───────────────────────────────────────────────────────────────────

describe('a sheet', () => {
  test('lies whole on its table, made smaller from outside, behind the same two walls', async () => {
    await open('cardLook');
    await expect.poll(() => sheetAt(0), SOON).toContain('Shared task lists');
    const frame = now().querySelector('[data-real] iframe')!;
    expect(frame).toHaveAttribute('sandbox', '');
    expect(frame.getAttribute('srcdoc')).toMatch(/^<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none';/);
    expect(frame.closest('[data-table]')!.getAttribute('style')).toContain('#cfcfca');
    const { scale, x, y } = whole(size);
    expect(lies()).toBe(`matrix(${[scale, 0, 0, scale, x, y].join()})`);
    expect([794 * scale, 1123 * scale, x, y].every((n, i) => n > 0 && n <= [390, 844, 390, 844][i]!)).toBe(true);
  }, 20_000);

  test('a phone shows the desktop page scaled into a picture, without a table or a visible frame', async () => {
    const other = pageHtml({ top: 'demo', line: 'One command.', install: ['npm'], copy: false, price: '9 €', demo: 'dark', words: '', look: 0 });
    expect([isSheet(signHoursFirst), isSheet(notice), isSheet(other), isSheet('<p>data-sheet</p>')]).toEqual([true, true, false, false]);
    await open('outPage');
    const picture = (): HTMLImageElement | null => now().querySelector<HTMLImageElement>('[data-real] img[data-feed-page]');
    await expect.poll(() => decodeURIComponent(picture()?.getAttribute('src') ?? ''), SOON).toContain('One command.');
    expect([now().querySelector('[data-table]'), now().querySelector('[data-real] iframe:not([data-feed-measure])')]).toEqual([null, null]);
    expect(picture()!.style.inlineSize).toBe('960px');
  }, 20_000);
});

// ── 2. "Look at it" ──────────────────────────────────────────────────────────────

test.each(['words', 'sheet'])('inspecting a version sends nothing until its answer is pressed via the %s', async (via) => {
  const { sent } = await open('chief');
  const question = 'Two first lines for it. Which one sounds like you?';
  const answer = 'From your laptop to the web.';
  const answersSent = () => sent.filter((x) => x.kind !== 'skip');
  const row = await screen.findByRole('article', { name: question }, SOON);
  await userEvent.click(within(row).getByText(question));
  await expect.poll(title, SOON).toBe(question);
  const picture = within(now()).getAllByRole('button', { name: 'Look at it' })[1]!;
  expect(picture).toHaveAccessibleDescription(/From your laptop to the web/);
  await userEvent.click(picture);
  const sheet = await screen.findByRole('dialog', { name: question }, SOON);
  const choose = within(sheet).getByRole('button', { name: answer });
  expect(answersSent()).toEqual([]);
  expect(now().querySelector('[data-picked]')).toBeNull();
  if (via === 'sheet') await userEvent.click(choose);
  else {
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => screen.queryByRole('dialog'), SOON).toBeNull();
    await userEvent.click(within(now()).getByRole('button', { name: /^From your laptop/ }));
  }
  await expect.poll(answersSent, SOON).toMatchObject([{ kind: 'choice', choice: 'b' }]);
});

test.each([['cardLook', 'Quick start or plans first?'], ['cardFilled', 'Your notice is complete.']])('%s: "Look at it" and the picture itself open it large, and nothing says "Done"', async (state, name) => {
  await open(state);
  await expect.poll(() => names()[0], SOON).toBe('Look at it');
  expect(now()).not.toHaveTextContent('Done');
  await expect.poll(() => sheetAt(0), SOON).not.toBe('');
  for (const at of [within(now()).getByRole('button', { name: 'Look at it' }), now().querySelector('[data-real]')!]) {
    await userEvent.click(at);
    const sheet = await screen.findByRole('dialog', { name });
    await expect.poll(() => sheet.querySelector('[data-feed-whole][data-sheet] iframe')?.getAttribute('srcdoc') ?? '', SOON).toContain('data-sheet');
    // As wide as its place.
    expect((sheet.querySelector('[data-feed-whole] iframe')!.parentElement as HTMLElement).style.transform).toBe(`matrix(${[390 / 794, 0, 0, 390 / 794, 0, 0].join()})`);
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => screen.queryByRole('dialog'), SOON).toBeNull();
  }
}, 30_000);

// ── 3. what a tap does ───────────────────────────────────────────────────────────

test('Look: an answer is marked at once and the next card comes; the changed sheet is a card of its own behind the one on the screen', async () => {
  const { sent } = await open('cards');
  expect(title()).toBe('Quick start or plans first?');
  await press('Plans first');
  expect(document.querySelector('[data-feed-stop="0"] [data-picked]')).toHaveTextContent('Plans first');
  await expect.poll(title, SOON).toBe('How long will API v1 work?');
  await expect.poll(() => document.querySelector('[data-feed-stop="2"]')?.getAttribute('aria-label'), { timeout: 20_000 }).toBe('Plans come first now.');
  // Nobody was moved for it.
  expect(title()).toBe('How long will API v1 work?');
  expect(sent).toMatchObject([{ kind: 'choice', choice: 'b' }]);
}, 40_000);

test('"Looks good" sends "good", and the next card comes', async () => {
  const { sent } = await open('cardChanged');
  expect(names()).toEqual(['Look at it', 'Looks good', 'Quick start first', 'In my words', 'Next, leave it as it is']);
  await press('Looks good');
  await expect.poll(() => sent.map((x) => x.kind), SOON).toEqual(['good']);
  await expect.poll(() => now().hasAttribute('data-feed-end'), SOON).toBe(true);
}, 20_000);

test('the other answer goes out with the number of the result, its words, and which answer holds instead', async () => {
  const { sent } = await open('cardChanged');
  await press('Quick start first');
  await expect.poll(() => sent, SOON).toMatchObject([{ kind: 'not_for_me', choice: '8', reason: 'Quick start first', instead: 'a' }]);
  // It is a button of the card, not somebody's own words: it stays, marked.
  expect(document.querySelector('[data-feed-stop="0"] [data-picked]')).toHaveTextContent('Quick start first');
}, 20_000);

test('in the large view as well: "Looks good", and the other answer or "Change it"', async () => {
  const { sent } = await open('cardChanged');
  await press('Look at it');
  const sheet = await screen.findByRole('dialog');
  expect(within(sheet).getByRole('button', { name: 'Looks good' })).toBeVisible();
  await userEvent.click(within(sheet).getByRole('button', { name: 'Quick start first' }));
  await expect.poll(() => sent, SOON).toMatchObject([{ kind: 'not_for_me', choice: '8', reason: 'Quick start first', instead: 'a' }]);
}, 20_000);

test('"Change it" in the large view opens the field on the card, and sends nothing', async () => {
  const { sent } = await open('cardFilled');
  await press('Look at it');
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Change it' }));
  await expect.poll(() => screen.queryByRole('dialog'), SOON).toBeNull();
  expect(within(now()).getByRole('textbox', { name: 'What should be different?' })).toBeVisible();
  expect(sent).toEqual([]);
}, 20_000);

test('"Change it": nothing goes out before the words do, and closed words are there again', async () => {
  const { sent } = await open('cardFilled');
  expect(names()).toEqual(['Look at it', 'Looks good', 'Change it', 'In my words', 'Next, leave it as it is']);
  await press('Change it');
  await userEvent.type(within(now()).getByRole('textbox', { name: 'What should be different?' }), 'Larger prices');
  await press('Cancel');
  expect([sent, names()[1]]).toEqual([[], 'Looks good']);
  await press('Change it');
  expect(within(now()).getByRole('textbox')).toHaveValue('Larger prices');
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => sent, SOON).toMatchObject([{ kind: 'not_for_me', choice: '9', reason: 'Larger prices' }]);
  expect(sent[0]).not.toHaveProperty('instead');
}, 20_000);

test('a cut explanation beyond the tip limit can be read in full and folded again', async () => {
  const body = 'Three people asked for one in December. '.repeat(6).trim();
  const card = cardOf({ id: 'c9', kind: 'question', state: 'waiting', title: 'Start with a landing page?', body, can: ['skip'] })!;
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.hasAttribute('data-feed-reason') ? size.h + 50 : size.h;
  });
  const nothing = (): void => undefined;
  render(<QueryClientProvider client={new QueryClient()}>
    <OneCard card={card} bot="Chief" noMark={false} given={undefined} gone={false} isBack={false} about="" made={undefined}
      off={false} isNear isHere opened={0} onStay={nothing} onPress={() => false} onNext={nothing} onIgnore={nothing} onLook={nothing} onChat={undefined} />
  </QueryClientProvider>);
  const more = screen.getByRole('button', { name: 'Show all' });
  const reason = document.getElementById(more.getAttribute('aria-controls')!)!;
  expect(more).toHaveAttribute('aria-expanded', 'false');
  await userEvent.click(more);
  expect(reason).toHaveAttribute('data-expanded');
  expect(reason.textContent).toBe(body);
  await userEvent.click(more);
  expect(reason).not.toHaveAttribute('data-expanded');
});

test('the words stay with their result, and are cleared only when they were taken', async () => {
  const outcome = (point: number, name: string): Body => ({ point, state: 'done', question: '', value: '', title: name, text: '', needs: '', link: '', link_answers: '', reply: 0, files: [], files_more: 0 });
  const card = cardOf({ id: 'c9', feed: 'f', bot: 'chief', kind: 'outcome', from: 'bot', state: 'waiting', title: 'One', can: ['good', 'not_for_me', 'skip'], choices: [], outcomes: [outcome(1, 'One'), outcome(2, 'Two')] })!;
  const post = vi.fn(() => false);
  const nothing = (): void => undefined;
  const client = new QueryClient();
  const at = (isTaken: boolean) => <QueryClientProvider client={client}><OneCard card={card} bot="Chief" noMark={false} given={undefined} gone={false} isBack={false} about="" made={undefined} off={false} isNear isHere opened={0} onStay={nothing} onPress={isTaken ? () => true : post} onNext={nothing} onIgnore={nothing} onLook={nothing} onChat={undefined} /></QueryClientProvider>;
  const { rerender } = render(at(false));
  const click = (name: string): Promise<void> => userEvent.click(screen.getByRole('button', { name }));
  await click('Change it');
  await userEvent.type(screen.getByRole('textbox'), 'About one');
  await click('Cancel');
  await click('Two');
  await click('Change it');
  expect(screen.getByRole('textbox')).toHaveValue('');
  await click('Cancel');
  await click('One');
  await click('Change it');
  await userEvent.keyboard('{Enter}');
  // Not taken: they are still in their field.
  expect(post).toHaveBeenCalledWith({ kind: 'not_for_me', choice: '1', reason: 'About one', value: 'About one' }, true);
  expect([screen.getByRole<HTMLTextAreaElement>('textbox').value, typedFor('c9'), typedAbout('c9')]).toEqual(['About one', 'About one', 1]);
  rerender(at(true));
  await click('Send these words');
  expect(typedFor('c9')).toBeNull();
  openTyped('c9', 1);
  expect(typedFor('c9')).toBe('');
}, 20_000);

test('what was only answered keeps "Good", and nothing on it can be kept or changed', async () => {
  await open('outSaid');
  expect(names()).toEqual(['Open the chat', 'Good', 'In my words', 'Next']);
}, 20_000);

test('Fill: the answer stands in the gap of the same card at once, before anybody has heard of it', async () => {
  await open('cardFill', false);
  const gaps = (): (string | undefined)[] => framesAt(0).map((x) => gapIn(x.getAttribute('srcdoc')!)?.textContent);
  // The sheet with each answer is loaded behind the open one, once that has come to rest.
  await expect.poll(gaps, SOON).toEqual(['?', '30 days', '3 months', 'Until May 31']);
  const [first, , months] = framesAt(0);
  expect(gapIn(sheetAt(0))).toHaveTextContent('?');
  await press('3 months');
  expect(gapIn(sheetAt(0))).toHaveTextContent('3 months');
  // The same frames: one that is put elsewhere would load anew.
  expect(framesAt(0).find((x) => x.matches('[data-front]'))).toBe(months);
  expect(first!.hasAttribute('data-front')).toBe(false);
}, 20_000);

test('Fill: then the finished thing comes as the next card', async () => {
  await open('cards');
  await press('Later');
  await press('Until May 31');
  await expect.poll(title, SOON).toBe('Your notice is complete.');
  expect(now()).toHaveTextContent('After your answer “Until May 31”');
  await expect.poll(() => gapIn(sheetAt(2))?.textContent, SOON).toBe('Until May 31');
}, 20_000);

test('Undo brings the question mark back', async () => {
  await open('cardFill');
  await press('3 months');
  await userEvent.click(await screen.findByRole('button', { name: 'Undo: 3 months' }));
  await expect.poll(title, SOON).toBe('How long will API v1 work?');
  await expect.poll(() => gapIn(sheetAt(0))?.textContent, SOON).toBe('?');
}, 20_000);

test('a long answer of one’s own leaves the question mark, and stands below', async () => {
  await open('cardFillLong');
  expect(within(now()).getByRole('textbox', { name: 'In your words' })).toHaveValue('For 90 days after the release of API v2.');
  await press('Send these words');
  const card = document.querySelector('[data-feed-stop="0"]')!;
  expect(card.querySelector('[data-picked]')).toHaveTextContent('For 90 days after the release of API v2.');
  expect(gapIn(sheetAt(0))).toHaveTextContent('?');
}, 20_000);

// ── 4. what the page writes on a sheet ───────────────────────────────────────────

describe('the gap', () => {
  test('is framed while it is open', () => {
    expect(gapIn(written(notice, {}))!.getAttribute('style')).toContain('outline');
  });
  test('takes an answer as text and never as a part of the page', () => {
    const mark = gapIn(written(notice, { answer: '<b>1</b>&amp;' }))!;
    expect([mark.textContent, mark.children.length]).toEqual(['<b>1</b>&amp;', 0]);
  });
  test.each([['1 y', 1], ['3 months', 4.2 / 8], ['Until May 31', 4.2 / 12]])('%s: on one line, as large as fits', (answer, zoom) => {
    const style = gapIn(written(notice, { answer }))!.getAttribute('style')!;
    expect(style).toContain('white-space:nowrap');
    expect(Number(/zoom:([\d.]+)/.exec(style)![1])).toBeCloseTo(zoom, 5);
  });
  test('14 characters fit, 15 do not, and a new line is a space', () => {
    expect(['x'.repeat(14), 'x'.repeat(15), '3\nmonths'].map(wordsInGap)).toEqual(['x'.repeat(14), '', '3 months']);
    expect(gapIn(written(notice, { answer: 'x'.repeat(15) }))!.textContent).toBe('?');
  });
  test('is only the one place with a question mark: with two, nothing is written', () => {
    const two = notice.replace('</body>', '<mark>?</mark></body>');
    expect(written(two, { answer: '3 months' })).not.toContain('3 months');
  });
});

// ── 5. the movement ──────────────────────────────────────────────────────────────

const matrix = ({ scale, x, y }: { scale: number; x: number; y: number }): string => `matrix(${[scale, 0, 0, scale, x, y].join()})`;
describe('the sheet comes closer to its gap', () => {
  test('in a narrow frame: whole at first, then closer, and only once', async () => {
    await open('cardFill');
    await expect.poll(lies, SOON).toBe(matrix(whole(size)));
    await wait(300);
    expect(lies()).toBe(matrix(whole(size)));
    await expect.poll(lies, SOON).toBe(matrix(closer(size, 0.827)));
    expect(now().querySelector('[data-comes]')).not.toBeNull();
    // Gone past and come back to.
    await press('Later');
    await userEvent.keyboard('{ArrowUp}');
    await expect.poll(title, SOON).toBe('How long will API v1 work?');
    expect(lies()).toBe(matrix(closer(size, 0.827)));
  }, 20_000);
  test('with reduced motion it is closer at once', async () => {
    const real = window.matchMedia.bind(window);
    vi.spyOn(window, 'matchMedia').mockImplementation((q) => (q.includes('prefers-reduced-motion') ? { ...real(q), matches: true, addEventListener: () => undefined, removeEventListener: () => undefined } : real(q)));
    await open('cardFill');
    const all = new Set<string>();
    for (let i = 0; i < 20; i++) {
      if (lies()) all.add(lies());
      await wait(20);
    }
    expect([...all]).toEqual([matrix(closer(size, 0.827))]);
    expect(now().querySelector('[data-comes]')).toBeNull();
  }, 20_000);
  test.each([['cardFill', 1800], ['cardLook', 390]])('%s at %i: without a narrow frame or a gap that was measured it stays whole', async (state, w) => {
    size = { w, h: 844 };
    await open(state);
    await expect.poll(lies, SOON).toBe(matrix(whole(size)));
    await wait(900);
    expect(lies()).toBe(matrix(whole(size)));
  }, 20_000);
  test('87 percent as wide as the frame, with the gap in its middle as far as the paper goes', () => {
    const frame = { w: 318, h: 228 };
    const middle = closer(frame, 0.5);
    expect(middle.scale * 794).toBeCloseTo(0.87 * 318, 5);
    expect(middle.y + 0.5 * 1123 * middle.scale).toBeCloseTo(114, 5);
    // Further down there is no paper left: its end stands at the end of the frame.
    const low = closer(frame, 0.827);
    expect(low.y + 1123 * low.scale).toBeCloseTo(228, 5);
  });
});

describe('how a sheet and its card look', () => {
  const css = readFileSync(join(import.meta.dirname, 'parts/Run.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const window1 = (): HTMLElement => now().querySelector<HTMLElement>('[data-table]')!;

  test.each(['cardChanged', 'cardFilled'])('%s: "Looks good" is filled, as under the opened thing, and nothing beside it is', async (state) => {
    await open(state);
    const filled = [...now().querySelectorAll('[data-variant="primary"]')].map((x) => x.textContent);
    expect(filled).toEqual(['Looks good']);
    expect(within(now()).getByRole('button', { name: 'Next, leave it as it is' })).not.toHaveAttribute('data-variant', 'primary');
  });
  test('a question has no answer that is filled', async () => {
    await open('cardLook');
    expect(now().querySelector('[data-variant="primary"]')).toBeNull();
  });
  test('the sign for "large" stands before the words "Look at it"', async () => {
    await open('cardLook');
    const look = within(now()).getByRole('button', { name: 'Look at it' });
    render(<Icon name="maximize" />);
    expect(look.firstElementChild?.innerHTML).toBe([...document.querySelectorAll('svg')].at(-1)!.innerHTML);
    expect(look).toHaveTextContent(/^Look at it$/);
  });
  test('In my words keeps its pen on a narrow phone', async () => {
    size = { w: 360, h: 780 };
    await open('cardLook');
    const own = within(now()).getByRole('button', { name: 'In my words' });
    render(<Icon name="pen" />);
    expect(own.querySelector('svg')?.innerHTML).toBe([...document.querySelectorAll('svg')].at(-1)!.innerHTML);
  });
  test('on a low phone the table of a whole sheet is at least 150 high, and 200 while nothing waits', async () => {
    const low = /@container feedcards \(\(400px <= height < 560px\) and \(width < 760px\)\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    expect(low).toMatch(/\.main > \.real\[data-sheet\] \{\s*min-block-size: 150px;/);
    expect(low).toMatch(/\.card\[data-feed-waiting\] \.main > \.real\[data-sheet\] \{\s*min-block-size: 200px;/);
    await open('cardLook');
    await expect.poll(() => now().querySelector('[data-real][data-sheet]'), SOON).not.toBeNull();
  });
  test('a sheet that comes closer to its gap needs no higher table', async () => {
    await open('cardFill');
    await expect.poll(lies, SOON).not.toBe('');
    expect(now().querySelector('[data-real][data-sheet]')).toBeNull();
  });
  test('where the frame cuts the paper there is a shadow, and none on a whole sheet', async () => {
    size = { w: 318, h: 228 };
    await open('cardFill');
    await expect.poll(lies, SOON).toBe(matrix(whole(size)));
    expect(window1().dataset.cut).toBeUndefined();
    await expect.poll(() => window1().dataset.cut, SOON).toBe('above');
    expect(window1().style.getPropertyValue('--cut-side')).toBe(`${closer(size, 0.827).x}px`);
    expect(css).toMatch(/\.window\[data-table\]::after \{[^}]*block-size: var\(--sp-4\);/);
    expect(css).toMatch(/\.window\[data-cut~='above'\]::before,\s*\.window\[data-cut~='below'\]::after \{\s*opacity: 1;/);
  }, 20_000);
  test('above, below, both or neither', () => {
    const frame = { w: 318, h: 228 };
    expect([0.05, 0.5, 0.95].map((gap) => cutOf(frame, closer(frame, gap)))).toEqual(['below', 'above below', 'above']);
    expect(cutOf(frame, whole(frame))).toBe('');
  });
  test('the sheets of the sample share paper, ink and headline letters; each has a colour and a drawing of its own, the two start pages the same', () => {
    const drawing = (html: string): string => new DOMParser().parseFromString(html, 'text/html').querySelector('svg.art')!.innerHTML.replace(/\s+/g, ' ');
    const colours = (html: string): string[] => [...new Set(html.toLowerCase().match(/#[0-9a-f]{3,8}\b/g))].sort();
    const headline = (html: string): string => ['text-transform', 'letter-spacing', 'font-weight', 'line-height'].map((k) => new RegExp(`h1 \\{[^}]*${k}: ?([^;]+);`).exec(html)?.[1]?.replace(/^0\./, '.')).join();
    const sheets = [signHoursFirst, priceList, notice, slipHalfDone];
    const shared = colours(notice).filter((c) => sheets.every((html) => colours(html).includes(c)));
    expect(shared).toEqual(['#132039', '#ffcf51', '#fffaf0']);
    // The one colour no other sheet has.
    const own = sheets.map((html) => colours(html).filter((c) => sheets.every((x) => x === html || !colours(x).includes(c))));
    expect(own.map((x) => x.length)).toEqual([1, 1, 1, 1]);
    expect(new Set(sheets.map(drawing)).size).toBe(4);
    expect([colours(signPricesFirst), drawing(signPricesFirst)]).toEqual([colours(signHoursFirst), drawing(signHoursFirst)]);
    for (const html of [...sheets, signPricesFirst]) expect(headline(html)).toBe(headline(notice));
  });
});

// ── 6. while no card waits ───────────────────────────────────────────────────────

/** What is laid out in this state, to be changed as the agent would. */
const laidIn = (state: string): { making?: Body; ready?: readonly Body[] } => feedIn(state).told!.laid!;
const news = (state: string): void => engineOf(state)!.bump(feedIn(state));
/** A card of the Bot comes while what it makes is on the screen. */
const cardComes = (state: string): void => {
  const f = feedIn(state);
  engineOf(state)!.lay(f, { ...laidIn(state), isStill: true, card: { id: 'c70', kind: 'question', title: 'Which paper?', choices: [{ id: 'a', text: 'White', sub: '' }], can: ['choice', 'own', 'ignore', 'skip'] } });
};

describe('while no card waits', () => {
  test('the thing so far stands there, with pale lines and one button: no "Next", no "Ignore"', async () => {
    await open('cardWaitsFirst');
    expect(title()).toBe('Your summary so far.');
    expect(line()).toBe('Chief is making a summary of my-app 2.');
    expect(now()).toHaveTextContent('Something you want different? Say it now.');
    expect(names()).toEqual(['In my words']);
    expect(now()).not.toHaveTextContent('Ready so far');
    await expect.poll(() => sheetAt(0), SOON).toContain('data-line');
    expect(sheetAt(0)).toContain('@media (prefers-reduced-motion:no-preference){[data-line]{animation:');
  }, 20_000);

  test.each([[390, 3], [1800, 4]])('"Ready so far" at %i: %i small sheets, in the order of the agent', async (w, many) => {
    size = { w, h: 1000 };
    await open('cardWaits');
    const [one, two, three] = laidIn('cardWaits').ready!;
    Object.assign(laidIn('cardWaits'), { ready: [three, one, two, { ...one, name: 'Old sign', card: 'c40' }, { ...two, name: 'Old list', card: 'c41' }] });
    news('cardWaits');
    await expect.poll(() => within(now().querySelector<HTMLElement>('[data-feed-ready]')!).getAllByRole('button').map((x) => x.textContent), SOON).toEqual(['Notice', 'Start page', 'Plans', 'Old sign'].slice(0, many));
  }, 20_000);

  test('a small sheet opens it large, and only to look at', async () => {
    await open('cardWaits');
    await userEvent.click(await within(now()).findByRole('button', { name: 'Plans' }));
    const sheet = await screen.findByRole('dialog', { name: 'Plans' });
    await expect.poll(() => sheet.querySelector('[data-sheet] iframe')?.getAttribute('srcdoc') ?? '', SOON).toContain('Monthly prices');
    expect(within(sheet).queryByRole('button', { name: 'Looks good' })).toBeNull();
  }, 20_000);

  describe('another Bot is the first of the Feed than the one that works for it', () => {
    const another = (): void => { (feedIn('cardWaits').wire.bots as string[]).unshift('release-notes'); };
    /** The page has read the list of Feeds with the other Bot in front: that comes a moment after the cards. */
    const listIsRead = ({ queryClient }: Awaited<ReturnType<typeof open>>) => expect.poll(() => JSON.stringify(queryClient.getQueriesData({})), SOON).toContain('"bots":["release-notes"');
    test('a small sheet names the one that works', async () => {
      const r = await open('cardWaits');
      another();
      news('cardWaits');
      await userEvent.click(await within(now()).findByRole('button', { name: 'Plans' }));
      const sheet = await screen.findByRole('dialog', { name: 'Plans' });
      await listIsRead(r);
      expect(sheet).toHaveTextContent('Made by Chief');
    }, 20_000);
    test('behind the last card, too', async () => {
      const r = await open('cardWaits');
      another();
      const work = { state: 'idle', bot: 'chief', sends_at: null, trouble: '', waiting: [], on_the_way: 1, sent: [message('working', [item(7, 'working', 'Which paper?', 'White')])] };
      engineOf('cardWaits')!.lay(feedIn('cardWaits'), { ready: [], isStill: true, over: { work, working: [], no_card: null } });
      await expect.poll(() => now().textContent, SOON).toContain('still has something of yours.');
      await listIsRead(r);
      expect(now()).toHaveTextContent('Chief still has something of yours.');
    }, 20_000);
  });

  test('nothing to show yet, and something ready: the words and the small sheets, and no empty frame', async () => {
    await open('cardWaitsNoSheet');
    expect(title()).toBe('Your summary so far.');
    await within(now()).findByRole('button', { name: 'Notice' });
    expect(now().querySelectorAll('[data-real]:not([data-tile])')).toHaveLength(0);
  }, 20_000);

  test('neither of the two: what stood there before', async () => {
    await open('cardWaitsNoSheet');
    laidIn('cardWaitsNoSheet').ready = [];
    news('cardWaitsNoSheet');
    await expect.poll(() => now().querySelector('[data-feed-waiting]'), SOON).toBeNull();
    expect(now()).toHaveAttribute('data-feed-end');
  }, 20_000);

  test('a new card takes its place', async () => {
    await open('cardWaits');
    cardComes('cardWaits');
    await expect.poll(title, SOON).toBe('Which paper?');
    expect(document.querySelector('[data-feed-waiting]')).toBeNull();
  }, 20_000);

  test('but never while somebody writes there', async () => {
    const { told } = await open('cardWaits');
    await press('In my words');
    await userEvent.type(within(now()).getByRole('textbox', { name: 'What should be different?' }), 'In blue');
    cardComes('cardWaits');
    await wait(1500);
    expect(title()).toBe('Your summary so far.');
    expect(within(now()).getByRole('textbox')).toHaveValue('In blue');
    await press('Send these words');
    await expect.poll(title, SOON).toBe('Which paper?');
    expect(told).toEqual([{ point: 7, text: 'In blue' }]);
  }, 20_000);

  test('the words go to the Bot, and the line says so', async () => {
    const { told } = await open('cardWaits');
    await press('In my words');
    expect(names()).toEqual(['Cancel', 'Send these words']);
    await userEvent.type(within(now()).getByRole('textbox'), 'In blue{Enter}');
    await expect.poll(line, SOON).toBe('Sent to Chief. The result comes here as a card.');
    expect(told).toEqual([{ point: 7, text: 'In blue' }]);
    expect(names()).toContain('In my words');
    // The field is gone, and the keyboard is still on the card.
    expect(document.activeElement).toBe(now());
    await expect.poll(line, SOON).toBe('Chief is making a summary of my-app 2.');
  }, 20_000);

  test('words that did not go out stay in their field', async () => {
    await open('cardWaits', false);
    await press('In my words');
    await userEvent.type(within(now()).getByRole('textbox'), 'In blue{Enter}');
    await screen.findByRole('alert', undefined, SOON);
    expect(within(now()).getByRole('textbox')).toHaveValue('In blue');
    expect(line()).not.toMatch(/^Sent to Chief/);
  }, 20_000);

  test.each([
    ['another thing was begun', (): void => { laidIn('cardWaits').making = { ...laidIn('cardWaits').making, title: 'Your poster', what: 'a poster', point: 9 }; }, 'Chief is making a poster.'],
    ['that thing is finished', (): void => { laidIn('cardWaits').making = undefined; }, 'Chief has nothing to do.'],
  ])('they carry the number that stood there when they were begun, also when %s meanwhile', async (_, change, says) => {
    const { told } = await open('cardWaits');
    await press('In my words');
    await userEvent.type(within(now()).getByRole('textbox'), 'In');
    change();
    news('cardWaits');
    await expect.poll(line, SOON).toBe(says);
    // The card stays with what the words are about.
    expect(title()).toBe('Your summary so far.');
    await userEvent.type(within(now()).getByRole('textbox'), ' blue{Enter}');
    await expect.poll(() => told, SOON).toEqual([{ point: 7, text: 'In blue' }]);
  }, 20_000);

  test('some seconds later the finished thing comes as a card', async () => {
    await open('cards');
    await press('Later');
    await press('30 days');
    await expect.poll(title, SOON).toBe('Your notice is complete.');
    await press('Looks good');
    // First what is new. The question about the sign was left for later: it comes again, once.
    const asked: string[] = [];
    for (let i = 0; i < 6; i++) {
      const was = title();
      await expect.poll(() => title() !== was || title() === 'Your summary so far.' || within(now()).queryByRole('button', { name: 'Ignore' }) !== null, SOON).toBe(true);
      if (title() === 'Your summary so far.') break;
      if (within(now()).queryByRole('button', { name: 'Ignore' }) === null) continue;
      asked.push(title());
      await press('Ignore');
    }
    expect(asked).toEqual(['Which night should the backup run?', 'Send this reply?', 'Quick start or plans first?']);
    await expect.poll(title, SOON).toBe('Your summary so far.');
    await expect.poll(title, { timeout: 20_000 }).toBe('Your summary is ready.');
    await expect.poll(line, SOON).not.toContain('is making');
  }, 60_000);
});

// ── 7. a sheet that comes without its text ───────────────────────────────────────

describe('a sheet that is only named', () => {
  /** `reads`: the address of each read. `files`: what the agent has in place of the sample's own, null: it is gone. */
  let reads: string[] = [];
  let files = new Map<string, Body | null>();
  beforeEach(() => { reads = []; files = new Map(); });
  const answerOf = (state: string, at: string) => {
    reads.push(at);
    const file = files.has(at) ? files.get(at) : feedIn(state).told!.files.get(at);
    return file ? answers.ok(file) : answers.refused(404, 'file_gone');
  };
  const shown = async (state: string): Promise<void> => {
    await renderPage(page, { state, path: '/feed', rules: [
      reply(routes.file, (req) => answerOf(state, `${part(req, 6)}/${part(req, 7)}`)),
      reply(routes.making, (req) => answerOf(state, `making/${part(req, 4)}`)),
    ] });
    await expect.poll(() => document.querySelector('[data-now] [data-feed-card], [data-now] [data-feed-waiting]') !== null, SOON).toBe(true);
  };
  const page2 = (words: string, more: Body = {}): Body => ({ path: 'x.html', kind: 'page', encoding: 'utf-8', content: signHoursFirst.replace('Shared task lists', words), same: true, ...more });
  /** The question on the screen names another sheet from now on. */
  const names2 = (show: Body | null): void => {
    const card = feedIn('cardLook').cards[0]! as unknown as Body;
    card.show = show;
    news('cardLook');
  };
  const makes = (making: Body): void => {
    Object.assign(laidIn('cardWaits'), { making: { ...laidIn('cardWaits').making, ...making } });
    news('cardWaits');
  };

  test('only a missing number means that there is nothing to show: 0 is one', () => {
    const show = (raw: unknown) => cardOf({ id: 'c', feed: 'f', kind: 'question', state: 'waiting', title: 'x', can: [], show: raw })!.show;
    expect(show({ kind: 'page', sum: 's', point: 0, n: 0 })).toMatchObject({ kind: 'page', at: { sum: 's', point: 0, n: 0 } });
    expect([show({ kind: 'page', sum: 's' }), show({ kind: 'page', sum: 's', point: null, n: 0 }), show(null)].map((x) => x ?? null)).toEqual([null, null, null]);
    // With its text it is as before.
    expect(show({ kind: 'page', text: '<p>x</p>' })).toEqual({ kind: 'page', text: '<p>x</p>' });
  });

  test('a question reads it by its number, once, and shows it as if it had come along', async () => {
    await shown('cardLook');
    await expect.poll(() => sheetAt(0), SOON).toContain('Shared task lists');
    news('cardLook');
    await wait(1200);
    expect(reads.filter((x) => x === '0/0')).toEqual(['0/0']);
  }, 20_000);

  test('another sum: it is read again, and the one from before stays until then', async () => {
    await shown('cardLook');
    await expect.poll(() => sheetAt(0), SOON).toContain('Shared task lists');
    files.set('0/0', page2('Personal task lists'));
    const seen = new Set<string>();
    names2({ kind: 'page', sum: 'sum_sign_2', point: 0, n: 0 });
    await expect.poll(() => { seen.add(sheetAt(0)); return sheetAt(0); }, SOON).toContain('Personal task lists');
    expect(seen.has('')).toBe(false);
    expect(reads.filter((x) => x === '0/0')).toHaveLength(2);
  }, 20_000);

  test('one that is newer than its sum is shown, and nothing is said about that', async () => {
    files.set('0/0', page2('Even newer', { same: false }));
    await shown('cardLook');
    await expect.poll(() => sheetAt(0), SOON).toContain('Even newer');
    expect(now()).not.toHaveTextContent('This file has changed again since.');
  }, 20_000);

  test('one that cannot be read: no picture and no empty frame', async () => {
    files.set('0/0', null);
    await shown('cardLook');
    await expect.poll(() => reads.includes('0/0'), SOON).toBe(true);
    await expect.poll(() => now().querySelector('[data-real]'), SOON).toBeNull();
    expect(names()).toContain('Plans first');
  }, 20_000);

  test('a picture is one too: named by its number, or with the drawing itself', async () => {
    const drawing = '<svg xmlns="http://www.w3.org/2000/svg"><title>Bell</title></svg>';
    files.set('4/0', { path: 'bell.svg', kind: 'picture', encoding: 'utf-8', content: drawing, same: true });
    await shown('cardLook');
    const picture = (): string => decodeURIComponent(now().querySelector('[data-real="picture"] img')?.getAttribute('src') ?? '');
    names2({ kind: 'picture', sum: 'sum_bell', point: 4, n: 0 });
    await expect.poll(picture, SOON).toMatch(/^data:image\/svg/);
    expect(cardOf({ id: 'c', feed: 'f', kind: 'question', state: 'waiting', title: 'x', can: [], show: { kind: 'picture', text: drawing } })!.show).toEqual({ kind: 'picture', text: drawing });
  }, 20_000);

  test('what is being made is read by its number, and again only for another sum; the old one stays until the new one is there', async () => {
    await shown('cardWaits');
    await expect.poll(() => sheetAt(0), SOON).toContain('data-line');
    news('cardWaits');
    await wait(1200);
    expect(reads.filter((x) => x === 'making/7')).toHaveLength(1);
    files.set('making/7', page2('The slip goes on'));
    const seen = new Set<string>();
    makes({ show: { kind: 'page', sum: 'sum_slip_2' } });
    await expect.poll(() => { seen.add(sheetAt(0)); return sheetAt(0); }, SOON).toContain('The slip goes on');
    expect(seen.has('')).toBe(false);
    expect(reads.filter((x) => x === 'making/7')).toHaveLength(2);
  }, 20_000);

  test('for a while the agent names no sheet of it: the last one stays for as long as it is the same thing', async () => {
    await shown('cardWaits');
    await expect.poll(() => sheetAt(0), SOON).toContain('data-line');
    makes({ show: null });
    await wait(1500);
    expect(sheetAt(0)).toContain('data-line');
    makes({ show: null, point: 9, title: 'Your poster', what: 'a poster' });
    await expect.poll(title, SOON).toBe('Your poster so far.');
    // Nothing of the thing before stands on it.
    expect(now().querySelectorAll('[data-real]:not([data-tile])')).toHaveLength(0);
  }, 20_000);

  test('it cannot be read: the words alone, and no empty frame', async () => {
    files.set('making/7', null);
    await shown('cardWaits');
    await expect.poll(() => reads.includes('making/7'), SOON).toBe(true);
    await expect.poll(() => now().querySelectorAll('[data-real]:not([data-tile])').length, SOON).toBe(0);
    expect(title()).toBe('Your summary so far.');
  }, 20_000);
});

test('words about what is being made: a press again after a lost answer goes out with the same key, other words with another one', async () => {
  const keys: string[] = [];
  let isLost = true;
  const real = changes.tellMaking;
  const use: typeof real.use = () => {
    const m = real.use();
    return { ...m, run: (v) => { keys.push(v.key); return m.run(v); } };
  };
  Object.assign(changes, { tellMaking: { ...real, use } });
  onTestFinished(() => { Object.assign(changes, { tellMaking: real }); });
  await renderPage(page, { state: 'cardWaits', path: '/feed', rules: [reply(routes.tellMaking, () => (isLost ? answers.lost() : answers.ok({})))] });
  await expect.poll(() => document.querySelector('[data-now] [data-feed-waiting]') !== null, SOON).toBe(true);
  await press('In my words');
  await userEvent.type(within(now()).getByRole('textbox'), 'In blue{Enter}');
  await expect.poll(() => keys.length, SOON).toBe(1);
  await expect.poll(() => within(now()).getByRole('button', { name: 'Send these words' }).getAttribute('aria-disabled') !== 'true' && !document.querySelector('[data-now] [aria-busy="true"]'), SOON).toBe(true);
  await wait(500);
  expect(within(now()).getByRole('textbox')).toHaveValue('In blue');
  isLost = false;
  await press('Send these words');
  await expect.poll(() => keys.length, SOON).toBe(2);
  expect(keys[0]).not.toBe('');
  expect(keys[1]).toBe(keys[0]);
  await expect.poll(names, SOON).toContain('In my words');
  await press('In my words');
  await userEvent.type(within(now()).getByRole('textbox'), 'In red{Enter}');
  await expect.poll(() => keys.length, SOON).toBe(3);
  expect(keys[2]).not.toBe(keys[0]);
}, 30_000);

// ── 8. the fields ────────────────────────────────────────────────────────────────

describe('an agent without the new fields', () => {
  const FEED = { id: 'f', name: 'x', goal: '', folder: '', bots: [], settings: { models: {} }, state: 'running', created_at: null, revision: 1, counts: {} };
  const OUTCOME = { point: 7, state: 'done', title: 'It is done', files: [{ path: 'a.html', change: 'new', kind: 'page', bytes: 1, sum: 's' }] };
  const WORK = { state: 'idle', bot: 'chief', waiting: [], sent: [] };
  const show = (more: Body) => cardOf({ id: 'c', feed: 'f', kind: 'question', state: 'waiting', title: 'x', can: [], show: { kind: 'page', text: 'x', ...more } })!.show;

  test('nothing is filled in for it', () => {
    expect(feedOf(FEED)).not.toHaveProperty('ready');
    expect(workOf(WORK)).not.toHaveProperty('making');
    expect(cardOf({ id: 'c', feed: 'f', kind: 'outcome', state: 'waiting', title: 'x', can: [], outcomes: [OUTCOME] })!.outcomes![0]).not.toHaveProperty('other');
  });
  test('a gap that was not measured is none, and never one at 0', () => {
    expect([show({}), show({ gap: null }), show({ gap: 1.2 })].map((x) => x?.gap)).toEqual([undefined, undefined, undefined]);
    expect(show({ gap: 0.827 })?.gap).toBe(0.827);
  });
  test('the list of what is ready is taken as it comes; a row without its file is left out', () => {
    const row = (card: string, more: Body = {}): Body => ({ card, name: card, file: 0, ...OUTCOME, ...more });
    expect(feedOf({ ...FEED, ready: [row('b'), row('a'), row('c', { file: 3 }), row('b')] }).ready!.map((x) => x.card)).toEqual(['b', 'a', 'b']);
  });
  test('what is made without its number or its words is not shown', () => {
    const all = { title: 'Your slip', what: 'a slip', point: 7, show: null, can: ['own'] };
    expect(workOf({ ...WORK, making: all })!.making).toEqual(all);
    for (const less of [{ point: undefined }, { what: '' }, { title: '' }]) expect(workOf({ ...WORK, making: { ...all, ...less } })).not.toHaveProperty('making');
  });
  test('the place behind the last card says that the next one is coming', async () => {
    await open('coming');
    await press('The dark one');
    await expect.poll(() => now().hasAttribute('data-feed-end'), SOON).toBe(true);
    expect(now()).toHaveTextContent('The next card is coming');
    expect(document.querySelector('[data-feed-waiting]')).toBeNull();
  }, 20_000);
});
