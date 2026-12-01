// titledRowNeed and a title cut by less than a pixel: "api" in a 25.6 px box, 26.4 px of text. The
// rounded scrollWidth and clientWidth both read 26, the browser draws "a…", and the row's 1 px slack would keep it on
// one line. The text's own width (a Range) against the title's box sees the cut: the row needs 2 px more and steps down.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { titledRowNeed } from './media';

/** A header row of `rowW` px holding one title: `text` px of text in a `box` px box (each rounded for the *Width reads). */
function row(rowW: number, text: number, box: number): HTMLElement {
  const el = document.createElement('header');
  const title = document.createElement('h2');
  title.setAttribute('data-hub-title', '');
  title.textContent = 'api';
  el.append(title);
  document.body.append(el);
  Object.defineProperty(el, 'scrollWidth', { value: rowW });
  Object.defineProperty(el, 'clientWidth', { value: rowW });
  Object.defineProperty(title, 'scrollWidth', { value: Math.round(text) });
  Object.defineProperty(title, 'clientWidth', { value: Math.round(box) });
  title.getBoundingClientRect = () => ({ width: box }) as DOMRect;
  vi.spyOn(document, 'createRange').mockImplementation(() => {
    const r = { selectNodeContents: () => undefined, getBoundingClientRect: () => ({ width: text }) as DOMRect };
    return r as unknown as Range;
  });
  return el;
}

describe('titledRowNeed: a title cut by a fraction of a pixel', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('a short title cut by 0.8 px makes the row 2 px short, past the 1 px slack', () => {
    expect(titledRowNeed(200)(row(438, 26.4, 25.6))).toBe(440);
  });

  it('a title whose text fits its box, to the fraction, adds nothing', () => {
    expect(titledRowNeed(200)(row(438, 25.6, 25.6))).toBe(438);
    expect(titledRowNeed(200)(row(438, 25.6, 26.4))).toBe(438);
  });

  it('a long title that keeps the floor stays cut on one line, as before', () => {
    expect(titledRowNeed(200)(row(438, 320.4, 200.2))).toBe(438);
  });

  it('a whole-pixel cut is counted as before, without the fraction check', () => {
    expect(titledRowNeed(200)(row(438, 60, 20))).toBe(438 + 40);
  });
});
