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
  it.each([['models', '/ai/models'], ['rules', '/ai/rules'], ['connections', '/ai/connections']])('%s shows its own questions, the first one open, and no other', async (on, path) => {
    await renderPage(page, { path });
    // One help button at the end of the page's head; pressed, the screen's own questions stand under it, each closed.
    const help = await waitFor(() => { const el = document.querySelector<HTMLElement>('[data-faq-folded]'); if (!el) throw new Error('no questions button yet'); return el; }, SLOW);
    expect(help).toHaveAccessibleName(kitStrings['faq.title']);
    const mine = items.filter((i) => i.on === on);
    expect(mine.length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: mine[0]!.q })).toBeNull();
    await userEvent.click(help);
    for (const i of mine) expect(await screen.findByRole('button', { name: i.q }, SLOW)).toBeVisible();
    // The first answer stands open; the others come with a press on their question.
    for (const [n, i] of mine.entries()) expect(screen.getByRole('button', { name: i.q })).toHaveAttribute('aria-expanded', String(n === 0));
    await waitFor(() => { for (const part of answerParts(mine[0]!.a)) expect(part).toBeVisible(); });
    for (const i of items.filter((x) => x.on !== on)) expect(screen.queryByRole('button', { name: i.q })).toBeNull();
  });
});
