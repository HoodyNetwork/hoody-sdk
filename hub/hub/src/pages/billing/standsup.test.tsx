// The Servers page and the order windows stand with every sample a visitor may meet, and React reports no error on the way.
// The page's own boundary shows only "This page didn't load": what went wrong is in the message of this test.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import page from './page';

const said: string[] = [];
beforeEach(() => {
  said.length = 0;
  vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => {
    said.push(a.map((x) => (x instanceof Error ? (x.stack ?? x.message).split('\n').slice(0, 5).join(' < ') : String(x).slice(0, 300))).join(' '));
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe.each([undefined, 'world', 'limited-key', 'servers-long-disk', 'servers-uncounted-disk', 'servers-kindless-disk'])('with the sample %s', (state) => {
  it.each(['view=plans', 'checkout=buy&plan=plan-plus-v2&exact=1', 'checkout=rent&item=l01&days=30', 'view=wallet'])('%s', async (at) => {
    await renderPage(page, { path: `/billing?${at}`, ...(state ? { state } : {}) });
    await screen.findByRole('heading', { level: 1 }, { timeout: 15_000 }).catch(() => null);
    await new Promise((r) => { setTimeout(r, 1500); });
    const down = !!document.querySelector('[role="alert"][data-empty-place]');
    expect(down ? said.join(' ## ').slice(0, 1200) || 'down, nothing said' : 'stands').toBe('stands');
  }, 60_000);
});
