// Vitest (faq-ai): each AI screen shows its own questions as its "Questions" section, each closed, and no other screen's.
import { beforeAll, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { pageFaq } from './faq';
import { answerParts } from './faq.testing';
import page from './page';
import strings from './strings.en.json';

const { items } = pageFaq(((k: keyof typeof strings) => strings[k]) as never);
const SLOW = { timeout: 5000 };

// As page.test.ts: the page's own chunk loads once per file before the first visit.
beforeAll(async () => {
  await import('./tab');
}, 120_000);

describe('ai questions', () => {
  it.each([['models', '/ai/models'], ['rules', '/ai/rules'], ['connections', '/ai/connections']])('%s shows its own questions, each closed, and no other', async (on, path) => {
    await renderPage(page, { path });
    // One closed row; opened, the screen's own questions stand under it, each closed. Found by its mark: the side list of
    // Models has an entry of the same name.
    const row = await waitFor(() => { const el = document.querySelector<HTMLElement>('[data-faq-title]'); if (!el) throw new Error('no questions row yet'); return el; }, SLOW);
    expect(row).toHaveAccessibleName(kitStrings['faq.title']);
    expect(row).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(row);
    const mine = items.filter((i) => i.on === on);
    expect(mine.length).toBeGreaterThan(0);
    for (const i of mine) expect(await screen.findByRole('button', { name: i.q }, SLOW)).toHaveAttribute('aria-expanded', 'false');
    for (const i of items.filter((x) => x.on !== on)) expect(screen.queryByRole('button', { name: i.q })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: mine[0]!.q }));
    await waitFor(() => { for (const part of answerParts(mine[0]!.a)) expect(part).toBeVisible(); });
  });
});
