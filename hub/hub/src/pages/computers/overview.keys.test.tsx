// Vitest: a computer's Overview draws its sections with keys of their own. Features and Environment are each keyed by
// the computer (so nothing typed or shown carries over to another computer), and as siblings they need distinct keys:
// React reports a shared key as a console error and may mix the two up on an update.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('computers: Overview keys', () => {
  it('no two sibling sections share a key', async () => {
    const errors: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      errors.push(args.map(String).join(' '));
    });
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await screen.findByRole('heading', { name: strings['feat.title'] }, { timeout: 8000 });
    expect(errors.filter((e) => /same key/.test(e))).toEqual([]);
  }, 40000);
});
