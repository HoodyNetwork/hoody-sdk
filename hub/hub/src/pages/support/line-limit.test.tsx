// Vitest: the one-line limit (BODY_MAX_LINE, 2,000 code points) in both boxes, measured on the text the API would
// store. A 2,000 line sends and a 2,001 line is refused with its own words and nothing sent; a line that NFC brings
// under the limit (decomposed accents) sends, one that stays over it does not. A message that cleans to nothing
// (only zero-width marks) is empty: Send is off with the message named as the field still needed.
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, readChanges, writeChanges } from '@core/change-store';
import { beforeEach, describe, expect, it } from 'vitest';
import { T_OPEN, requestLog } from './fixtures';
import { putPrefill, resetPrefillForTests } from './links';
import { BODY_MAX_LINE } from './logic';
import page from './page';
import strings from './strings.en.json';

const SLOW = { timeout: 15000 };
/** `n` accented letters, each written as e + COMBINING ACUTE (two code points; one after NFC). */
const decomposed = (n: number) => 'é'.repeat(n);
const sends = (route: 'reply' | 'create') => requestLog.filter((r) => r.route === route).length;

beforeEach(() => {
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  resetPrefillForTests();
  requestLog.length = 0;
});

async function reply(text: string) {
  await renderPage(page, { path: `/support?sel=${String(T_OPEN.id)}` });
  const box = await screen.findByRole('textbox', { name: strings['reply.label'] }, SLOW);
  await userEvent.click(box);
  await userEvent.paste(text);
  return screen.getByRole('button', { name: strings['action.send'] });
}

async function create(body: string) {
  const r = await renderPage(page, { path: '/support' });
  putPrefill({ category: 'billing', subject: 'One long line', body });
  await act(async () => {
    await r.router.navigate({ href: '/support?new=1' } as never);
  });
  await screen.findByRole('textbox', { name: strings['new.subject'] }, SLOW);
  return screen.getByRole('button', { name: strings['action.sendTicket'] });
}

describe('Support reply box: one line of at most 2,000 code points', () => {
  it.each([
    ['2,000 letters', 'x'.repeat(BODY_MAX_LINE)],
    ['1,100 decomposed accents (2,200 code points, 1,100 stored)', decomposed(1100)],
  ])('%s: sends', { timeout: 60000 }, async (_, text) => {
    const send = await reply(text);
    expect(screen.queryByText(strings['text.lineTooLong'])).toBeNull();
    await waitFor(() => expect(send).toBeEnabled(), SLOW);
    await userEvent.click(send);
    await waitFor(() => expect(sends('reply')).toBe(1), SLOW);
  });

  it.each([
    ['2,001 letters', 'x'.repeat(BODY_MAX_LINE + 1)],
    ['2,001 decomposed accents (2,001 stored)', decomposed(BODY_MAX_LINE + 1)],
  ])('%s: refused with its words, nothing sent', { timeout: 60000 }, async (_, text) => {
    const send = await reply(text);
    expect(await screen.findByText(strings['text.lineTooLong'], undefined, SLOW)).toBeInTheDocument();
    expect(send).toBeDisabled();
    await userEvent.click(send).catch(() => undefined);
    expect(sends('reply')).toBe(0);
  });
});

describe('Support New ticket message: one line of at most 2,000 code points', () => {
  it.each([
    ['2,000 letters', 'x'.repeat(BODY_MAX_LINE)],
    ['1,100 decomposed accents', decomposed(1100)],
  ])('%s: sends', { timeout: 60000 }, async (_, text) => {
    const send = await create(text);
    expect(screen.queryByText(strings['text.lineTooLong'])).toBeNull();
    await waitFor(() => expect(send).toBeEnabled(), SLOW);
    await userEvent.click(send);
    await waitFor(() => expect(sends('create')).toBe(1), SLOW);
  });

  it('2,001 letters: refused with its words, nothing sent', { timeout: 60000 }, async () => {
    const send = await create('x'.repeat(BODY_MAX_LINE + 1));
    expect(await screen.findByText(strings['text.lineTooLong'], undefined, SLOW)).toBeInTheDocument();
    expect(send).toBeDisabled();
    await userEvent.click(send).catch(() => undefined);
    expect(sends('create')).toBe(0);
  });
});

describe('both boxes: a message that cleans to nothing is empty', () => {
  const blank = '\u200b'.repeat(BODY_MAX_LINE + 1);
  it('the reply box: pressing Send asks for the message and sends nothing', { timeout: 60000 }, async () => {
    const send = await reply(blank);
    expect(screen.queryByText(strings['text.lineTooLong'])).toBeNull();
    await userEvent.click(send);
    expect(await screen.findByText(strings['new.need.message'], undefined, SLOW)).toBeInTheDocument();
    expect(sends('reply')).toBe(0);
  });
  it('New ticket: pressing Send ticket asks for the message and sends nothing', { timeout: 60000 }, async () => {
    const send = await create(blank);
    expect(screen.queryByText(strings['text.lineTooLong'])).toBeNull();
    await userEvent.click(send);
    expect((await screen.findAllByText(strings['new.need.message'], undefined, SLOW)).length).toBeGreaterThan(0);
    expect(sends('create')).toBe(0);
  });
});
