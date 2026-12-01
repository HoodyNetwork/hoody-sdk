// Vitest: the "where" cell of Sign-in sessions and of Security history shows the country as its flag
// (`198.51.100.7 · 🇩🇪`), never the bare code: the Hub's flag face draws it on every system (kit/base.css). The terminal
// draws the code (countryFlag.term.ts; its goldens keep `· DE`). A row with no country keeps History's no-country words.
import { renderPage, screen, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const SLOW = { timeout: 10000 };

describe('account: the where cell shows the country flag', () => {
  it('sessions: the German session reads "198.51.100.7 · 🇩🇪", and no cell ends in a bare code', async () => {
    await renderPage(page);
    const t = await screen.findByRole('table', { name: strings['s.title'] }, SLOW);
    expect((await within(t).findAllByText('198.51.100.7 · 🇩🇪', undefined, SLOW)).length).toBeGreaterThan(0);
    expect(within(t).getAllByText('192.0.2.12 · 🇮🇳').length).toBeGreaterThan(0);
    expect(within(t).queryAllByText(/ · [A-Z]{2}$/)).toEqual([]);
  });

  it('history: the same address and flag, and the no-country words where there is none', async () => {
    await renderPage(page, { path: '/account?history=all' });
    const t = await screen.findByRole('table', { name: strings['h.title'] }, SLOW);
    expect((await within(t).findAllByText('198.51.100.7 · 🇩🇪', undefined, SLOW)).length).toBeGreaterThan(0);
    expect(within(t).queryAllByText(/ · [A-Z]{2}$/)).toEqual([]);
    expect(within(t).getAllByText(new RegExp(` · ${strings['h.noCountry']}$`)).length).toBeGreaterThan(0);
  });
});
