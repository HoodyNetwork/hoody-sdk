// Vitest, a toolbar's search field: its own words show whole or not at all. Too tight for them it says "Search", and with
// room again it says them again. jsdom lays nothing out, so the field's width is set here.
import { act, cleanup, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import kit from '../strings.en.json';
import { SearchField } from './fields';

const WORDS = 'Rechercher dans Boîte de réception';
let width = 0;
let resized: (() => void)[] = [];

beforeEach(() => {
  boot();
  resized = [];
  vi.spyOn(HTMLInputElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
  vi.stubGlobal('ResizeObserver', class {
    private readonly told: () => void;
    constructor(told: () => void) { this.told = told; }
    observe(el: Element) { if (el instanceof HTMLInputElement) resized.push(this.told); }
    unobserve() {}
    disconnect() { resized = resized.filter((f) => f !== this.told); }
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const field = () => screen.getByRole('searchbox');
const resize = (w: number) => { width = w; act(() => resized.forEach((f) => f())); };

it('too tight for the page’s words: "Search"; with room again: the words', () => {
  width = 90;
  render(<SearchField size="toolbar" placeholder={WORDS} />);
  expect(field()).toHaveAttribute('placeholder', kit['search.placeholder']);
  resize(600);
  expect(field()).toHaveAttribute('placeholder', WORDS);
  resize(90);
  expect(field()).toHaveAttribute('placeholder', kit['search.placeholder']);
});

it('outside a toolbar, or where nothing is laid out, the words stay as the page gives them', () => {
  width = 90;
  render(<SearchField placeholder={WORDS} />);
  expect(field()).toHaveAttribute('placeholder', WORDS);
  cleanup();
  width = 0;
  render(<SearchField size="toolbar" placeholder={WORDS} />);
  expect(field()).toHaveAttribute('placeholder', WORDS);
});

it('the page still gets the input itself', () => {
  const ref = createRef<HTMLInputElement>();
  const { unmount } = render(<SearchField size="toolbar" placeholder={WORDS} inputRef={ref} />);
  expect(ref.current).toBe(field());
  unmount();
  expect(ref.current).toBeNull();
});
