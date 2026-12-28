// Vitest: the Domains questions on the page. Your domains holds one closed "Questions" row; opened, it lists every question
// under its group's heading, each closed; a question opens in place, and the partners answer shows both registrars with
// their IANA IDs.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { openQuestions } from '@kit/layouts/faq.testkit';
import page from './page';
import strings from './strings.en.json';

afterEach(cleanup);

const IDS = ['buy', 'privacy', 'partners', 'renew', 'expire', 'connect', 'owner'] as const;
const q = (id: (typeof IDS)[number]) => strings[`faq.${id}.q` as const];
/** The answer's words as the page draws them: bold words, blocks and list lines split it over several elements. */
const a = (id: (typeof IDS)[number]) => strings[`faq.${id}.a` as const].replaceAll('**', '').replace(/^- /gm, '').replace(/\n+/g, '');

/** The page's one "Questions" row. */
const row = async () => within(await screen.findByRole('heading', { name: kitStrings['faq.title'] })).getByRole('button');
/** The whole item of a question: its button and, once open, its answer. */
const itemOf = (id: (typeof IDS)[number]) => document.getElementById(`faq-${id}`)!;

describe('domains questions', () => {
  it('Your domains holds one closed "Questions" row; opened, it lists every question in order under its group, each closed', async () => {
    await renderPage(page, { path: '/domains' });
    const questions = await row();
    expect(questions).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: q('buy') })).toBeNull();
    openQuestions();
    for (const g of ['faq.group.buy', 'faq.group.renew', 'faq.group.use'] as const) expect(await screen.findByRole('heading', { name: strings[g] })).toBeVisible();
    const buttons = await Promise.all(IDS.map((id) => screen.findByRole('button', { name: q(id) })));
    for (const [i, b] of buttons.entries()) {
      expect(b).toHaveAttribute('aria-expanded', 'false');
      if (i > 0) expect(buttons[i - 1]!.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('each question opens in place and shows its own answer', async () => {
    await renderPage(page, { path: '/domains' });
    await row();
    openQuestions();
    for (const id of IDS) {
      const b = await screen.findByRole('button', { name: q(id) });
      await userEvent.click(b);
      expect(b).toHaveAttribute('aria-expanded', 'true');
      expect(itemOf(id).textContent).toContain(a(id));
    }
  });

  it('the partners answer shows both registrars by full name, with IANA IDs 3765 and 69', async () => {
    await renderPage(page, { path: '/domains' });
    await row();
    openQuestions();
    await userEvent.click(await screen.findByRole('button', { name: q('partners') }));
    const answer = itemOf('partners');
    const lines = within(answer).getAllByRole('listitem');
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(line).toBeVisible();
    expect(answer.textContent).toMatch(/\w{4,} International Group Co\., Limited \(IANA ID 3765\)/);
    expect(answer.textContent).toMatch(/\w{4,} Domains Inc\. \(IANA ID 69\)/);
    expect(answer.textContent).toMatch(/ICANN-accredited/);
  });

  it.each(['point', 'custom'])('a link to the earlier question #faq-%s opens the one that answers it now', async (old) => {
    await renderPage(page, { path: `/domains#faq-${old}` });
    expect(await screen.findByRole('button', { name: q('connect') })).toHaveAttribute('aria-expanded', 'true');
  });

  it('a #faq-partners link opens that answer', async () => {
    await renderPage(page, { path: '/domains#faq-partners' });
    expect(await screen.findByRole('button', { name: q('partners') })).toHaveAttribute('aria-expanded', 'true');
  });
});
