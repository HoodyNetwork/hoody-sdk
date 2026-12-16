// Vitest: the Domains questions on the page. Your domains lists every question under the kit "Questions" heading, each
// closed; a question opens in place, and the partners answer shows both registrars with their IANA IDs.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import page from './page';
import strings from './strings.en.json';

afterEach(cleanup);

const IDS = ['partners', 'owner', 'buy', 'privacy', 'renew', 'expire', 'connect', 'point', 'custom'] as const;
const q = (id: (typeof IDS)[number]) => strings[`faq.${id}.q` as const];

describe('domains questions', () => {
  it('Your domains lists every question in order, each closed, under the kit "Questions" heading', async () => {
    await renderPage(page, { path: '/domains' });
    await screen.findByRole('heading', { name: kitStrings['faq.title'] });
    const buttons = await Promise.all(IDS.map((id) => screen.findByRole('button', { name: q(id) })));
    for (const [i, b] of buttons.entries()) {
      expect(b).toHaveAttribute('aria-expanded', 'false');
      if (i > 0) expect(buttons[i - 1]!.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('each question opens in place and shows its own answer', async () => {
    await renderPage(page, { path: '/domains' });
    for (const id of IDS) {
      const b = await screen.findByRole('button', { name: q(id) });
      await userEvent.click(b);
      expect(b).toHaveAttribute('aria-expanded', 'true');
      expect(await screen.findByText(strings[`faq.${id}.a` as const])).toBeVisible();
    }
  });

  it('the partners answer shows both registrars by full name, with IANA IDs 3765 and 69', async () => {
    await renderPage(page, { path: '/domains' });
    await userEvent.click(await screen.findByRole('button', { name: q('partners') }));
    const answer = await screen.findByText(strings['faq.partners.a']);
    expect(answer).toBeVisible();
    expect(answer.textContent).toMatch(/\w{4,} International Group Co\., Limited \(IANA ID 3765\)/);
    expect(answer.textContent).toMatch(/\w{4,} Domains Inc\. \(IANA ID 69\)/);
    expect(answer.textContent).toMatch(/ICANN-accredited/);
  });

  it('a #faq-partners link opens that answer', async () => {
    await renderPage(page, { path: '/domains#faq-partners' });
    expect(await screen.findByRole('button', { name: q('partners') })).toHaveAttribute('aria-expanded', 'true');
  });
});
