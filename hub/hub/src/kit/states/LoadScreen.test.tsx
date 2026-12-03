// LoadScreen: the bar, its count and the step list say exactly the stages given (nothing counts time); the status line
// is one polite live region that stays mounted; the cards rotate only while nobody uses them and are read out once a
// person steps through them; still (Performance mode, reduced motion) every card is drawn at once and nothing rotates;
// inline style holds custom properties only; every looping animation has its stop.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { PERF_ATTR } from '../perf';
import { LOAD_CARD_MS, LoadScreen, type LoadCard, type LoadStage, type LoadTourProps } from './LoadScreen';
import { TOUR_TOPIC_MS, tileKey, wiresOf } from './LoadTour';
import { HUB_MARK_PATH, HUB_MARK_VIEW_BOX } from '../hubMark.pure';
import s from './LoadScreen.module.css';

const css = readFileSync(join(__dirname, 'LoadScreen.module.css'), 'utf8');
const tourCss = readFileSync(join(__dirname, 'LoadTour.module.css'), 'utf8');
/** The declarations of one rule of the tour's stylesheet, by its exact selector line. */
const ruleOf = (selector: string, within = tourCss): string => {
  const at = within.indexOf(`${selector} {`);
  return at < 0 ? '' : within.slice(at, within.indexOf('}', at));
};

const stages = (...states: LoadStage['state'][]): LoadStage[] => states.map((state, i) => ({ id: `s${i}`, label: `Step ${i + 1}`, state }));
const CARDS: LoadCard[] = [
  { id: 'a', icon: 'computer', title: 'Computers', body: 'A machine that is yours.' },
  { id: 'b', icon: 'files', title: 'Files', body: 'Browse and edit.' },
  { id: 'c', icon: 'bot', title: 'Bots', body: 'An assistant on a computer.' },
];
const shown = () => document.querySelector('[data-card]')?.getAttribute('data-card');
const live = () => document.querySelector('[data-card]')?.parentElement;
const draw = (st: LoadStage[], extra: Partial<Parameters<typeof LoadScreen>[0]> = {}) =>
  render(<LoadScreen title="Setting up" status="Working on it." stages={st} stagesLabel="Setup steps" items={CARDS} itemsLabel="What you can do" {...extra} />);

beforeEach(() => {
  boot();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.documentElement.removeAttribute(PERF_ATTR);
});

describe('LoadScreen: the card', () => {
  it('holds the title with the state word, the count of finished steps, the status line and the page\'s buttons, in that order', () => {
    draw(stages('done', 'now', 'next', 'next'), { actions: <button type="button">Skip</button> });
    const title = screen.getByRole('heading', { name: 'Setting up' });
    const word = screen.getByText('Step 2 of 4');
    const count = screen.getByText('1/4');
    // The count is for the eye: the bar says the same to a screen reader.
    expect(count.closest('[aria-hidden="true"]')).toBeTruthy();
    const status = screen.getByRole('status');
    const skip = screen.getByRole('button', { name: 'Skip' });
    const inOrder = [title, word, count, screen.getByRole('progressbar'), status, skip];
    for (let i = 1; i < inOrder.length; i++) expect(inOrder[i - 1]!.compareDocumentPosition(inOrder[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('the page\'s line is first in the document, then the card, then the cards', () => {
    draw(stages('done', 'done'), { intro: 'Welcome, Ada' });
    expect(screen.getByText('2/2')).toBeTruthy();
    const intro = screen.getByText('Welcome, Ada');
    const title = screen.getByRole('heading', { name: 'Setting up' });
    const cards = document.querySelector('[data-card]') as HTMLElement;
    expect(intro.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(title.compareDocumentPosition(cards) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Wide, the line sits over the cards and the card spans both rows at the end side.
    expect(css).toMatch(/\.intro \{\s*grid-row: 1;\s*grid-column: 1;\s*\}/);
    expect(css).toMatch(/\.side \{\s*grid-row: 1 \/ span 2;\s*grid-column: 2;\s*\}/);
    expect(css).toMatch(/\.main \{\s*grid-row: 2;\s*grid-column: 1;\s*\}/);
    expect(css).toMatch(/column-gap: var\(--sp-7\);\s*\/\*[^*]*\*\/\s*grid-template-rows: auto 1fr;/);
    // With no line the cards start at the top.
    expect(css).toMatch(/\.side:first-child ~ \.main \{\s*grid-row: 1 \/ span 2;\s*\}/);
  });

  it('CSS: two columns only where there is room, the card at the end side; a stuck block is striped and never moves', () => {
    expect(css).toMatch(/@container \(inline-size >= 880px\) \{\s*\.column \{\s*grid-template-columns: minmax\(0, 1fr\) calc\(6 \* var\(--sp-10\)\);/);
    const stuck = css.slice(css.indexOf('.seg_stuck {'), css.indexOf('}', css.indexOf('.seg_stuck {')));
    expect(stuck).toMatch(/repeating-linear-gradient\(-45deg, var\(--hx-acc\)/);
    expect(stuck).not.toMatch(/animation/);
    expect(css).not.toMatch(/\.seg_stuck::after/);
  });
});

describe('LoadScreen: progress is the stages given', () => {
  it('the bar counts done stages, is named as the step list is and says which step is under way', () => {
    draw(stages('done', 'now', 'next', 'next'));
    const bar = screen.getByRole('progressbar', { name: 'Setup steps' });
    expect(bar.getAttribute('aria-valuenow')).toBe('1');
    expect(bar.getAttribute('aria-valuemax')).toBe('4');
    expect(bar.getAttribute('aria-valuetext')).toBe('Step 2 of 4');
    expect(bar.children.length).toBe(4);
    expect(document.querySelector('[data-load-screen]')?.getAttribute('data-load-screen')).toBe('busy');
  });

  it('time passing moves nothing: the bar changes only when the stages do', () => {
    const view = draw(stages('done', 'now', 'next'));
    act(() => void vi.advanceTimersByTime(LOAD_CARD_MS * 20));
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('1');
    view.rerender(<LoadScreen title="Setting up" status="Done." stages={stages('done', 'done', 'done')} stagesLabel="Setup steps" />);
    const bar = screen.getByRole('progressbar');
    expect(bar.getAttribute('aria-valuenow')).toBe('3');
    expect(bar.getAttribute('aria-valuetext')).toBe('Ready');
    expect(document.querySelector('[data-load-screen]')?.getAttribute('data-load-screen')).toBe('done');
  });

  it('with no stage under way the caption only counts, and the screen is idle unless the page says it waits', () => {
    const view = draw(stages('done', 'done', 'next'));
    expect(screen.getByRole('progressbar').getAttribute('aria-valuetext')).toBe('2 of 3 done');
    expect(document.querySelector('[data-load-screen]')?.getAttribute('data-load-screen')).toBe('idle');
    view.rerender(<LoadScreen title="Setting up" status="Reading." stages={stages('done', 'next', 'next')} stagesLabel="Setup steps" waiting />);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuetext')).toBe('1 of 3 done');
    expect(document.querySelector('[data-load-screen]')?.getAttribute('data-load-screen')).toBe('busy');
  });

  it('"Step n" names the stage that is under way, wherever it is', () => {
    draw(stages('done', 'next', 'now'));
    expect(screen.getByRole('progressbar').getAttribute('aria-valuetext')).toBe('Step 3 of 3');
  });

  it('a stuck stage says so, on the bar and in the list', () => {
    draw(stages('done', 'stuck', 'next'));
    expect(screen.getByRole('progressbar').getAttribute('aria-valuetext')).toBe('Needs you');
    expect(document.querySelector('[data-load-screen]')?.getAttribute('data-load-screen')).toBe('stuck');
    const items = within(screen.getByRole('list', { name: 'Setup steps' })).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual(['Step 1 (done)', 'Step 2 (needs you)', 'Step 3 (not started)']);
    expect(items.map((li) => li.getAttribute('data-state'))).toEqual(['done', 'stuck', 'next']);
  });

  it('the status line is one polite live region that stays mounted across a change', () => {
    const view = draw(stages('now'));
    const line = screen.getByRole('status');
    expect(line.getAttribute('aria-live')).toBe('polite');
    expect(line.textContent).toBe('Working on it.');
    view.rerender(<LoadScreen title="Setting up" status="Ready." stages={stages('done')} stagesLabel="Setup steps" />);
    expect(screen.getByRole('status')).toBe(line);
    expect(line.textContent).toBe('Ready.');
  });

  it('notice and actions are drawn as given; with neither nothing stands in', () => {
    const view = draw(stages('now'), { notice: <p>Needs an invite</p>, actions: <button type="button">Skip</button> });
    expect(screen.getByText('Needs an invite')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
    view.rerender(<LoadScreen title="Setting up" status="x" stages={stages('now')} stagesLabel="Setup steps" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('LoadScreen: what next', () => {
  it('without cards (or when still) it is a block after the page\'s buttons', () => {
    draw(stages('done'), { items: undefined, actions: <button type="button">Open</button>, nextTitle: 'What next', next: <ul aria-label="Next things"><li>One</li></ul> });
    const block = document.querySelector('[data-load-next]') as HTMLElement;
    expect(block.closest('[data-card]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Open' }).compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Next on the last card goes to the end step and nothing wraps: Next and Pause are off there, Previous goes back', () => {
    draw(stages('now'), { nextTitle: 'What next', nextPending: 'Soon.' });
    const next = () => screen.getByRole('button', { name: 'Next card' });
    fireEvent.click(next());
    fireEvent.click(next());
    expect(shown()).toBe('c');
    fireEvent.click(next());
    expect(shown()).toBe('end');
    expect(within(document.querySelector('[data-load-next]') as HTMLElement).getByRole('heading', { name: 'What next' })).toBeTruthy();
    expect(screen.getByText('Soon.')).toBeTruthy();
    expect(next().getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(next());
    expect(shown()).toBe('end');
    fireEvent.click(screen.getByRole('button', { name: 'Previous card' }));
    expect(shown()).toBe('c');
  });

  it('a control that is off at an end keeps the focus: it is soft-disabled with its reason, never a disabled button (a browser drops focus from one)', () => {
    const view = draw(stages('now'), { nextTitle: 'What next', nextPending: 'Soon.' });
    const btn = (name: string) => screen.getByRole('button', { name });
    // Stepping pauses the cards, so this one is named Play by then.
    const pause = () => screen.getByRole('button', { name: /^(Pause|Play) the cards$/ });
    const off = (el: HTMLElement, reason: string) => {
      expect(el.getAttribute('aria-disabled')).toBe('true');
      expect(el.hasAttribute('disabled')).toBe(false);
      expect(el).toHaveAccessibleDescription(reason);
    };
    off(btn('Previous card'), 'This is the first card.');
    expect(btn('Next card').getAttribute('aria-disabled')).toBeNull();
    expect(btn('Next card')).not.toHaveAccessibleDescription();
    btn('Next card').focus();
    for (let i = 0; i < 3; i++) fireEvent.click(btn('Next card'));
    expect(shown()).toBe('end');
    off(btn('Next card'), 'This is the last step.');
    off(pause(), 'The cards stop at the last step.');
    expect(document.activeElement).toBe(btn('Next card'));
    expect(btn('Previous card').getAttribute('aria-disabled')).toBeNull();
    // What next arriving under the focus: the same, soft.
    fireEvent.click(btn('Previous card'));
    pause().focus();
    view.rerender(<LoadScreen title="Setting up" status="x" stages={stages('done')} stagesLabel="Setup steps" items={CARDS} itemsLabel="What you can do" nextTitle="What next" next={<ul aria-label="Next things"><li>One</li></ul>} />);
    expect(shown()).toBe('end');
    off(pause(), 'The cards stop at the last step.');
    expect(document.activeElement).toBe(pause());
  });

  it('without what next nothing is off at the ends: the cards wrap as before', () => {
    draw(stages('now'));
    for (const name of ['Previous card', 'Pause the cards', 'Next card']) expect(screen.getByRole('button', { name }).getAttribute('aria-disabled')).toBeNull();
  });

  it('a page that re-renders faster than a card lasts (it polls every 5 s) does not hold the rotation back', () => {
    const props = { title: 'Setting up', status: 'Working on it.', stages: stages('now'), stagesLabel: 'Setup steps', items: CARDS, itemsLabel: 'What you can do', nextTitle: 'What next', nextPending: 'Soon.' };
    const view = render(<LoadScreen {...props} />);
    act(() => void vi.advanceTimersByTime(5000));
    view.rerender(<LoadScreen {...props} />);
    act(() => void vi.advanceTimersByTime(LOAD_CARD_MS - 5000));
    expect(shown()).toBe('b');
  });

  it('the rotation stops at the end step instead of wrapping', () => {
    draw(stages('now'), { nextTitle: 'What next', nextPending: 'Soon.' });
    for (let i = 0; i < 3; i++) act(() => void vi.advanceTimersByTime(LOAD_CARD_MS));
    expect(shown()).toBe('end');
    for (let i = 0; i < 4; i++) act(() => void vi.advanceTimersByTime(LOAD_CARD_MS));
    expect(shown()).toBe('end');
    expect(screen.getByRole('group', { name: 'What you can do' }).getAttribute('data-load-cards')).toBe('held');
  });

  it('when what next arrives (the wait is over) the cards go to it; Previous still reaches the cards', () => {
    const view = draw(stages('now'), { nextTitle: 'What next', nextPending: 'Soon.' });
    expect(shown()).toBe('a');
    view.rerender(<LoadScreen title="Setting up" status="x" stages={stages('done')} stagesLabel="Setup steps" items={CARDS} itemsLabel="What you can do" nextTitle="What next" next={<ul aria-label="Next things"><li>One</li></ul>} />);
    expect(shown()).toBe('end');
    expect(screen.getByRole('list', { name: 'Next things' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Previous card' }));
    expect(shown()).toBe('c');
  });

  it('a screen that opens with What next already there starts at the first card (the person asked for the tour)', () => {
    draw(stages('done'), { nextTitle: 'What next', next: <ul aria-label="Next things"><li>One</li></ul> });
    expect(shown()).toBe('a');
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Next card' }));
    expect(shown()).toBe('end');
  });

  it('What next arriving when no step was under way (a first read came back) leaves the cards where they are', () => {
    const view = draw(stages('done', 'next'), { waiting: true, nextTitle: 'What next' });
    expect(shown()).toBe('a');
    view.rerender(<LoadScreen title="Setting up" status="x" stages={stages('done')} stagesLabel="Setup steps" items={CARDS} itemsLabel="What you can do" nextTitle="What next" next={<ul aria-label="Next things"><li>One</li></ul>} />);
    expect(shown()).toBe('a');
  });

  it('draws the next block in the last step of the cards, under its own heading one level below the title; without it nothing stands in', () => {
    const view = draw(stages('done'), { actions: <button type="button">Open</button>, nextTitle: 'What next', next: <ul aria-label="Next things"><li>One</li></ul> });
    // The cards' last step (reached with Next); the page's buttons are in the card, which comes first in the document.
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: 'Next card' }));
    expect(shown()).toBe('end');
    const block = document.querySelector('[data-load-next]') as HTMLElement;
    expect(within(block).getByRole('heading', { name: 'What next' }).tagName).toBe('H3');
    expect(within(block).getByRole('list', { name: 'Next things' })).toBeTruthy();
    expect(block.closest('[data-card]')).toBeTruthy();
    expect(block.compareDocumentPosition(screen.getByRole('button', { name: 'Open' })) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    view.rerender(<LoadScreen title="Setting up" status="x" stages={stages('done')} stagesLabel="Setup steps" nextTitle="What next" />);
    expect(document.querySelector('[data-load-next]')).toBeNull();
  });
});

describe('LoadScreen: cards', () => {
  it('rotate by themselves, one at a time, and are not announced while they do', () => {
    draw(stages('now'));
    expect(shown()).toBe('a');
    expect(document.querySelectorAll('[data-card]').length).toBe(1);
    expect(live()?.getAttribute('aria-live')).toBe('off');
    act(() => void vi.advanceTimersByTime(LOAD_CARD_MS));
    expect(shown()).toBe('b');
    act(() => void vi.advanceTimersByTime(LOAD_CARD_MS));
    act(() => void vi.advanceTimersByTime(LOAD_CARD_MS));
    expect(shown()).toBe('a');
    expect(screen.getByRole('group', { name: 'What you can do' }).getAttribute('data-load-cards')).toBe('rotating');
  });

  it('Next and Previous step, wrap, stop the rotation and make the card announced; the live region is not replaced', () => {
    draw(stages('now'));
    const region = live();
    fireEvent.click(screen.getByRole('button', { name: 'Previous card' }));
    expect(shown()).toBe('c');
    fireEvent.click(screen.getByRole('button', { name: 'Next card' }));
    expect(shown()).toBe('a');
    expect(live()?.getAttribute('aria-live')).toBe('polite');
    act(() => void vi.advanceTimersByTime(LOAD_CARD_MS * 3));
    expect(shown()).toBe('a');
    expect(live()).toBe(region);
    fireEvent.click(screen.getByRole('button', { name: 'Play the cards' }));
    act(() => void vi.advanceTimersByTime(LOAD_CARD_MS));
    expect(shown()).toBe('b');
  });

  it('Play goes on at once, although the focus that pressed it is still inside the cards', () => {
    draw(stages('now'));
    const pause = screen.getByRole('button', { name: 'Pause the cards' });
    act(() => pause.focus());
    fireEvent.click(pause);
    const play = screen.getByRole('button', { name: 'Play the cards' });
    fireEvent.click(play);
    expect(document.activeElement).toBe(play);
    act(() => void vi.advanceTimersByTime(LOAD_CARD_MS));
    expect(shown()).toBe('b');
  });

  it('Pause holds the card until Play', () => {
    draw(stages('now'));
    fireEvent.click(screen.getByRole('button', { name: 'Pause the cards' }));
    act(() => void vi.advanceTimersByTime(LOAD_CARD_MS * 3));
    expect(shown()).toBe('a');
    expect(screen.getByRole('button', { name: 'Play the cards' })).toBeTruthy();
  });

  it('focus inside the cards holds them; leaving lets them go on', () => {
    draw(stages('now'));
    const next = screen.getByRole('button', { name: 'Next card' });
    act(() => next.focus());
    act(() => void vi.advanceTimersByTime(LOAD_CARD_MS * 2));
    expect(shown()).toBe('a');
    act(() => next.blur());
    act(() => void vi.advanceTimersByTime(LOAD_CARD_MS));
    expect(shown()).toBe('b');
  });

  it('the pointer leaving does not let go while the focus is still inside the cards', () => {
    draw(stages('now'));
    const group = screen.getByRole('group', { name: 'What you can do' });
    const next = screen.getByRole('button', { name: 'Next card' });
    fireEvent.pointerEnter(group);
    act(() => next.focus());
    fireEvent.pointerLeave(group);
    act(() => void vi.advanceTimersByTime(LOAD_CARD_MS * 2));
    expect(shown()).toBe('a');
    act(() => next.blur());
    act(() => void vi.advanceTimersByTime(LOAD_CARD_MS));
    expect(shown()).toBe('b');
  });

  it('one card has no controls and no rotation', () => {
    draw(stages('now'), { items: CARDS.slice(0, 1) });
    expect(screen.queryByRole('button', { name: 'Next card' })).toBeNull();
    act(() => void vi.advanceTimersByTime(LOAD_CARD_MS * 2));
    expect(shown()).toBe('a');
  });

  it('still (Performance mode): every card at once as a list, no controls, nothing rotates', () => {
    document.documentElement.setAttribute(PERF_ATTR, 'on');
    draw(stages('now'));
    const list = screen.getByRole('list', { name: 'What you can do' });
    expect(list.getAttribute('data-load-cards')).toBe('all');
    expect(within(list).getAllByRole('listitem').map((li) => li.getAttribute('data-card'))).toEqual(['a', 'b', 'c']);
    expect(screen.queryByRole('button', { name: 'Pause the cards' })).toBeNull();
    for (const c of CARDS) expect(screen.getByRole('heading', { name: c.title })).toBeTruthy();
  });

  it('still (the system asks for reduced motion): the same list', () => {
    const real = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
    try {
      draw(stages('now'));
      expect(screen.getByRole('list', { name: 'What you can do' }).getAttribute('data-load-cards')).toBe('all');
    } finally {
      window.matchMedia = real;
    }
  });
});

describe('LoadScreen: markup and CSS', () => {
  it('headings: the title, then each card one level below it', () => {
    draw(stages('now'));
    const title = screen.getByRole('heading', { name: 'Setting up' });
    const card = screen.getByRole('heading', { name: 'Computers' });
    expect(Number(card.tagName.slice(1))).toBe(Number(title.tagName.slice(1)) + 1);
  });

  it('inline style holds custom properties only: the step count, and the kit frame\'s cut', () => {
    const { container } = draw(stages('now', 'next'));
    const styles = [...container.querySelectorAll('[style]')].map((el) => el.getAttribute('style'));
    expect(styles).toContain('--load-steps: 2;');
    for (const st of styles) expect(st).toMatch(/^--[\w-]+: [^;]+;$/);
  });

  it('CSS: every animation is stopped under reduced motion and under Performance mode', () => {
    const names = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(0);
    const reduce = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'), css.indexOf(':root[data-hx-perf]'));
    const perf = css.slice(css.indexOf(':root[data-hx-perf]'), css.indexOf('@media (forced-colors: active)'));
    expect(reduce).toMatch(/animation: none/);
    expect(perf).toMatch(/animation: none/);
    // What loops moves by transform or opacity only (never a layout or paint property), and reads a motion role.
    const frames = css.slice(css.indexOf('@keyframes'), css.indexOf('@media (prefers-reduced-motion: reduce)'));
    const moved = [...frames.matchAll(/^\s{4}([a-z-]+):/gm)].map((m) => m[1]);
    expect([...new Set(moved)].sort()).toEqual(['opacity', 'transform']);
    expect(css).not.toMatch(/var\(--dur-\d\)/);
    // No colour literal and no dashed line.
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/dashed/);
  });
});

describe('LoadScreen: the question block', () => {
  const ask = (over: Partial<NonNullable<Parameters<typeof LoadScreen>[0]['ask']>> = {}) => ({
    label: 'A few questions',
    place: 'Question 1 of 2',
    title: 'What first?',
    hint: 'Pick up to 2.',
    children: (ids: { title: string; hint: string | undefined }) => <div role="group" aria-labelledby={ids.title} aria-describedby={ids.hint} data-choices="" />,
    actions: <button type="button">Next</button>,
    note: 'Optional.',
    ...over,
  });

  it('without `ask` nothing of it is drawn', () => {
    draw(stages('now', 'next'), { actions: <button type="button">Skip</button> });
    expect(document.querySelector('[data-load-ask]')).toBeNull();
  });

  it('is a named group last in the column: after the page\'s buttons, so it never moves them', () => {
    draw(stages('now', 'next'), { actions: <a href="#/x">Open</a>, ask: ask() });
    const block = screen.getByRole('group', { name: 'A few questions' });
    expect(block.hasAttribute('data-load-ask')).toBe(true);
    const open = screen.getByRole('link', { name: 'Open' });
    expect(open.compareDocumentPosition(block) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(block).getByText('Question 1 of 2')).toBeTruthy();
  });

  it('the question is its heading, one level below the screen\'s, with the hint under it; both name and describe the choices', () => {
    draw(stages('now', 'next'), { ask: ask() });
    const block = document.querySelector('[data-load-ask]') as HTMLElement;
    const head = within(block).getByRole('heading', { name: 'What first?' });
    const title = screen.getByRole('heading', { name: 'Setting up' });
    expect(Number(head.tagName[1])).toBe(Number(title.tagName[1]) + 1);
    const hint = within(block).getByText('Pick up to 2.');
    expect(head.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const choices = block.querySelector('[data-choices]') as HTMLElement;
    expect(choices.getAttribute('aria-labelledby')).toBe(head.id);
    expect(choices.getAttribute('aria-describedby')).toBe(hint.id);
    // Then the choices, the buttons, the note: in that order.
    const order = [hint, choices, within(block).getByRole('button', { name: 'Next' }), within(block).getByText('Optional.')];
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('no hint: the choices are described by nothing; no choices, buttons or note: none of their boxes', () => {
    draw(stages('now', 'next'), { ask: ask({ hint: undefined }) });
    expect(document.querySelector('[data-choices]')?.getAttribute('aria-describedby')).toBeNull();
    cleanup();
    draw(stages('now', 'next'), { ask: { label: 'Next step', place: 'A good next step', title: 'Do this' } });
    const block = document.querySelector('[data-load-ask]') as HTMLElement;
    expect(within(block).getByRole('heading', { name: 'Do this' })).toBeTruthy();
    expect(block.querySelectorAll('p').length).toBe(0);
    expect(block.querySelector('button')).toBeNull();
  });

  it('CSS: the block sits in the card past a rule, under the page\'s buttons', () => {
    const rule = css.slice(css.indexOf('.ask {'), css.indexOf('}', css.indexOf('.ask {')));
    expect(rule).toMatch(/border-block-start: var\(--bw\) solid var\(--hx-panel-line\)/);
    expect(rule).toMatch(/padding-block-start: var\(--sp-4\)/);
  });

  it('`steps` draws one small segment per question at the end of the place line, the first `at` marked; without it none', () => {
    const view = draw(stages('now', 'next'), { ask: ask({ steps: { at: 2, total: 4 } }) });
    const row = within(document.querySelector('[data-load-ask]') as HTMLElement).getByText('Question 1 of 2').parentElement as HTMLElement;
    const segs = row.querySelector('[aria-hidden="true"]') as HTMLElement;
    expect(segs.children.length).toBe(4);
    expect([...segs.children].filter((x) => /askStepAt/.test(x.className)).length).toBe(2);
    view.rerender(<LoadScreen title="Setting up" status="x" stages={stages('now')} stagesLabel="Setup steps" ask={ask()} />);
    expect((within(document.querySelector('[data-load-ask]') as HTMLElement).getByText('Question 1 of 2').parentElement as HTMLElement).querySelector('[aria-hidden="true"]')).toBeNull();
  });
});

// ── The tour variant (the onboarding page) ─────────────────────────────────────────────────────────────────────────
const TOPICS = ['a', 'b', 'c', 'd'].map((id) => ({ id, icon: 'computer' as const, title: `Topic ${id}`, body: `Body ${id}.`, chips: [{ label: `Chip ${id}` }] }));
const tourProps = (over: Partial<LoadTourProps> = {}): LoadTourProps => ({ hero: 'Your own computers.', play: 'setup', topics: TOPICS, tile: {}, playLabel: 'Play', pauseLabel: 'Pause', ...over });
const drawTour = (st: LoadStage[], over: Partial<LoadTourProps> = {}, extra: Partial<Parameters<typeof LoadScreen>[0]> = {}) =>
  render(<LoadScreen title="Getting started" status="Working on it." stages={st} stagesLabel="Setup steps" itemsLabel="What you can do" tour={tourProps(over)} {...extra} />);
const topic = () => screen.getByRole('tabpanel').getAttribute('aria-labelledby') ?? '';
const selected = () => screen.getAllByRole('tab').find((x) => x.getAttribute('aria-selected') === 'true')?.getAttribute('data-topic');
const tick = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

describe('LoadScreen tour: the card', () => {
  it('the mark is ink on its yellow plate, the count is large over a small total, one hazard step is named by its place', () => {
    drawTour(stages('done', 'done', 'done', 'stuck'), { hazardStepId: 's3', play: 'halted' });
    const mark = document.querySelector('[data-mark="on-yellow"]')!;
    expect(mark.querySelector('rect')!.getAttribute('class')).toMatch(/onYellowGround/);
    expect(mark.querySelector('path')!.getAttribute('class')).toMatch(/onYellowGlyph/);
    expect(screen.getByText('Step 4 of 4')).toBeTruthy();
    expect(document.querySelectorAll('[data-tour-hazard]').length).toBe(2);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('3');
  });

  it('a stop that is no hazard stays neutral and says Needs you', () => {
    drawTour(stages('done', 'stuck', 'next', 'next'), { play: 'halted' });
    expect(screen.getByText('Needs you')).toBeTruthy();
    expect(document.querySelectorAll('[data-tour-hazard]').length).toBe(0);
  });

  it('the question block comes before the buttons while setup runs, after them otherwise; the folded answers take its place', () => {
    const ask = { label: 'Questions', place: 'Question 1 of 4', title: 'What first?' };
    drawTour(stages('done', 'now', 'next', 'next'), { askFirst: true }, { ask, actions: <button type="button">Skip</button> });
    const block = document.querySelector('[data-load-ask]')!;
    expect(block.compareDocumentPosition(screen.getByRole('button', { name: 'Skip' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
    drawTour(stages('done', 'done', 'done', 'done'), { play: 'ready', answers: { label: 'Your answers', value: 'Run AI agents', edit: <button type="button">Edit</button> } }, { ask, actions: <button type="button">Home</button> });
    expect(document.querySelector('[data-load-ask]')).toBeNull();
    const answers = document.querySelector('[data-load-answers]')!;
    expect(screen.getByRole('button', { name: 'Home' }).compareDocumentPosition(answers) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(answers as HTMLElement).getByText('Run AI agents')).toBeTruthy();
  });

  it('the folded answers as rows: one term and description per row, a quiet row muted; with no rows the one line shows', () => {
    const rows = [
      { label: 'Goal', value: 'Run AI agents, Keep and share files' },
      { label: 'Used by', value: 'Skipped', quiet: true },
      { label: 'AI tools', value: 'Cursor' },
    ];
    drawTour(stages('done', 'next', 'next', 'next'), { play: 'halted', answers: { label: 'Your answers', rows, value: 'unused', edit: <button type="button">Edit</button> } });
    const answers = document.querySelector('[data-load-answers]') as HTMLElement;
    const list = answers.querySelector('dl')!;
    expect([...list.querySelectorAll('dt')].map((x) => x.textContent)).toEqual(['Goal', 'Used by', 'AI tools']);
    expect([...list.querySelectorAll('dd')].map((x) => x.textContent)).toEqual(['Run AI agents, Keep and share files', 'Skipped', 'Cursor']);
    expect(list.querySelectorAll('dd')[1]!.className).toMatch(/answersQuiet/);
    expect(list.querySelectorAll('dd')[0]!.className).not.toMatch(/answersQuiet/);
    expect(within(answers).queryByText('unused')).toBeNull();
    cleanup();
    drawTour(stages('done', 'next', 'next', 'next'), { play: 'halted', answers: { label: 'Your answers', rows: [], value: 'Skipped' } });
    expect(document.querySelector('[data-load-answers] dl')).toBeNull();
    expect(within(document.querySelector('[data-load-answers]') as HTMLElement).getByText('Skipped')).toBeTruthy();
  });

  it('an example tile: its plate says it is an example, muted, in place of a name; a named tile never shows it', () => {
    drawTour(stages('done', 'next', 'next', 'next'), { play: 'halted', tile: { example: 'Example computer' } });
    const plate = document.querySelector('[data-tour-example]') as HTMLElement;
    expect(plate.textContent).toBe('Example computer');
    expect(plate.hasAttribute('data-wire-status')).toBe(true);
    cleanup();
    drawTour(stages('done', 'done', 'done', 'done'), { play: 'ready', tile: { example: 'Example computer', name: 'atlas' } });
    expect(document.querySelector('[data-tour-example]')).toBeNull();
    expect(screen.queryByText('Example computer')).toBeNull();
    expect(screen.getByText('atlas')).toBeTruthy();
  });

  it('What next only when given: a group above the tabs, its rows links with a hidden description', () => {
    drawTour(stages('done', 'done', 'done', 'done'), { play: 'ready', next: { title: 'What next', label: 'Things to do', actions: [{ id: 'chat', label: 'Connect a Bot', href: '#/bots', icon: 'telegram', description: 'Telegram' }] } });
    const group = screen.getByRole('group', { name: 'What next' });
    expect(group.compareDocumentPosition(screen.getByRole('tablist')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const row = within(group).getByRole('link', { name: 'Connect a Bot' });
    expect(document.getElementById(row.getAttribute('aria-describedby')!)?.textContent).toBe('Telegram');
    cleanup();
    drawTour(stages('done', 'now', 'next', 'next'));
    expect(document.querySelector('[data-tour-next]')).toBeNull();
  });
});

describe('LoadScreen tour: the topics and their clock', () => {
  it('setup plays: nothing at 14 999 ms, the next topic at 15 000 ms, and it wraps after the last', () => {
    drawTour(stages('done', 'now', 'next', 'next'));
    expect(selected()).toBe('a');
    tick(TOUR_TOPIC_MS - 1);
    expect(selected()).toBe('a');
    tick(1);
    expect(selected()).toBe('b');
    // One topic per tick: each topic's timer is armed by the render that shows it.
    for (const id of ['c', 'd', 'a']) {
      tick(TOUR_TOPIC_MS);
      expect(selected()).toBe(id);
    }
  });

  it('one persistent panel: every tab controls it, its label follows the topic, the node stays the same', () => {
    drawTour(stages('done', 'now', 'next', 'next'));
    const panel = screen.getByRole('tabpanel');
    const tabs = screen.getAllByRole('tab');
    expect(tabs.every((x) => x.getAttribute('aria-controls') === panel.id)).toBe(true);
    expect(topic()).toBe(tabs[0]!.id);
    tick(TOUR_TOPIC_MS);
    expect(screen.getByRole('tabpanel')).toBe(panel);
    expect(topic()).toBe(tabs[1]!.id);
  });

  it('a tab jumps to its topic with its full time and keeps playing', () => {
    drawTour(stages('done', 'now', 'next', 'next'));
    tick(10_000);
    fireEvent.click(screen.getAllByRole('tab')[2]!);
    expect(selected()).toBe('c');
    tick(TOUR_TOPIC_MS - 1);
    expect(selected()).toBe('c');
    tick(1);
    expect(selected()).toBe('d');
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  });

  it('Pause keeps the topic until Play; Play goes on with what was left', () => {
    drawTour(stages('done', 'now', 'next', 'next'));
    tick(10_000);
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    tick(TOUR_TOPIC_MS * 5);
    expect(selected()).toBe('a');
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    tick(4_999);
    expect(selected()).toBe('a');
    tick(1);
    expect(selected()).toBe('b');
  });

  it('nothing plays before the first read; setup then plays a full topic', () => {
    const view = drawTour(stages('done', 'next', 'next', 'next'), { play: 'checking' });
    tick(TOUR_TOPIC_MS * 2);
    expect(selected()).toBe('a');
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
    view.rerender(<LoadScreen title="Getting started" status="Working on it." stages={stages('done', 'now', 'next', 'next')} stagesLabel="Setup steps" itemsLabel="What you can do" tour={tourProps({ play: 'setup' })} />);
    tick(TOUR_TOPIC_MS - 1);
    expect(selected()).toBe('a');
    tick(1);
    expect(selected()).toBe('b');
  });

  it('ready and a halted setup stop on the topic shown; Play on Ready starts it again', () => {
    const view = drawTour(stages('done', 'now', 'next', 'next'));
    tick(TOUR_TOPIC_MS);
    expect(selected()).toBe('b');
    view.rerender(<LoadScreen title="Getting started" status="Ready." stages={stages('done', 'done', 'done', 'done')} stagesLabel="Setup steps" itemsLabel="What you can do" tour={tourProps({ play: 'ready' })} />);
    tick(TOUR_TOPIC_MS * 3);
    expect(selected()).toBe('b');
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    tick(TOUR_TOPIC_MS);
    expect(selected()).toBe('c');
    cleanup();
    drawTour(stages('done', 'done', 'done', 'stuck'), { play: 'halted', hazardStepId: 's3' });
    tick(TOUR_TOPIC_MS * 3);
    expect(selected()).toBe('a');
  });

  it('a promoted order plays from the topic shown, then the order without it: its first topics come next, never last', () => {
    drawTour(stages('done', 'now', 'next', 'next'), { playOrder: ['c', 'd', 'a', 'b'] });
    expect(selected()).toBe('a');
    for (const id of ['c', 'd', 'b', 'a']) {
      tick(TOUR_TOPIC_MS);
      expect(selected()).toBe(id);
    }
  });

  it('the play order can differ from the tab order (question 1\'s topics play next)', () => {
    drawTour(stages('done', 'now', 'next', 'next'), { playOrder: ['a', 'c', 'b', 'd'] });
    tick(TOUR_TOPIC_MS);
    expect(selected()).toBe('c');
    tick(TOUR_TOPIC_MS);
    expect(selected()).toBe('b');
  });

  it('still (Performance mode): nothing plays, no Play/Pause, no packets; the tabs still work', () => {
    document.documentElement.setAttribute(PERF_ATTR, 'on');
    drawTour(stages('done', 'now', 'next', 'next'));
    tick(TOUR_TOPIC_MS * 3);
    expect(selected()).toBe('a');
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Play' })).toBeNull();
    expect(document.querySelectorAll('[data-tour-packet]').length).toBe(0);
    fireEvent.click(screen.getAllByRole('tab')[3]!);
    expect(selected()).toBe('d');
  });

  it('a new play key with the same order starts the cycle again from the topic shown: a first topic plays next', () => {
    const at = (playKey: string) =>
      <LoadScreen title="Getting started" status="Working on it." stages={stages('done', 'now', 'next', 'next')} stagesLabel="Setup steps" itemsLabel="What you can do" tour={tourProps({ playOrder: ['a', 'b', 'c', 'd'], playKey })} />;
    const view = drawTour(stages('done', 'now', 'next', 'next'), { playOrder: ['a', 'b', 'c', 'd'], playKey: '' });
    fireEvent.click(screen.getAllByRole('tab')[2]!);
    expect(selected()).toBe('c');
    tick(TOUR_TOPIC_MS / 2);
    view.rerender(at('browser'));
    // The same key again (a poll's render) keeps the topic's time running.
    view.rerender(at('browser'));
    tick(TOUR_TOPIC_MS / 2);
    expect(selected()).toBe('a');
  });

  it('Pause holds across states: ready, then setup again, does not start playback (only Play does)', () => {
    const at = (play: LoadTourProps['play']) =>
      <LoadScreen title="Getting started" status="Working on it." stages={stages('done', 'now', 'next', 'next')} stagesLabel="Setup steps" itemsLabel="What you can do" tour={tourProps({ play })} />;
    const view = drawTour(stages('done', 'now', 'next', 'next'));
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    view.rerender(at('ready'));
    view.rerender(at('setup'));
    tick(TOUR_TOPIC_MS * 2);
    expect(selected()).toBe('a');
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    tick(TOUR_TOPIC_MS);
    expect(selected()).toBe('b');
  });

  it('still at the setup edge: motion coming back does not start playback; Play does', async () => {
    document.documentElement.setAttribute(PERF_ATTR, 'on');
    // The setup edge comes while still is already on (the still effect does not run again then).
    const view = drawTour(stages('done', 'now', 'next', 'next'), { play: 'ready' });
    view.rerender(<LoadScreen title="Getting started" status="Working on it." stages={stages('done', 'now', 'next', 'next')} stagesLabel="Setup steps" itemsLabel="What you can do" tour={tourProps({ play: 'setup' })} />);
    await act(async () => {
      document.documentElement.removeAttribute(PERF_ATTR);
      await Promise.resolve();
    });
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy();
    tick(TOUR_TOPIC_MS * 2);
    expect(selected()).toBe('a');
  });

  it('keyboard: arrows move between tabs, Enter picks one (manual activation)', () => {
    drawTour(stages('done', 'now', 'next', 'next'), { play: 'halted' });
    const tabs = screen.getAllByRole('tab');
    act(() => tabs[0]!.focus());
    fireEvent.keyDown(tabs[0]!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(tabs[1]);
    expect(selected()).toBe('a');
    fireEvent.keyDown(tabs[1]!, { key: 'Enter' });
    fireEvent.keyUp(tabs[1]!, { key: 'Enter' });
    expect(selected()).toBe('b');
  });
});

describe('LoadScreen tour: states, height and focus', () => {
  it('data-load-screen says idle when nothing is under way and the page waits on nothing, as the classic screen does', () => {
    drawTour(stages('done', 'next', 'next', 'next'));
    expect(document.querySelector('[data-load-screen]')?.getAttribute('data-load-screen')).toBe('idle');
    cleanup();
    drawTour(stages('done', 'next', 'next', 'next'), {}, { waiting: true });
    expect(document.querySelector('[data-load-screen]')?.getAttribute('data-load-screen')).toBe('busy');
  });

  it('every topic\'s text is in the panel, only the shown one visible to all: the stage keeps the tallest topic\'s height', () => {
    drawTour(stages('done', 'now', 'next', 'next'));
    const texts = [...document.querySelectorAll('[data-topic-text]')];
    expect(texts.map((x) => x.getAttribute('data-topic-text'))).toEqual(['a', 'b', 'c', 'd']);
    expect(texts.filter((x) => x.getAttribute('aria-hidden') !== 'true').map((x) => x.getAttribute('data-topic-text'))).toEqual(['a']);
    expect(within(screen.getByRole('tabpanel')).getByRole('heading').textContent).toBe('Topic a');
  });

  it('the stage is a slanted-corner frame, as the other plates: once it has a size its edge is drawn', () => {
    const box = { left: 0, top: 0, right: 600, bottom: 400, width: 600, height: 400, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    const spy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => box);
    try {
      drawTour(stages('done', 'now', 'next', 'next'));
      expect(document.querySelector('[data-tour-stage] > [data-cut-edge] path')).not.toBeNull();
    } finally {
      spy.mockRestore();
    }
  });

  it('still: no ring and no Play/Pause, nothing left of the clock', () => {
    document.documentElement.setAttribute(PERF_ATTR, 'on');
    drawTour(stages('done', 'now', 'next', 'next'));
    expect(document.querySelector('[data-tour-stage] svg[class*="ring"]')).toBeNull();
    cleanup();
    document.documentElement.removeAttribute(PERF_ATTR);
    drawTour(stages('done', 'now', 'next', 'next'));
    expect(document.querySelector('[data-tour-stage] svg[class*="ring"]')).not.toBeNull();
  });

  it('the question block moving after the buttons keeps the focus on the button it was on (the two reorder, never remount)', () => {
    const ask = { label: 'Questions', place: 'Question 1 of 4', title: 'What first?' };
    const view = drawTour(stages('done', 'now', 'next', 'next'), { askFirst: true }, { ask, actions: <button type="button">Skip</button> });
    const skip = screen.getByRole('button', { name: 'Skip' });
    act(() => skip.focus());
    view.rerender(<LoadScreen title="Getting started" status="Ready." stages={stages('done', 'done', 'done', 'done')} stagesLabel="Setup steps" itemsLabel="What you can do" ask={ask} actions={<button type="button">Skip</button>} tour={tourProps({ play: 'ready', askFirst: false })} />);
    expect(screen.getByRole('button', { name: 'Skip' })).toBe(skip);
    expect(document.activeElement).toBe(skip);
  });

  it('an ask opened by the person (focusTitle) puts the focus on its question; one that just appears does not', () => {
    drawTour(stages('done', 'now', 'next', 'next'), {}, { ask: { label: 'Questions', place: 'Question 1 of 4', title: 'What first?' } });
    expect(document.activeElement).toBe(document.body);
    cleanup();
    drawTour(stages('done', 'now', 'next', 'next'), {}, { ask: { label: 'Questions', place: 'Question 1 of 4', title: 'What first?', focusTitle: true } });
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'What first?' }));
  });
});

describe('LoadScreen tour: the stylesheet keeps the kit\'s promises', () => {
  it('the tile\'s Open link keeps the touch floor; the What next rows keep the hover and press fills', () => {
    expect(ruleOf('.plateOpen > *')).toMatch(/min-block-size: max\(var\(--btn-h-sm\), var\(--touch-min\)\)/);
    expect(ruleOf('.nextItem > .nextRow[data-hovered]')).toMatch(/--plate: var\(--hx-btn-plate-hover\)/);
    expect(ruleOf('.nextItem > .nextRow[data-pressed]')).toMatch(/--plate: var\(--hx-btn-plate-press\)/);
  });

  it('the running stripes bleed on both sides (they fill the box right to left too); forced colours outline the focused tab', () => {
    expect(ruleOf('.runningStripe::before')).toMatch(/inset-inline: calc\(-1 \* var\(--sp-2\) \* 1\.4142\);/);
    const forced = tourCss.slice(tourCss.indexOf('@media (forced-colors: active)'));
    expect(forced).toMatch(/\.tabFocus,\s*\.panel:focus-visible \{\s*outline: var\(--bw-2\) solid highlight;/);
  });

  it('every card button ends on its glyph (no ghost exception); the tour bar has one column per step, as the classic one', () => {
    expect(tourCss).not.toMatch(/\.actions > \[data-variant='ghost'\]/);
    expect(ruleOf('.bar')).toMatch(/grid-template-columns: repeat\(var\(--load-steps, 4\), minmax\(0, 1fr\)\);/);
    drawTour(stages('done', 'now', 'next'));
    expect((screen.getByRole('progressbar') as HTMLElement).style.getPropertyValue('--load-steps')).toBe('3');
  });

  it('a phone\'s What next: the mark has a band of its own (the floor behind it, not behind the list), 88 px', () => {
    expect(ruleOf('.nextMark')).toMatch(/inline-size: calc\(var\(--sp-10\) \+ var\(--sp-6\)\);/);
    expect(ruleOf('.nextFloorWide')).toMatch(/display: none;/);
  });

  it('the tally: the count\'s slash and total are one size and colour (muted, 2xl), the done number ink and large; no dead hazard outline; the summary wraps a long name', () => {
    expect(ruleOf('.count')).toMatch(/color: var\(--hx-muted-text\);[\s\S]*font-size: var\(--fs-2xl\);/);
    expect(ruleOf('.countDone')).toMatch(/color: var\(--hx-ink\);/);
    expect(tourCss).not.toMatch(/\.countTotal|\.tileHazard/);
    expect(ruleOf('.summary')).toMatch(/overflow-wrap: anywhere;/);
  });

  it('the mark\'s h is never lit on its plate (it stays ink): the classic tally has no lighting parts', () => {
    expect(css).not.toMatch(/\.part\b/);
    expect(css).not.toMatch(/load-part/);
  });
});

describe('LoadScreen tour: the wires', () => {
  const rect = (l: number, t: number, w: number, h: number) => ({ getBoundingClientRect: () => ({ left: l, top: t, right: l + w, bottom: t + h, width: w, height: h }) }) as unknown as Element;
  const root = { left: 0, top: 0, right: 1000, bottom: 600, width: 1000, height: 600 } as DOMRect;
  it('beside the target: from the nearer edge to the facing edge, anchors spread down it; a status wire to the plate', () => {
    const w = wiresOf(root, [rect(0, 100, 200, 40), rect(0, 160, 200, 40)], rect(400, 150, 128, 128), rect(700, 180, 186, 80));
    expect(w.map((x) => x.kind)).toEqual(['source', 'source', 'status']);
    expect(w[0]!.d.startsWith('M200 120C')).toBe(true);
    expect(w[0]!.d.endsWith('400 192.7')).toBe(true);
    expect(w[2]!.d).toBe('M528 220H700');
  });
  it('stacked (a phone): from each source\'s bottom to the target\'s top', () => {
    const w = wiresOf(root, [rect(20, 0, 120, 40), rect(160, 0, 120, 40)], rect(40, 200, 100, 100), null);
    expect(w.map((x) => x.d.split('C')[0])).toEqual(['M80 40', 'M220 40']);
    expect(w[0]!.d.endsWith('73.3 200')).toBe(true);
  });
  it('a side row whose top is below the mark\'s bottom keeps its wire (it is clear of the mark across)', () => {
    const w = wiresOf(root, [rect(0, 100, 200, 40), rect(0, 300, 200, 40), rect(600, 320, 200, 40)], rect(400, 150, 128, 128), null);
    expect(w.map((x) => x.kind)).toEqual(['source', 'source', 'source']);
  });
  it('the measure key changes with every tile part that adds a wired element: example, name, place, status, Open', () => {
    const keys = [{}, { example: 'Example computer' }, { name: 'atlas' }, { name: 'atlas', place: { city: 'Singapore' } }, { name: 'atlas', place: { city: 'Singapore' }, status: { label: 'Running', tone: 'running' as const } }, { name: 'atlas', place: { city: 'Singapore' }, status: { label: 'Running', tone: 'running' as const }, open: 'Open' }].map((tile) => tileKey('a', tile));
    expect(new Set(keys).size).toBe(keys.length);
  });
  it('a tile that gains its name with no status is measured again: the status wire to the new plate is drawn', () => {
    const box = (l: number, t: number, w: number, h: number) => ({ left: l, top: t, right: l + w, bottom: t + h, width: w, height: h, x: l, y: t, toJSON: () => ({}) }) as DOMRect;
    const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.hasAttribute('data-wire-to')) return box(400, 150, 128, 128);
      if (this.hasAttribute('data-wire-status')) return box(700, 180, 186, 80);
      if (this.hasAttribute('data-wire-from')) return box(0, 100, 200, 40);
      return box(0, 0, 1000, 600);
    });
    try {
      const statusWires = () => document.querySelectorAll('[data-tour-wires] path[class*="wireStatus"]').length;
      const view = drawTour(stages('done', 'done', 'next', 'next'), { play: 'setup', tile: {} });
      expect(statusWires()).toBe(0);
      view.rerender(<LoadScreen title="Getting started" status="Working on it." stages={stages('done', 'done', 'next', 'next')} stagesLabel="Setup steps" itemsLabel="What you can do" tour={tourProps({ play: 'setup', tile: { name: 'atlas', place: { city: 'Singapore' } } })} />);
      expect(statusWires()).toBe(1);
    } finally {
      spy.mockRestore();
    }
  });
  it('a source under the target gets no wire (the phone\'s list under the mark); an empty box neither', () => {
    expect(wiresOf(root, [rect(0, 400, 300, 40), rect(0, 0, 0, 0)], rect(100, 100, 128, 128), null)).toEqual([]);
  });
});

// The tally draws the Hub mark of kit/hubMark.pure.ts (the 16-grid square, h cut out; the h stays ink, no part lights), so its square fills the 64 px tile: an ink h on the accent (an allowed logo colour pair).
describe('LoadScreen: the tally mark', () => {
  it('is the shared 16-grid Hub mark, the h in ink with no lit parts', () => {
    draw(stages('now'));
    const svg = document.querySelector(`svg.${s.mark}`) as SVGSVGElement;
    expect(svg).not.toBeNull();
    expect(svg.getAttribute('viewBox')).toBe(HUB_MARK_VIEW_BOX);
    const paths = [...svg.querySelectorAll('path')];
    expect(paths[0]).toHaveAttribute('fill-rule', 'evenodd');
    expect(paths[0]).toHaveAttribute('d', HUB_MARK_PATH);
    expect(paths).toHaveLength(1);
  });

  it('keeps a muted 1 px edge inside the tile under the light chalk highlight, where the white accent meets the white card', () => {
    const flat = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = /:root\[data-hx-hl=chalk\]:not\(\[data-hx-theme=dark\]\) \.mark \{([^}]*)\}/.exec(flat)?.[1] ?? '';
    expect(rule).toMatch(/outline:\s*var\(--bw\) solid var\(--hx-muted-fill\);/);
    expect(rule).toMatch(/outline-offset:\s*calc\(-1 \* var\(--bw\)\);/);
  });
});
