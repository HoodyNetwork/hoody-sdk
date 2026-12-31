// Vitest: the guide draws no link into a page this load does not serve, in any part of its reference.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { PARTS } from './parts/parts';
import page from './page';
import strings from './strings.en.json';

const hidden = vi.hoisted(() => new Set<string>());
// usePageLink is mocked where it is defined: the kit's PageLinkTo imports it from there, not from '@kit'.
vi.mock('@shell/pageLinks', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  usePageLink: (id: string) => (hidden.has(id) ? null : { kind: 'hub', href: `/${id}` }),
}));
vi.mock('@kit', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  usePageVisible: (id: string) => !hidden.has(id),
}));

afterEach(() => hidden.clear());

const hubLinks = (...paths: string[]) =>
  [...document.querySelectorAll('a')]
    .map((a) => (a.getAttribute('href') ?? '').replace(/^#/, ''))
    .filter((h) => paths.some((p) => h.startsWith(p)));

/** Every part opened in turn, and the overview with the computer: the links into the three pages. A part is drawn once
 *  its own h2 shows (the router draws the page's title as the h1 over the loading lines while the view loads). */
async function linksOfAll(): Promise<string[]> {
  const found: string[] = [];
  for (const id of ['lookup', ...PARTS.filter((p) => p !== 'topics')] as const) {
    document.body.innerHTML = '';
    await renderPage(page, { path: `/guide${id === 'connect' ? '?door=coding' : ''}#${id}` });
    await screen.findByRole('heading', { level: 2, name: strings[id === 'lookup' ? 'sections.label' : `${id}.title` as const] }, { timeout: 30_000 });
    found.push(...hubLinks('/keys', '/computers', '/bots'));
  }
  return found;
}

describe('guide with hidden pages', () => {
  it('draws no link to keys, computers or bots when none is served', async () => {
    const all = await linksOfAll();
    for (const p of ['/keys', '/computers', '/bots']) expect(all.some((h) => h.startsWith(p)), p).toBe(true);
    hidden.add('keys').add('computers').add('bots');
    expect(await linksOfAll()).toEqual([]);
  }, 90_000);
});
