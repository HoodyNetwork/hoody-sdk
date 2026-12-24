// Notifications under a theme's xs footprint: the compact form, from the same read: the latest unread notice
// and Mark all read. No footprint: the latest four, as before.
import { describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, within } from '@app/testing';
import type { CardFootprint } from '@kit';
import page from './page';
import strings from './strings.en.json';

const fx = vi.hoisted(() => ({ fp: undefined as CardFootprint | undefined }));
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useCardFootprint: () => fx.fp }));

const WAIT = { timeout: 8000 };
const widget = { ...page, load: () => import('./widget') };

describe('Notifications: the compact switch', () => {
  it('xs: one notice and Mark all read', async () => {
    fx.fp = 'xs';
    await renderPage(widget, {});
    const list = await screen.findByRole('list', { name: strings.title }, WAIT);
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('button', { name: strings.readAll })).toBeTruthy();
    cleanup();
  });

  it('no footprint: more than one notice', async () => {
    fx.fp = undefined;
    await renderPage(widget, {});
    const list = await screen.findByRole('list', { name: strings.title }, WAIT);
    expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(1);
    cleanup();
  });
});
