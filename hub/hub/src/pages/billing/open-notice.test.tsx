// Vitest: the announcement band. Shown with its one sentence while its switch is on, absent when off; on the page it is
// the first band of the Plans view, a status (never an alert), with no button in it.
import { render, renderPage, screen, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import { utcMoment } from './logic';
import { LISTINGS_OPEN_NOTICE } from './open-notice';
import { OpenNotice } from './parts/OpenNotice';
import strings from './strings.en.json';

const t = ((k: keyof typeof strings, v?: Record<string, string>) => strings[k].replace(/\{\{(\w+)\}\}/g, (_, n: string) => v?.[n] ?? '')) as never;
const SENTENCE = 'Demand is very high and server stock is running low. New servers are added as fast as we can.';

describe('the listings announcement', () => {
  it('says the one sentence, with no date in it', () => {
    expect(strings['band.lowStock']).toBe(SENTENCE);
    expect(strings['band.lowStock']).not.toMatch(/\{\{|\d{4}|UTC/);
    // The hold banner's deadline uses the same date style (no weekday, no day-month order of its own).
    expect(utcMoment('2026-12-01T00:00:00Z')).toBe('Dec 1, 2026 UTC');
  });

  it('on: the sentence in a status band, no alert, no button', () => {
    render(<OpenNotice t={t} show />);
    const band = screen.getByRole('status');
    expect(band).toHaveTextContent(SENTENCE);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(within(band).queryByRole('button')).toBeNull();
    expect(within(band).queryByRole('link')).toBeNull();
  });

  it('off: nothing is drawn', () => {
    const { container } = render(<OpenNotice t={t} show={false} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('the page shows it once, first in the banner, while the switch is on, and not at all while it is off', async () => {
    await renderPage(page, { path: '/billing' });
    await screen.findByRole('heading', { name: strings.title }, { timeout: 20000 });
    const all = () => document.querySelectorAll('[data-band="listings-open"]');
    if (!LISTINGS_OPEN_NOTICE) {
      expect(all()).toHaveLength(0);
      return;
    }
    await waitFor(() => expect(all()).toHaveLength(1), { timeout: 20000 });
    expect(all()[0]).toHaveTextContent(SENTENCE);
    expect(all()[0]!.previousElementSibling).toBeNull();
  });
});
