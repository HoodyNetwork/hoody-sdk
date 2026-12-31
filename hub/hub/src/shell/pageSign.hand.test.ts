// Every page of the menu has a sign of the Hub's hand: the menu and the page's head show the same thing,
// and no two pages share one, but for the pair named below.
import { describe, expect, it } from 'vitest';
import { hasSign } from '@kit/pro/HandSign';
import { feet } from '@kit/pro/signs/hand/feet';
import { SIGN_FOR } from '@kit/pro/signs/names';
import { pageSign } from './nav';

describe('the signs of the pages', () => {
  it.each(Object.entries(pageSign))('%s has a drawing', (_, sign) => {
    const own = sign && (SIGN_FOR[sign] ?? sign);
    expect(own && hasSign(own)).toBeTruthy();
    expect(own && feet[own]).toBeGreaterThanOrEqual(0);
  });

  // The overview of AI & Bots (its id is still 'home') and the Bots are one thing to a person and share its sign. No other two pages do.
  it('each page has its own, but for the pair that belongs together', () => {
    const pages: Record<string, string[]> = {};
    for (const [id, sign] of Object.entries(pageSign)) if (sign) (pages[SIGN_FOR[sign] ?? sign] ??= []).push(id);
    expect(Object.values(pages).filter((ids) => ids.length > 1)).toEqual([['home', 'bots']]);
  });
});
