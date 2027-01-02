// Vitest: the Schedules page with daily timers whose cron line names two hours: one time a day where the agent told, and no next run that may
// never come where nobody did (the terminal's twin: timerSays.term.test.tsx; what is asked and read: timerSays.test.ts).
// drawn: the list and the detail each say the times and the next run in words of their own, and both hours stood in both
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const open = async (id: string) => {
  await renderPage(page, { state: 'daily-timers', path: `/schedules?sel=${encodeURIComponent(`timer:user/${id}`)}` });
  return screen.findByRole('region', { name: /detail/i }, { timeout: 20_000 });
};

describe('a daily timer', () => {
  it('told by the agent: one time a day', async () => {
    const detail = await open('p1');
    expect(detail.textContent).toMatch(/Every day at \d\d:\d\d/);
    expect(detail.textContent).not.toMatch(/\d\d:\d\d and \d\d:\d\d/);
  }, 60_000);

  it('told by nobody: it does not name a next run', async () => {
    const words = (await open('p2')).textContent;
    expect(words).toContain(strings['next.unknown']);
    expect(words).not.toMatch(/\d\d:\d\d and \d\d:\d\d/);
  }, 60_000);
});
