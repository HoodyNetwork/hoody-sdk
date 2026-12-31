// Vitest: a link that opens Explain (?sheet=explain). It waits for the lines, then shows what would be sent, for the opened
// line or for the whole view, and sends nothing by itself.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import strings from './strings.en.json';

const { default: page } = await import('./page');

describe('a link to Explain', () => {
  afterEach(cleanup);

  it.each([
    ['an opened line', '/logs?src=everything&sel=k300&sheet=explain'],
    ['the whole view', '/logs?src=everything&sheet=explain'],
  ])('%s: the window opens with the text, and nothing is sent', async (_, path) => {
    await renderPage(page, { path });
    expect(await screen.findByRole('dialog', { name: strings['explain.title'] }, { timeout: 20_000 })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: strings['explain.ask'] }, { timeout: 10_000 })).toBeInTheDocument();
    expect(screen.queryByText(strings['explain.asking'])).toBeNull();
    expect(screen.queryByText(strings['explain.answer.done'])).toBeNull();
  }, 40_000);
});
