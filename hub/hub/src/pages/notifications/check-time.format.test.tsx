// Vitest: the held reply's "Checked at" time is written by the kit's one time formatter (formatTime: the Hub language,
// "—" for a time that does not read), not by a page-local toLocaleTimeString. The kit formatter is wrapped here so its
// output is recognisable on the page.
import { renderPage, screen, userEvent } from '@app/testing';
import { resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, readChanges, writeChanges } from '@core/change-store';
import kit from '@kit/strings.en.json';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { formatTime as realFormatTime } from '@kit/format';
import type * as KitMod from '@kit';
import { resetDraftsForTests } from './abuse';
import { NOTICE_PLAIN, resetAbuseFixtures } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const seen = vi.hoisted(() => [] as unknown[]);
vi.mock('@kit', async (orig) => {
  const real = await orig<typeof KitMod>();
  return { ...real, formatTime: (d: Date | string | number) => { seen.push(d); return `kit:${real.formatTime(d)}`; } };
});

/** The instant the check runs at (only Date is faked: the page's timers run as they do). */
const CHECKED = Date.UTC(2026, 10, 24, 7, 41, 0);
afterEach(() => { vi.useRealTimers(); });

const T = { timeout: 10000 };
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

beforeEach(() => {
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  seen.length = 0;
  resetAttempts();
  resetChanges();
  resetDraftsForTests();
  resetAbuseFixtures();
});

it('Check again writes its time through the kit formatTime', async () => {
  await renderPage(page, { state: 'notice-reply-unknown', path: `/notifications/notices?sel=${NOTICE_PLAIN}` });
  await userEvent.type(await screen.findByRole('textbox', { name: strings['an.reply.label'] }, T), 'Fixed.');
  await userEvent.click(screen.getByRole('button', { name: strings['an.reply.send'] }));
  await screen.findByText(strings['an.held.known'], undefined, T);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(CHECKED);
  await userEvent.click(screen.getByRole('button', { name: kit['outcome.pending.check'] }));
  const shown = realFormatTime(CHECKED);
  expect(shown).not.toBe('—');
  expect(await screen.findByText(new RegExp(`^Checked at kit:${esc(shown)}\\. `), undefined, T)).toBeInTheDocument();
  expect(seen).toContain(CHECKED);
});
