// Vitest: the held send's check time ("Not found (checked at …)") is written by the kit's one time formatter
// (formatTime: the Hub language, "—" for a time that does not read), not by a page-local toLocaleTimeString. The kit
// formatter is wrapped here so its output is recognisable on the page; the check runs at a known instant, which must
// reach the formatter exactly and show in full.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, readChanges, writeChanges } from '@core/change-store';
import kit from '@kit/strings.en.json';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { formatTime as realFormatTime } from '@kit/format';
import type * as KitMod from '@kit';
import { clearCloseWaits } from './data';
import { T_OPEN, requestLog } from './fixtures';
import { resetPrefillForTests } from './links';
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
  clearCloseWaits();
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  seen.length = 0;
  resetAttempts();
  resetChanges();
  resetPrefillForTests();
  requestLog.length = 0;
});

it('Check again writes its time through the kit formatTime', async () => {
  await renderPage(page, { state: 'sendUnknown', path: `/support?sel=${String(T_OPEN.id)}` });
  await userEvent.type(await screen.findByRole('textbox', { name: strings['reply.label'] }, T), 'Any news on the invoice?');
  await userEvent.click(screen.getByRole('button', { name: strings['action.send'] }));
  await screen.findByText(strings['send.known'], undefined, T);
  const before = requestLog.length;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(CHECKED);
  await userEvent.click(screen.getByRole('button', { name: kit['outcome.pending.check'] }));
  await waitFor(() => expect(requestLog.length).toBeGreaterThan(before), T);
  const shown = realFormatTime(CHECKED);
  expect(shown).not.toBe('—');
  expect(await screen.findByText(new RegExp(`^Not found \\(checked at kit:${esc(shown)}\\)\\. `), undefined, T)).toBeInTheDocument();
  expect(seen).toContain(CHECKED);
});
