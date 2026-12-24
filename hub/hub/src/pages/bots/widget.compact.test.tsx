// Bots under a theme's xs footprint: the compact form, from the same read: the one Bot that needs you first,
// with its Review. No footprint: the busiest five as before.
import { describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, within } from '@app/testing';
import type { CardFootprint } from '@kit';
import page from './page';
import strings from './strings.en.json';

const fx = vi.hoisted(() => ({ fp: undefined as CardFootprint | undefined }));
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useCardFootprint: () => fx.fp }));

const WAIT = { timeout: 8000 };
const widget = { ...page, load: () => import('./widget') };

describe('Bots: the compact switch', () => {
  it('xs: one row, the Bot that waits for you, with its Review', async () => {
    fx.fp = 'xs';
    await renderPage(widget, {});
    const list = await screen.findByRole('list', { name: strings.title }, WAIT);
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(within(list).getByRole('button', { name: strings['widget.review'] })).toBeTruthy();
    cleanup();
  });

  it('no footprint, and s: the rows as before (more than one)', async () => {
    for (const fp of [undefined, 's'] as const) {
      fx.fp = fp;
      await renderPage(widget, {});
      const list = await screen.findByRole('list', { name: strings.title }, WAIT);
      expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(1);
      cleanup();
    }
  });
});
