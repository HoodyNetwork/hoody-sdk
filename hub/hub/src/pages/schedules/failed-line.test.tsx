// Vitest: the notice over a schedule whose newest run did not end well says what happened and when on one line and why on
// a line of its own, so no " · " is left at a line's end (the terminal's twin: failed-line.term.test.tsx).
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

describe('the notice of a run that did not end well', () => {
  it.each([
    { what: 'timed out', state: 'history-timeout', why: 'restic: Timed out after 30 s waiting for the repository lock', head: strings['hist.timeout'] },
    { what: 'without a sign-in', state: 'history-sign-in', why: strings['d.needsSignIn'], head: strings['hist.exit'].replace('{{n}}', '77') },
  ])('$what: the reason has its own line', async ({ state, why, head }) => {
    await renderPage(page, { path: '/schedules?sel=cron%3Auser%2Fa1', state });
    const reason = await screen.findByText(why);
    const first = reason.previousElementSibling;
    expect(first?.textContent).toMatch(new RegExp(`^${head} · \\S.*[^·\\s]$`));
    expect(reason.parentElement?.children).toHaveLength(2);
    expect([...(reason.parentElement?.childNodes ?? [])].every((n) => n.nodeType === Node.ELEMENT_NODE)).toBe(true);
  });
});
