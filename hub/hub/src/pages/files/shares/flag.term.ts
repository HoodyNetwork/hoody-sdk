// The Shared folders switch in the terminal (flag.ts reads the page's location, which the terminal has none of). The
// switches differ on purpose: flag.ts's is on, this one is off (the terminal does not draw Shared folders yet). The rule
// is flag.ts's: flag.term-parity.test.ts pins both switch values and checks this rule answers as flag.ts's does with
// its switch off. The defaults differ too: no page address, so no query string or hash unless a caller passes them.
import type * as Web from './flag';

export const SHARES_UI: typeof Web.SHARES_UI = false;

export const sharesUiOn: typeof Web.sharesUiOn = (search = '', hash = '') => {
  if (SHARES_UI) return true;
  if (!__HUB_FIXTURES__) return false;
  const q = hash.indexOf('?');
  const inHash = q < 0 ? '' : hash.slice(q + 1);
  return new URLSearchParams(search).get('fxshares') === '1' || new URLSearchParams(inHash).get('fxshares') === '1';
};
