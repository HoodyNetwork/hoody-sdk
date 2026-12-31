// Questions and answers at the end of Plans: all of them, for everybody, opened in place, short, and each with its way on.
import { renderPage, screen, within } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import page from '../page';
import billing from '../strings.en.json';
import { ONLY_HERE, answerGroups } from './answers';
import words from './strings.en.json';

const WAIT = { timeout: 20_000 };
const t = ((k: keyof typeof billing) => billing[k]) as never;
const w = ((k: keyof typeof words) => words[k]) as never;
const items = answerGroups(t, w, '/billing?sheet=funds').flatMap((g) => [...g.items]);
const open = async (state: string) => {
  await renderPage(page, { state, path: '/billing?view=plans' });
  return screen.findByRole('region', { name: words.title }, WAIT);
};

describe('the answers', () => {
  it('are short, lead somewhere and stand once', () => {
    expect(items).toHaveLength(21);
    expect(new Set(items.map((i) => i.id)).size).toBe(21);
    for (const i of items) {
      expect(i.q.endsWith('?'), i.id).toBe(true);
      expect(i.a.split(/(?<=[.!?])\s+/).length, i.id).toBeLessThanOrEqual(3);
      expect(i.action?.href, i.id).toMatch(/^(\/|https:\/\/)/);
    }
    for (const id of ONLY_HERE) expect(items.map((i) => i.id)).toContain(id);
  });
  it('say of refunds what the terms say, and promise no place on Free', () => {
    expect(words['refund.a']).toMatch(/not refunded, except where the law requires it/);
    expect(words['whoFree.a']).toMatch(/limited and not guaranteed/);
    expect(JSON.stringify(words)).not.toMatch(/network speed guaranteed|guaranteed network/i);
  });
});

describe('the card', () => {
  it.each(['world', 'buyer'])('%s: every question is there, closed, and two may stay open', async (state) => {
    const card = await open(state);
    const asks = within(card).getAllByRole('button').filter((b) => b.hasAttribute('aria-expanded'));
    expect(asks.map((b) => b.textContent)).toEqual(items.map((i) => i.q));
    for (const b of asks) expect(b).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(within(card).getByRole('button', { name: words['refund.q'] }));
    await userEvent.click(within(card).getByRole('button', { name: words['whatServer.q'] }));
    expect(within(card).getByText(words['refund.a'])).toBeVisible();
    expect(within(card).getByText(words['whatServer.a'])).toBeVisible();
    expect(within(card).getByRole('link', { name: words['else.support'] })).toHaveAttribute('href', '#/support?new=1');
  }, 60_000);
  it('stands after the comparison and before the policies', async () => {
    const card = await open('world');
    const terms = screen.getByRole('navigation', { name: /polic|legal/i });
    expect(card.compareDocumentPosition(terms) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }, 60_000);
});
