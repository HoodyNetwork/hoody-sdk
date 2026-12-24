// Vitest: Home with a theme's footprints. With none (the default Hub) no card carries a footprint and Start
// something is drawn in full; at xs every card carries it and Start something is its first move alone; at s it is drawn
// in full again. (Your realms' compact form: parts/RealmsCard.compact.test.tsx; it needs the shell's realm switch.)
import { within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen } from '@app/testing';
import type { CardFootprint } from '@kit';
import type * as Footprints from './parts/footprints';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

const fx = vi.hoisted(() => ({ fp: undefined as CardFootprint | undefined }));
vi.mock('./parts/footprints', async (orig) => {
  const mod = await orig<typeof Footprints>();
  return { ...mod, useHomeFootprints: () => (fx.fp ? () => fx.fp : undefined) };
});
afterEach(() => {
  fx.fp = undefined;
});

const card = async (name: string) => (await screen.findByRole('heading', { level: 2, name })).closest('section')!;

describe('Home footprints', () => {
  it('none (the default Hub): no card carries a footprint; Start something keeps its tiles and More', async () => {
    await renderPage(page, { path: '/home' });
    const actions = await card(strings['actions.title']);
    expect(document.querySelector('[data-footprint]')).toBeNull();
    expect(within(actions).getByRole('list', { name: strings['actions.more'] })).toBeTruthy();
  });

  it('xs: every card carries it; Start something is its first move alone (no More)', async () => {
    fx.fp = 'xs';
    await renderPage(page, { path: '/home' });
    const actions = await card(strings['actions.title']);
    expect(actions.getAttribute('data-footprint')).toBe('xs');
    for (const s of document.querySelectorAll('#hub-main section[data-footprint], section[data-footprint]')) expect(s.getAttribute('data-footprint')).toBe('xs');
    expect(within(actions).getAllByRole('link')).toHaveLength(1);
    expect(within(actions).queryByRole('list', { name: strings['actions.more'] })).toBeNull();
  });

  it('s: Start something keeps its four moves and leaves out More (so it never scrolls at s)', async () => {
    fx.fp = 's';
    await renderPage(page, { path: '/home' });
    const actions = await card(strings['actions.title']);
    expect(actions.getAttribute('data-footprint')).toBe('s');
    expect(within(actions).queryByRole('list', { name: strings['actions.more'] })).toBeNull();
    expect(within(actions).getAllByRole('link').length).toBeGreaterThan(1);
  });

  it('m: Start something is drawn in full (More too)', async () => {
    fx.fp = 'm';
    await renderPage(page, { path: '/home' });
    const actions = await card(strings['actions.title']);
    expect(within(actions).getByRole('list', { name: strings['actions.more'] })).toBeTruthy();
  });

  it('xs: Shortcuts is no level card; one key and All shortcuts (no Customize key)', async () => {
    fx.fp = 'xs';
    await renderPage(page, { path: '/home' });
    const keys = await card(strings['keys.title']);
    expect(keys.querySelector('[data-compact="xs"]')).not.toBeNull();
    expect(keys.querySelectorAll('dt')).toHaveLength(1);
    expect(within(keys).getByRole('button', { name: strings['keys.all'] })).toBeTruthy();
    expect(within(keys).queryByText(strings['customize.key'])).toBeNull();
  });

  it('none: Shortcuts keeps every key, Customize too', async () => {
    await renderPage(page, { path: '/home' });
    const keys = await card(strings['keys.title']);
    expect(keys.querySelector('[data-compact]')).toBeNull();
    expect(keys.querySelectorAll('dt').length).toBeGreaterThan(1);
    expect(within(keys).getByText(strings['customize.key'])).toBeTruthy();
  });
});
