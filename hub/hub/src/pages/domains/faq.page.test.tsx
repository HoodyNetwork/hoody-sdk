// Vitest: the Domains questions on the page. They stand behind the "?" of the head; opened, it lists every question under its
// group's heading; an answer opens under its question, and the partners answer shows both registrars with their IANA IDs.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, within } from '@app/testing';
import { answerLines } from '@kit/layouts/faq.testing';
import kitStrings from '@kit/strings.en.json';
import page from './page';
import strings from './strings.en.json';

afterEach(cleanup);

const IDS = ['buy', 'privacy', 'partners', 'renew', 'expire', 'connect', 'owner'] as const;
const q = (id: (typeof IDS)[number]) => strings[`faq.${id}.q` as const];
/** The answer's words as the page draws them: bold words, blocks and list lines split it over several elements. */
const a = (id: (typeof IDS)[number]) => answerLines(strings[`faq.${id}.a` as const]).join('');

/** The "?" of the page's head. */
const mark = () => screen.findByRole('button', { name: kitStrings['faq.title'] });
/** An open answer: its question says so. */
const opened = async (id: (typeof IDS)[number]) => {
  await screen.findByRole('button', { name: q(id), expanded: true }, { timeout: 10_000 });
  return document.getElementById(`faq-${id}`)!;
};

describe('domains questions', () => {
  it('the list keeps its questions behind the "?"; opened, it lists every question in order under its group', async () => {
    await renderPage(page, { path: '/domains' });
    const questions = await mark();
    expect(screen.queryByRole('button', { name: q('buy') })).toBeNull();
    await userEvent.click(questions);
    for (const g of ['faq.group.buy', 'faq.group.renew', 'faq.group.use'] as const) expect(await screen.findByRole('heading', { name: strings[g] })).toBeVisible();
    const buttons = await Promise.all(IDS.map((id) => screen.findByRole('button', { name: q(id) })));
    for (const [i, b] of buttons.entries()) {
      if (i > 0) expect(buttons[i - 1]!.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('each question shows its own answer under it, and a second press closes it', async () => {
    await renderPage(page, { path: '/domains' });
    await screen.findByText('ada.dev');
    await userEvent.click(await mark());
    for (const id of IDS) {
      const row = await screen.findByRole('button', { name: q(id) }, { timeout: 10_000 });
      if (id !== IDS[0]) await userEvent.click(row); // the first one stands open
      expect((await opened(id)).textContent).toContain(a(id));
      await userEvent.click(row);
      expect(row).toHaveAttribute('aria-expanded', 'false');
    }
  });

  it('the partners answer shows both registrars by full name, with IANA IDs 3765 and 69', async () => {
    await renderPage(page, { path: '/domains' });
    await userEvent.click(await mark());
    await userEvent.click(await screen.findByRole('button', { name: q('partners') }));
    const answer = await opened('partners');
    const lines = within(answer).getAllByRole('listitem');
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(line).toBeVisible();
    expect(answer.textContent).toMatch(/\w{4,} International Group Co\., Limited \(IANA ID 3765\)/);
    expect(answer.textContent).toMatch(/\w{4,} Domains Inc\. \(IANA ID 69\)/);
    expect(answer.textContent).toMatch(/ICANN-accredited/);
  });

  it.each(['point', 'custom'])('a link to the earlier question #faq-%s opens the one that answers it now', async (old) => {
    await renderPage(page, { path: `/domains#faq-${old}` });
    expect((await opened('connect')).textContent).toContain(a('connect'));
  });

  it('a #faq-partners link opens that answer', async () => {
    await renderPage(page, { path: '/domains#faq-partners' });
    expect((await opened('partners')).textContent).toContain(a('partners'));
  });
});
