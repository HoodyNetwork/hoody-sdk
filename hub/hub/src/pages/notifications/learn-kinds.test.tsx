// Vitest: Get notified lists every kind of notice in its group, folded, and says for each one whether it is also emailed.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { GROUPS } from './logic';
import page from './page';
import strings from './strings.en.json';

describe('Get notified: what you get notified about', () => {
  it('each group opens to its kinds, and each kind says whether it goes to the Hub, by email and as a browser alert', async () => {
    await renderPage(page, { path: '/notifications/learn' });
    await screen.findByRole('heading', { name: strings['reach.what'] });
    for (const g of GROUPS) {
      const group = screen.getByText(strings[`h.group.${g.id}`]).closest('details') as HTMLDetailsElement;
      expect(group.open).toBe(false);
      await userEvent.click(group.querySelector('summary')!);
      expect(group.open).toBe(true);
      expect([...group.querySelectorAll('[data-kind-row]')].map((r) => r.getAttribute('data-kind-row'))).toEqual([...g.items]);
      for (const item of g.items) {
        const row = group.querySelector<HTMLElement>(`[data-kind-row="${item}"]`)!;
        expect(within(row).getByText(strings[`h.name.${item}`])).toBeInTheDocument();
        const said = within(row).getAllByText(new RegExp(`^(${strings['reach.yes']}|${strings['reach.no']})$`)).map((x) => x.textContent);
        expect(said, item).toEqual([strings['reach.yes'], strings[g.mail.includes(item) ? 'reach.yes' : 'reach.no'], strings['reach.no']]);
      }
    }
  });

  it("News from Hoody has the same sign here as its notices have in the Inbox: Hoody's H, and no other group has it", async () => {
    await renderPage(page, { path: '/notifications/learn' });
    await screen.findByRole('heading', { name: strings['reach.what'] });
    const withH = GROUPS.filter((g) => screen.getByText(strings[`h.group.${g.id}`]).closest('summary')!.querySelector('[data-sign="hoody"]'));
    expect(withH.map((g) => g.id)).toEqual(['notices']);
  });

  it('the list names what Hoody really writes, and marks each kind that is also emailed', () => {
    const emailed = GROUPS.flatMap((g) => g.mail);
    // Emailed by the API: rentals, server orders, renewals, stops and deletions, wallet payments, domains, support replies, news.
    expect([...emailed].sort()).toEqual(['announce', 'deleted', 'domain', 'order', 'payment', 'renewed', 'rental', 'stopped', 'support']);
    const listed = GROUPS.flatMap((g) => g.items);
    for (const item of emailed) expect(listed).toContain(item);
    // Saved payment methods do not exist any more: the payment notice is the one for money that arrived.
    expect(listed.map((item) => strings[`h.item.${item}`]).join(' ')).not.toMatch(/payment method/i);
    // The list is not everything Hoody may write, so the answer does not say it is.
    expect(strings['faq.kinds.a']).not.toMatch(/lists everything/);
  });
});
