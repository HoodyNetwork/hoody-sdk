// The GitHub call in the Welcome panel: while there is no computer yet, Home shows one short open-source caption
// and one secondary link button carrying the GitHub mark to star the Hoody SDK repository. It promises no reward for a
// star and shows no star count.
import { renderPage, screen } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';
import { SDK_REPO } from './stars';
import page from './page';
import en from './strings.en.json';
import './testWaits';

vi.mock('./door', () => ({ withoutServer: () => false })); // the setup itself, behind the closed door (door.ts)

const panel = () => document.querySelector('[aria-labelledby="home-welcome-lead"]') as HTMLElement | null;

describe('Home: the GitHub call in the Welcome panel', () => {
  it('a new account waiting for its free server sees it once, inside the Welcome panel, with one GitHub mark and a new-tab link', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all' });
    const star = await screen.findByRole('link', { name: en['sdk.star'] }, { timeout: 10000 });
    expect(screen.getAllByRole('link', { name: en['sdk.star'] }).length).toBe(1);
    expect(panel()!.contains(star)).toBe(true);
    const call = screen.getByRole('group', { name: en['sdk.line'] });
    expect(call.contains(star)).toBe(true);
    expect(star.getAttribute('href')).toBe('https://github.com/HoodyNetwork/hoody-sdk');
    expect(SDK_REPO).toBe('https://github.com/HoodyNetwork/hoody-sdk');
    expect(star.getAttribute('target')).toBe('_blank');
    expect(star.getAttribute('rel') ?? '').toContain('noopener');
    // Exactly one GitHub mark in the callout, drawn inside the secondary button; no accent plate in the Welcome panel.
    expect(call.querySelectorAll('svg').length).toBe(1);
    expect(star.querySelectorAll('svg').length).toBe(1);
    expect(star.getAttribute('data-variant')).toBe('secondary');
    expect(star.hasAttribute('data-glyph')).toBe(false);
    expect(panel()!.querySelectorAll('[data-variant="primary"]').length).toBe(0);
  });

  it('with a computer the call is not drawn', async () => {
    await renderPage(page, { state: 'newAccount', path: '/home?intro=1' });
    await screen.findByRole('link', { name: en['intro.tour'] }, { timeout: 10000 });
    expect(panel()).not.toBeNull();
    expect(screen.queryByRole('link', { name: en['sdk.star'] })).toBeNull();
  });

  it('promises nothing for a star in any language', () => {
    const files = import.meta.glob<Record<string, string>>('./strings.*.json', { eager: true, import: 'default' });
    expect(Object.keys(files).length).toBeGreaterThan(1);
    for (const [file, words] of Object.entries(files)) {
      for (const key of ['sdk.line', 'sdk.star']) {
        expect(words[key], `${file} ${key}`).toBeTruthy();
        expect(words[key], `${file} ${key}`).not.toMatch(/[$€£¥]|\d/);
      }
    }
  });
});
