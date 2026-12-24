// Billing under a theme's xs footprint: the compact form, from the same reads: the balance and the one server
// that needs money first, without the list's label line. No footprint: the first servers under their label, as before.
import { describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, within } from '@app/testing';
import type { CardFootprint } from '@kit';
import page from './page';
import strings from './strings.en.json';

const fx = vi.hoisted(() => ({ fp: undefined as CardFootprint | undefined }));
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useCardFootprint: () => fx.fp }));

const WAIT = { timeout: 8000 };
const widget = { ...page, load: () => import('./widget') };

describe('Billing: the compact switch', () => {
  it('xs: the balance and one server row, no label line', async () => {
    fx.fp = 'xs';
    await renderPage(widget, {});
    const list = await screen.findByRole('list', { name: strings['widget.servers'] }, WAIT);
    expect(screen.getByText(strings['widget.balance'])).toBeTruthy();
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByText(strings['widget.servers'])).toBeNull();
    cleanup();
  });

  it('no footprint: the servers under their label, more than one', async () => {
    fx.fp = undefined;
    await renderPage(widget, {});
    const list = await screen.findByRole('list', { name: strings['widget.servers'] }, WAIT);
    expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(1);
    expect(screen.getByText(strings['widget.servers'])).toBeTruthy();
    cleanup();
  });
});
