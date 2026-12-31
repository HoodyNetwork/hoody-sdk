// Vitest: clipTitleText, the native tooltip of a cut table cell. A country flag (a regional-indicator pair) becomes its
// country code in the title: a native tooltip is drawn in a system font, where the pair may not draw as a flag, and the
// code keeps the country (no dangling separator). clipFacts leaves text only a screen reader hears out of both the cut
// check and the shown text.
import { describe, expect, it, vi } from 'vitest';
import { SR_ONLY } from '../controls/SrOnly';
import { clearClipTitle, clipFacts, clipTitle, clipTitleText } from './clipTitle';

const facts = (shown: string, over: Partial<Parameters<typeof clipTitleText>[0]> = {}) => ({ cut: true, owned: false, raw: shown, shown, ...over });

describe('clipTitleText', () => {
  it('a cut cell showing "🇩🇪 Falkenstein" gets the title "DE Falkenstein"', () => {
    expect(clipTitleText(facts('🇩🇪 Falkenstein'))).toBe('DE Falkenstein');
  });
  it('every flag of the text becomes its code: a where cell keeps its country, no dangling "·"', () => {
    expect(clipTitleText(facts('198.51.100.7 · 🇩🇪'))).toBe('198.51.100.7 · DE');
    expect(clipTitleText(facts('🇫🇮 Helsinki, 🇸🇬 Singapore'))).toBe('FI Helsinki, SG Singapore');
    expect(clipTitleText(facts('198.51.100.7 · 🇩🇪'))).not.toMatch(/[\u{1F1E6}-\u{1F1FF}]|·$/u);
  });
  it('a cell that is only a flag gets its code', () => {
    expect(clipTitleText(facts('🇩🇪'))).toBe('DE');
  });
  it('text without a flag is kept as shown, and a cell that is not cut or is owned gets none', () => {
    expect(clipTitleText(facts('  Falkenstein,\n Saxony '))).toBe('Falkenstein, Saxony');
    expect(clipTitleText(facts('🇩🇪 Falkenstein', { cut: false }))).toBeNull();
    expect(clipTitleText(facts('🇩🇪 Falkenstein', { owned: true }))).toBeNull();
  });
});

/** A box whose text is `scroll` px wide in `client` px (a test DOM lays nothing out). */
function sized<E extends Element>(el: E, client: number, scroll: number): E {
  Object.defineProperty(el, 'clientWidth', { configurable: true, value: client });
  Object.defineProperty(el, 'scrollWidth', { configurable: true, value: scroll });
  return el;
}

describe('clipFacts: text only a screen reader hears', () => {
  // A price cell (MarkCell `full`): the amount drawn for the eye, the whole words in the kit's 1 px SR_ONLY box. That
  // box is always "wider than itself", but it is never drawn: the cell is not cut and the tooltip never doubles it.
  const priceCell = (lead: string | null): HTMLElement => {
    const td = sized(document.createElement('td'), 140, 140);
    const seen = sized(document.createElement('span'), 80, 80);
    seen.setAttribute('aria-hidden', 'true');
    seen.textContent = lead ? `${lead} $12.90` : '$29.90';
    const heard = sized(document.createElement('span'), 1, 120);
    heard.className = SR_ONLY;
    heard.textContent = lead ? '$12.90 for 7 days' : '$29.90 for 30 days';
    td.append(seen, heard);
    return td;
  };
  it('a whole price is not cut and gets no tooltip, with or without its term', () => {
    for (const lead of [null, '7 days ·']) {
      const f = clipFacts(priceCell(lead));
      expect(f.cut).toBe(false);
      expect(clipTitleText(f)).toBeNull();
    }
  });
  it('a cut price shows its drawn words once, never the screen-reader words beside them', () => {
    const td = priceCell('7 days ·');
    sized(td.firstElementChild!, 60, 80);
    const f = clipFacts(td);
    expect(f.cut).toBe(true);
    expect(clipTitleText(f)).toBe('7 days · $12.90');
  });
  it('a Location cell (a flag, the city, the country for a screen reader) gets no tooltip while it fits', () => {
    const td = sized(document.createElement('td'), 124, 124);
    const city = sized(document.createElement('span'), 100, 100);
    city.textContent = '🇨🇦 Beauharnois';
    const country = sized(document.createElement('span'), 1, 60);
    country.className = SR_ONLY;
    country.textContent = ', Canada';
    td.append(city, country);
    expect(clipTitleText(clipFacts(td))).toBeNull();
  });
});

describe('clipTitle beside a part with a tip of its own', () => {
  it('the cut cell gives its title away while the mouse rests on the flag, and has it again after', async () => {
    const td = sized(document.createElement('td'), 60, 200);
    const flag = sized(document.createElement('span'), 16, 16);
    flag.textContent = '🇺🇸';
    td.append(flag, ' a-long-server-name');
    document.body.append(td);
    clipTitle(td);
    expect(td.title).toBe('US a-long-server-name');
    flag.setAttribute('data-hover-tip', '');
    await vi.waitFor(() => expect(td).not.toHaveAttribute('title'));
    flag.removeAttribute('data-hover-tip');
    await vi.waitFor(() => expect(td.title).toBe('US a-long-server-name'));
    clearClipTitle(td);
    td.remove();
  });
});
