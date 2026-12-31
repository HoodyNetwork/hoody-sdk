// Start something, the More group: a label of its own under a rule, then the links on the tiles' two tracks.
//
// | # | Structure | Test |
// |---|---|---|
// | 1 | "More" names the list of links and stands right before it | 'More names its links' |
// | 2 | The label has a line to itself; the links stand on two equal tracks, as the tiles above | 'the links stand on two tracks under the label' |
// | 3 | The full card grows to show all links | 'the body is uncapped without a footprint' |
// | 4 | Compact and larger footprints keep their sizing | 'the body keeps its %s footprint' |
import fs from 'node:fs';
import path from 'node:path';
import { within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { WidgetFootprint, type CardFootprint } from '@kit';
import type * as Footprints from './footprints';
import { QuickActions } from './QuickActions';
import page from '../page';
import strings from '../strings.en.json';
import '../testWaits';

const fx = vi.hoisted(() => ({ fp: undefined as CardFootprint | undefined }));
vi.mock('./footprints', async (orig) => {
  const mod = await orig<typeof Footprints>();
  return { ...mod, useHomeFootprints: () => (fx.fp ? () => fx.fp : undefined) };
});
afterEach(() => {
  fx.fp = undefined;
});

// The card as a theme's screen draws it. The default Home has things with a picture instead (now/pieces.tsx).
const card = {
  ...page,
  load: () => Promise.resolve({ default: () => <WidgetFootprint.Provider value={fx.fp}><QuickActions hasComputer title={strings['actions.title']} /></WidgetFootprint.Provider> }),
} as typeof page;

async function actionsCard() {
  await renderPage(card, { path: '/home' });
  const heading = await screen.findByRole('heading', { level: 2, name: strings['actions.title'] });
  return heading.closest('section')!;
}

const CSS = fs.readFileSync(path.join(__dirname, 'home.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const block = (sel: string) => {
  const m = new RegExp(`(?:^|\\})\\s*${sel.replace('.', '\\.')}\\s*\\{([^{}]*)\\}`).exec(CSS);
  return new Map((m?.[1] ?? '').split(';').flatMap((d) => { const i = d.indexOf(':'); return i > 0 ? [[d.slice(0, i).trim(), d.slice(i + 1).trim().replace(/\s+/g, ' ')] as const] : []; }));
};

describe('Home Start something: the More group', () => {
  it('More names its links', async () => {
    await renderPage(card,{ path: '/home' });
    await screen.findByRole('heading', { level: 2, name: strings['actions.title'] });
    const list = await screen.findByRole('list', { name: strings['actions.more'] });
    const more = document.getElementById(list.getAttribute('aria-labelledby') ?? '');
    expect(more?.textContent).toBe(strings['actions.more']);
    // The label comes first, its list right after it, in one group.
    expect(more?.nextElementSibling).toBe(list);
    expect(within(list).getAllByRole('link').length).toBeGreaterThan(1);
  });

  it('the links stand on two tracks under the label', () => {
    expect(block('.more').get('flex-direction')).toBe('column');
    expect(block('.more').get('border-block-start')).toBeTruthy();
    expect(block('.moreList').get('display')).toBe('grid');
    // The same two tracks as the tiles above, so the links share the tiles' left edges.
    expect(block('.moreList').get('grid-template-columns')).toBe(block('.tiles').get('grid-template-columns'));
    expect(block('.moreList').get('grid-template-columns')).toBe('repeat(2, minmax(0, 1fr))');
  });

  it('the body is uncapped without a footprint', async () => {
    const card = await actionsCard();
    expect(card.hasAttribute('data-footprint')).toBe(false);
    expect(card.querySelector(':scope > [data-parts]')!.className).toMatch(/widgetTall/);
  });

  it.each(['xs', 's', 'm'] as const)('the body keeps its %s footprint', async (fp) => {
    fx.fp = fp;
    const card = await actionsCard();
    expect(card.getAttribute('data-footprint')).toBe(fp);
    expect(card.querySelector(':scope > [data-parts]')!.className).not.toMatch(/widgetTall/);
  });
});
