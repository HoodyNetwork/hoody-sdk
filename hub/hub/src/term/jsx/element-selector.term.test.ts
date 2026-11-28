// element.ts selectors: a malformed `:not(` is refused at once (TERM_DOM_SELECTOR), never re-read from the start forever.
import { expect, test } from 'bun:test';
import { matchesSelector } from './element';

test('an unclosed :not( is refused, whatever comes before it', () => {
  const el = { tagName: 'DIV', attributes: {}, parentNode: null } as unknown as Record<string, unknown>;
  for (const sel of ['.a:not(.b', 'div:not(.a', ':not(.a', '#x:not([y]', '.a:not(']) {
    const t0 = performance.now();
    expect(() => matchesSelector(el, sel), sel).toThrow('TERM_DOM_SELECTOR');
    expect(performance.now() - t0).toBeLessThan(1000);
  }
});
