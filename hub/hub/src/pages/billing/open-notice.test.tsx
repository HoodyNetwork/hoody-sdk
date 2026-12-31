// Vitest: the announcement band. Shown with its one sentence while its switch is on, absent when off; on the page it is
// a status line in the Plans section (never an alert), with no button in it. The page is tested both with the switch
// forced on (so the band itself is always under test) and at the switch's current value.
import { render, renderPage, screen, waitFor, within } from '@app/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import lineup from './lineup/strings.en.json';
import page from './page';
import { utcMoment } from './logic';
import { LISTINGS_OPEN_NOTICE } from './open-notice';
import type * as OpenNoticeSwitch from './open-notice';
import { OpenNotice } from './parts/OpenNotice';
import strings from './strings.en.json';

// The switch as the page reads it: forced on or off by a test, otherwise its real value.
const forced = vi.hoisted(() => ({ on: null as boolean | null }));
vi.mock('./open-notice', async (importOriginal) => {
  const real = await importOriginal<typeof OpenNoticeSwitch>();
  return { get LISTINGS_OPEN_NOTICE() { return forced.on ?? real.LISTINGS_OPEN_NOTICE; } };
});
afterEach(() => { forced.on = null; });

const t = ((k: keyof typeof strings, v?: Record<string, string>) => strings[k].replace(/\{\{(\w+)\}\}/g, (_, n: string) => v?.[n] ?? '')) as never;
const SENTENCE = 'Server stock is low. We’re adding more machines to meet demand.';
const WAIT = { timeout: 20000 };

/** Open the Plans view and wait for its title. */
async function openPlans() {
  await renderPage(page, { path: '/billing?view=plans' });
  await screen.findByRole('button', { name: lineup.get.replace('{{name}}', 'Plus') }, WAIT);
}
const bands = () => document.querySelectorAll<HTMLElement>('[data-band="listings-open"]');

describe('the listings announcement', () => {
  it('says the one sentence, with no date in it', () => {
    expect(strings['band.lowStock']).toBe(SENTENCE);
    expect(strings['band.lowStock']).not.toMatch(/\{\{|\d{4}|UTC/);
    // The hold banner's deadline uses the same date style (no weekday, no day-month order of its own).
    expect(utcMoment('2026-12-01T00:00:00Z')).toBe('Dec 1, 2026 UTC');
  });

  it('on: the sentence in a status line, no alert, no button', () => {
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

  it('with the switch forced on, the Plans view draws the band once, in the Plans section, as a status with no button', async () => {
    forced.on = true;
    await openPlans();
    await waitFor(() => expect(bands()).toHaveLength(1), WAIT);
    const band = bands()[0]!;
    expect(band).toHaveTextContent(SENTENCE);
    expect(band).toHaveAttribute('role', 'status');
    // Read before anything that can be bought.
    expect(band).toAppearBefore(screen.getByRole('button', { name: lineup.get.replace('{{name}}', 'Plus') }));
    expect(within(band).queryByRole('button')).toBeNull();
    expect(within(band).queryByRole('link')).toBeNull();
  });

  it('with the switch forced off, the Plans view draws no band', async () => {
    forced.on = false;
    await openPlans();
    expect(bands()).toHaveLength(0);
  });

  it('at the switch\'s current value, the Plans view shows the band exactly when the switch is on', async () => {
    await openPlans();
    await waitFor(() => expect(bands()).toHaveLength(LISTINGS_OPEN_NOTICE ? 1 : 0), WAIT);
  });
});
