// Vitest: where the notifications questions show up. The Get notified page lists all seven under "Questions" and its short lines link to
// them; the Inbox's empty state has no questions section, so its link opens the answer where it stands.
import { beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answerLines } from '@kit/layouts/faq.testing';
import { openAnswer, openQuestions } from '@kit/layouts/faq.testkit';
import kitStrings from '@kit/strings.en.json';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const IDS = ['kinds', 'bellInbox', 'timing', 'browser', 'email', 'iphone', 'android'] as const;
const q = (id: (typeof IDS)[number]) => strings[`faq.${id}.q` as const];
/** The answer's words as the page draws them: bold words split a paragraph over several elements. */
const a = (id: 'kinds' | 'timing') => answerLines(strings[`faq.${id}.a` as const]).join('');

describe('notifications questions', () => {
  beforeEach(() => {
    bootFixtureCore();
    resetFixtureServer();
  });

  it('Get notified has one "Questions" button; its panel lists the seven questions under their groups, the first one open', async () => {
    await renderPage(page, { path: '/notifications/learn' });
    const button = await screen.findByRole('button', { name: kitStrings['faq.title'] }, { timeout: 8000 });
    expect(screen.queryByRole('button', { name: q('kinds') })).toBeNull();
    await userEvent.click(button);
    const questions = await screen.findByRole('dialog', { name: kitStrings['faq.title'] });
    openQuestions();
    for (const g of ['faq.group.notices', 'faq.group.alerts', 'faq.group.phone'] as const) expect(within(questions).getByRole('heading', { name: strings[g] })).toBeVisible();
    for (const id of IDS) expect(within(questions).getByRole('button', { name: q(id) })).toBeVisible();
    expect(openAnswer()).toBe(q(IDS[0]));
    // Closed again: a panel left open goes on to a page that is drawn anew within half a second (kit Faq), here the next test's.
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: kitStrings['faq.title'] })).toBeNull());
  });

  it('a short line on Get notified opens its answer: the timing link opens "how soon" and shows the answer', async () => {
    await renderPage(page, { path: '/notifications/learn' });
    await userEvent.click(await screen.findByRole('link', { name: strings['h.timing.more'] }));
    await waitFor(() => expect(openAnswer()).toBe(q('timing')), { timeout: 8000 });
    expect(document.getElementById('faq-timing')!.textContent).toContain(a('timing'));
  });

  it('the iPhone and Android lines each open their own question', async () => {
    await renderPage(page, { path: '/notifications/learn' });
    await userEvent.click(await screen.findByRole('link', { name: strings['h.phone.android.h'] }));
    await waitFor(() => expect(openAnswer()).toBe(q('android')), { timeout: 8000 });
    // The panel is closed before the page can be pressed again.
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(screen.getByRole('link', { name: strings['h.phone.ios.h'] }));
    await waitFor(() => expect(openAnswer()).toBe(q('iphone')), { timeout: 8000 });
  });

  it('the Inbox empty state links to what notices are; the answer opens in place, not on another page', async () => {
    await renderPage(page, { state: 'empty' });
    const link = await screen.findByRole('link', { name: strings.noneAtAllMore }, { timeout: 8000 });
    await userEvent.click(link);
    const peek = await screen.findByRole('dialog');
    expect(peek.textContent).toContain(a('kinds'));
  });
});
