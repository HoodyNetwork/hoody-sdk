// Vitest: the quick tour. Play turns to the other topics at once and then every TURN_MS, with a quiet bar for the time;
// pointing at a card, a focus inside one and a hidden tab hold the shown topics; Pause and Previous topics stop it.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActionCard } from '@kit';
import { boot } from '@core/test/env';
import { TURN_MS, Tour } from './Learning';
import strings from './strings.en.json';

const TOPICS: ActionCard[] = Array.from({ length: 8 }, (_, i) => ({ id: `t${i}`, icon: 'guide', title: `Topic ${i}`, body: `About ${i}` }));
function Page() {
  const [page, setPage] = useState(0);
  return <Tour topics={TOPICS} page={page} onPage={setPage} />;
}
const press = (key: keyof typeof strings) => fireEvent.click(screen.getByRole('button', { name: strings[key] }));
const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const firstShown = () => !!screen.queryByText('Topic 0');
const topics = () => document.querySelector('[data-tour-topics]') as HTMLElement;

beforeEach(() => {
  boot();
  vi.useFakeTimers();
  render(<Page />);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the quick tour', () => {
  it('Play turns at once, then again after each stay; Pause stops it', () => {
    expect(firstShown()).toBe(true);
    press('tour.play');
    expect(firstShown()).toBe(false);
    pass(TURN_MS - 400);
    expect(firstShown()).toBe(false);
    pass(800);
    expect(firstShown()).toBe(true);
    press('tour.pause');
    expect(document.querySelector('[data-tour-time]')).toBeNull();
    pass(TURN_MS * 3);
    expect(firstShown()).toBe(true);
  });

  it('pointing at a card or a focus inside one holds the topics; leaving goes on', () => {
    press('tour.play');
    fireEvent.pointerEnter(topics());
    pass(TURN_MS * 2);
    expect(firstShown()).toBe(false);
    expect(document.querySelector('[data-tour-time="held"]')).not.toBeNull();
    fireEvent.pointerLeave(topics());
    fireEvent.focus(topics());
    pass(TURN_MS * 2);
    expect(firstShown()).toBe(false);
    fireEvent.blur(topics());
    pass(TURN_MS + 400);
    expect(firstShown()).toBe(true);
  });

  it('a hidden tab holds the topics', () => {
    press('tour.play');
    const tab = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    pass(TURN_MS * 2);
    expect(firstShown()).toBe(false);
    tab.mockReturnValue('visible');
    pass(TURN_MS + 400);
    expect(firstShown()).toBe(true);
  });

  it('More topics and Previous topics turn by hand and end the play', () => {
    press('tour.more');
    expect(firstShown()).toBe(false);
    press('tour.play');
    expect(firstShown()).toBe(true);
    press('tour.more');
    expect(screen.getByRole('button', { name: strings['tour.play'] })).toBeTruthy();
    press('tour.previous');
    expect(firstShown()).toBe(true);
    pass(TURN_MS * 2);
    expect(firstShown()).toBe(true);
  });
});
