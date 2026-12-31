// Vitest: the location cell of Sign-in sessions and Security history shows the IP address beside the country flag and
// localized country name (never a dangling "·" before a flag and never a bare 2-letter code). The terminal draws the
// compact code (countryFlag.term.ts; its goldens keep `· DE`). A row with no country keeps History's no-country words.
import { renderPage, screen, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const SLOW = { timeout: 10000 };

describe('account: the location cell shows the country flag and name', () => {
  it('sessions: shows IP beside flag and country name, with no dangling separator dot or bare code', async () => {
    await renderPage(page, { path: '/account?section=sessions' });
    const t = await screen.findByRole('table', { name: strings['s.title'] }, SLOW);
    const deRow = (await within(t).findAllByText(/198\.51\.100\.7/, undefined, SLOW))[0]!.closest('tr') as HTMLElement;
    expect(deRow.textContent).toContain('198.51.100.7\u2002🇩🇪\u2002Germany');
    expect(deRow.textContent).not.toContain('· 🇩🇪');
    const inRow = within(t).getAllByText(/192\.0\.2\.12/)[0]!.closest('tr') as HTMLElement;
    expect(inRow).toHaveTextContent('🇮🇳');
    expect(inRow).toHaveTextContent('India');
    expect(within(t).queryAllByText(/ · [A-Z]{2}$/)).toEqual([]);
  });

  it('history: shows IP beside flag and country name, and the no-country words where there is none', async () => {
    await renderPage(page, { path: '/account?history=all&histpage=4' });
    const t = await screen.findByRole('table', { name: strings['h.title'] }, SLOW);
    const deRow = (await within(t).findAllByText(/198\.51\.100\.7/, undefined, SLOW))[0]!.closest('tr') as HTMLElement;
    expect(deRow.textContent).toContain('198.51.100.7\u2002🇩🇪\u2002Germany');
    expect(deRow.textContent).not.toContain('· 🇩🇪');
    expect(within(t).queryAllByText(/ · [A-Z]{2}$/)).toEqual([]);
    expect(within(t).getAllByText(new RegExp(strings['h.noCountry'])).length).toBeGreaterThan(0);
  });
});
