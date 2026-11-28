// One "here" mark on the page, whichever kind of landing made it: a settings section jump (Layouts' scrollSettingsSection)
// and a FAQ question landing (Faq's markHere) share it, so a later one ends the earlier at once, and an unmount ends only
// a mark inside what unmounts. The last part drives both on one mounted SettingsPage: a #faq- landing, a press in the
// section nav, then another landing.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FaqItem } from './Faq';
import { clearHere, HERE_MS, markHere } from './hereMark';
import { clearSectionHere, HERE_MS as SECTION_HERE_MS, scrollSettingsSection, SettingsPage } from './Layouts';

let root: HTMLElement;
let section: HTMLElement;
let question: HTMLElement;

const marked = () => [...document.querySelectorAll('[data-hub-here]')];

describe('the page has one "here" mark', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const { container } = render(
      <div id="hub-main">
        <section data-section="a">A</section>
        <div id="faq"><div data-q="">Q</div></div>
      </div>,
    );
    root = container.querySelector('#hub-main')!;
    section = container.querySelector('section')!;
    question = container.querySelector('[data-q]')!;
    Object.defineProperty(root, 'scrollHeight', { configurable: true, value: 2000 });
    Object.defineProperty(root, 'clientHeight', { configurable: true, value: 600 });
    root.getBoundingClientRect = () => ({ top: 0, bottom: 600, height: 600 }) as DOMRect;
    section.getBoundingClientRect = () => ({ top: 0, bottom: 200, height: 200 }) as DOMRect;
    root.scrollTo = vi.fn() as unknown as typeof root.scrollTo;
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
  });

  afterEach(() => {
    act(() => void vi.advanceTimersByTime(HERE_MS + 1));
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('a section jump right after a FAQ landing ends the question\'s mark', () => {
    markHere(question);
    expect(marked()).toEqual([question]);
    scrollSettingsSection(section, true);
    expect(marked()).toEqual([section]);
    act(() => void vi.advanceTimersByTime(HERE_MS + 1));
    expect(marked()).toEqual([]);
  });

  it('a FAQ landing right after a section jump ends the section\'s mark', () => {
    scrollSettingsSection(section, true);
    expect(marked()).toEqual([section]);
    markHere(question);
    expect(marked()).toEqual([question]);
  });

  it('an unmount ends only a mark inside what unmounts', () => {
    markHere(question);
    clearSectionHere(section);
    expect(marked()).toEqual([question]);
    clearHere(null);
    expect(marked()).toEqual([question]);
    clearHere(question.parentElement);
    expect(marked()).toEqual([]);
  });

  it('one length for both kinds', () => {
    expect(SECTION_HERE_MS).toBe(HERE_MS);
  });
});

describe('one mounted settings page with its FAQ', () => {
  const ITEMS: FaqItem[] = [
    { id: 'rate', q: 'What is the rate?', a: 'Five percent of what a referral pays.' },
    { id: 'hold', q: 'Why is a payout held?', a: 'Payouts are held for 60 days.' },
  ];
  const settle = () => act(async () => {
    await new Promise((r) => window.requestAnimationFrame(() => r(undefined)));
    await new Promise((r) => setTimeout(r, 5));
  });

  afterEach(() => {
    clearHere();
    vi.unstubAllGlobals();
  });

  it('a FAQ landing, then a section jump, then another landing: only the latest destination is marked', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
    const sections = [{ id: 'one', title: 'One', content: <p>one</p> }, { id: 'two', title: 'Two', content: <p>two</p> }];
    const router = createRouter({
      routeTree: createRootRoute({ component: () => <div id="hub-main"><SettingsPage header={{ title: 'T' }} sections={sections} faq={{ items: ITEMS }} /></div> }),
      history: createMemoryHistory({ initialEntries: ['/p#faq-hold'] }),
    });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    const main = document.getElementById('hub-main')!;
    main.scrollTo = vi.fn() as unknown as typeof main.scrollTo;
    await settle();
    // The landing marks the question it opened.
    expect(marked()).toEqual([document.getElementById('faq-hold')]);

    // A press in the section nav, on a section already in place: the section says "here" and the question's mark ends.
    const one = main.querySelector<HTMLElement>('[data-section="one"]')!;
    one.getBoundingClientRect = () => ({ top: 0, bottom: 200, height: 200 }) as DOMRect;
    main.getBoundingClientRect = () => ({ top: 0, bottom: 600, height: 600 }) as DOMRect;
    Object.defineProperty(main, 'scrollHeight', { configurable: true, value: 600 });
    Object.defineProperty(main, 'clientHeight', { configurable: true, value: 600 });
    act(() => screen.getByRole('button', { name: 'One' }).click());
    expect(marked()).toEqual([one]);

    // Another FAQ landing on the same page: the question is marked, the section no longer.
    await act(async () => { await router.navigate({ href: '/p#faq-rate' } as never); });
    await settle();
    expect(marked()).toEqual([document.getElementById('faq-rate')]);
  });
});
