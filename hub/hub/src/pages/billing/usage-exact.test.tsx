// Vitest: AI usage's Upgrade opens the checkout on the exact plan version the row suggests (exact=true), as the Plans
// columns do: a catalogue entry whose family id equals that version id is never opened in its place.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import page from './page';

describe('AI usage upgrade link', () => {
  it('carries exact=true with the suggested version', async () => {
    const { router } = await renderPage(page, { path: '/billing?view=wallet&show=usage' });
    const ups = await screen.findAllByRole('button', { name: /^Upgrade \S/ }, { timeout: 20000 });
    // The AI usage section's own (the Subscriptions rows have an Upgrade too).
    const usage = ups.find((b) => b.closest('[data-section="usage"]'));
    expect(usage).toBeTruthy();
    await userEvent.click(usage as HTMLElement);
    const q = router.state.location.search as Record<string, unknown>;
    expect(q).toMatchObject({ checkout: 'upgrade' });
    expect(String(q.exact)).toBe('true');
    expect(q.plan).toBeTruthy();
  });
});
