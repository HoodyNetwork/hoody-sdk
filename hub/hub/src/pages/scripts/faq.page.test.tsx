// Vitest: where the scripts questions show up. The list pane lists all eight under "Questions"; a script's Overview, and its Settings
// tab link to the answer about public links, the settings at the top, and secrets, and each opens its question in the list.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { answerLines } from '@kit/layouts/faq.testing';
import { openQuestions } from '@kit/layouts/faq.testkit';
import page from './page';
import strings from './strings.en.json';

const IDS = ['whatCan', 'assistant', 'schedule', 'publicLink', 'accessKey', 'secrets', 'settingsAtTop', 'versionsAndDelete'] as const;
const q = (id: (typeof IDS)[number]) => strings[`faq.${id}.q` as const];
/** The answer's words as the page draws them: bold words and lists split it over several elements. */
const a = (id: (typeof IDS)[number]) => answerLines(strings[`faq.${id}.a` as const]).join('');
/** Waits for the one closed "Questions" row and opens it. */
const openClosed = async () => {
  // A loaded host can take seconds to draw the page: the first find waits up to the test's own timeout.
  const row = await screen.findByRole('button', { name: kitStrings['faq.title'] }, { timeout: 14000 });
  expect(row).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('button', { name: q('whatCan') })).toBeNull();
  openQuestions();
};
const peekOf = async () => {
  const dlgs = await screen.findAllByRole('dialog');
  return dlgs[dlgs.length - 1]!;
};

const SEL = 'sel=atlas.00a1~weather.ts';

describe('scripts questions', () => {
  it('the page has one closed "Questions" row; opened, it lists the eight questions, each closed', async () => {
    await renderPage(page, { path: '/scripts' });
    await openClosed();
    for (const id of IDS) expect(await screen.findByRole('button', { name: q(id) })).toHaveAttribute('aria-expanded', String(id === IDS[0]));
  });

  it('the new-script wizard is a separate view with the same questions under its steps, each once and closed', async () => {
    await renderPage(page, { state: 'many', path: '/scripts/new' });
    await screen.findByRole('heading', { level: 1 }, { timeout: 14000 });
    // One "?" in the head of the wizard holds them all.
    expect(await screen.findAllByRole('button', { name: kitStrings['faq.title'] })).toHaveLength(1);
    await openClosed();
    for (const id of IDS) {
      const found = screen.getAllByRole('button', { name: q(id) });
      expect(found, id).toHaveLength(1);
      expect(found[0]).toHaveAttribute('aria-expanded', String(id === IDS[0]));
    }
  });

  // Beside a selected script the rail leaves the questions out (they come back when a link targets one), so a link peeks.
  it('the Overview of a script links to what a public link is, and peeks its answer', async () => {
    // A script opens on its code; its links stand under Results.
    await renderPage(page, { path: `/scripts?${SEL}&tab=overview` });
    // The answer ends a Why: the question opens it, then its link peeks the answer.
    await userEvent.click(await screen.findByRole('button', { name: strings['share.who.q'] }, { timeout: 5000 }));
    await userEvent.click(screen.getByRole('link', { name: strings['share.more'] }));
    expect((await peekOf()).textContent).toContain(a('publicLink'));
  });

  it('the Settings tab links to the settings at the top and to secrets, and each peeks its answer', async () => {
    await renderPage(page, { path: `/scripts?${SEL}&tab=settings` });
    // Each answer ends a Why: the question opens it, then its link peeks the answer.
    await userEvent.click(await screen.findByRole('button', { name: strings['secrets.why.q'] }, { timeout: 5000 }));
    await userEvent.click(screen.getByRole('link', { name: strings['secrets.more'] }));
    expect((await peekOf()).textContent).toContain(a('secrets'));
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await screen.findByRole('button', { name: strings['magic.why.q'] }));
    await userEvent.click(screen.getByRole('link', { name: strings['settings.more'] }));
    expect((await peekOf()).textContent).toContain(a('settingsAtTop'));
  });
});
