// Vitest: the wallet card and bonus card headings share the cardLabel typography class, and neither rule recolours
// the bonus heading away from the card text token.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import { renderPage, waitFor } from '@app/testing';
import page from './page';

const css = postcss.parse(readFileSync(join(import.meta.dirname, 'parts', 'parts.module.css'), 'utf8'));

async function labels() {
  await renderPage(page, { path: '/billing?view=wallet' });
  await waitFor(() => expect(document.querySelector('h2#bill-bonus')).not.toBeNull(), { timeout: 20000 });
  return { wallet: document.querySelector('h2#bill-wallet') as HTMLElement, bonus: document.querySelector('h2#bill-bonus') as HTMLElement };
}

describe('the wallet card labels', () => {
  it('the wallet and bonus headings share the cardLabel class', async () => {
    const { wallet, bonus } = await labels();
    expect([...wallet.classList]).toEqual(['cardLabel']);
    expect([...bonus.classList]).toEqual(['cardLabel']);
  });

  it('nothing in the bonus card recolours its heading', () => {
    const all: string[] = [];
    css.walkRules((r) => {
      if (/bill-bonus|\.walletBonus[^,{]*\b(h2|\.cardLabel)/.test(r.selector)) r.walkDecls('color', () => void all.push(r.selector));
    });
    expect(all).toEqual([]);
  });
});
