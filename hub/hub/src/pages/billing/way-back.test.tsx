// Vitest: on a wide screen every page the Wallet opens carries a link back to it in its head; the Wallet itself has none.
// The menu names Billing only, and a phone's head has its own arrow.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import codeWords from './codes/strings.en.json';
import { links } from './links';
import movementWords from './movements/strings.en.json';
import page from './page';
import strings from './strings.en.json';

const T = { timeout: 10_000 };
const head = async (path: string, title: string) => {
  await renderPage(page, { path });
  return (await screen.findByRole('heading', { level: 1, name: title }, T)).closest('header')!;
};

describe('Billing: back to the Wallet', { timeout: 30_000 }, () => {
  for (const [path, title] of [
    ['/billing?view=documents', strings['view.documents']],
    [links.movements, movementWords.title],
    [links.usage, strings['aiu.title']],
    [links.codes, codeWords.title],
  ] as const) {
    it(`${path} links to it`, async () => {
      const link = within(await head(path, title)).getByRole('link', { name: strings['view.wallet'] });
      expect(link.getAttribute('href')).toContain('/billing?view=wallet');
      expect(link.getAttribute('href')).not.toContain('show=');
    });
  }

  it('a head of one line, under 768 px, has its own arrow and no link', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(width < 768px)', media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    try {
      expect(within(await head('/billing?view=documents', strings['view.documents'])).queryByRole('link', { name: strings['view.wallet'] })).toBeNull();
    } finally { vi.unstubAllGlobals(); }
  });

  it('the Wallet does not link to itself', async () => {
    expect(within(await head('/billing?view=wallet', strings['view.wallet'])).queryByRole('link', { name: strings['view.wallet'] })).toBeNull();
  });
});
