// Vitest: Home's Start here card follows the stored preference at every render (it may load late, or another tab may
// set it), not the value of the first render. A move of a card stores an order that keeps the places of cards not shown.
import { afterEach, describe, expect, it } from 'vitest';
import { act, render, renderPage, screen, waitFor } from '@app/testing';
import page from './page';
import strings from './parts/start.strings.en.json';
import { useWidgetPrefs } from './parts/useWidgetPrefs';
import './testWaits';

afterEach(() => {
  document.body.innerHTML = '';
});

const steps = () => screen.queryByRole('list', { name: strings.title });

describe('moving a card where others are not shown', () => {
  it('the cards of another view keep their places: a move by button, and one by drag', async () => {
    await renderPage(page, { realm: 'all' });
    let prefs!: ReturnType<typeof useWidgetPrefs>;
    function Other() {
      prefs = useWidgetPrefs();
      return null;
    }
    render(<Other />);
    await waitFor(() => expect(prefs.status).toBe('ok'));
    const cards = (...keys: string[]) => keys.map((key, i) => ({ key, order: i }));
    const here = cards('a:x', 'b:x', 'c:x');
    // Arranged with all of them: another realm's card is second.
    act(() => prefs.moveTo(cards('a:x', 'b:x', 'c:x', 'web:other'), 'web:other', 1));
    await waitFor(() => expect(prefs.prefs.order).toEqual(['a:x', 'web:other', 'b:x', 'c:x']));
    act(() => prefs.move(here, 'c:x', -1));
    await waitFor(() => expect(prefs.prefs.order).toEqual(['a:x', 'web:other', 'c:x', 'b:x']));
    act(() => prefs.moveTo(here, 'b:x', 0));
    await waitFor(() => expect(prefs.prefs.order).toEqual(['b:x', 'web:other', 'a:x', 'c:x']));
  }, 45_000);
});

describe('Start here follows the stored preference', () => {
  it('hidden after Home rendered (late load, another tab): it goes away, and comes back when shown again', async () => {
    await renderPage(page, { state: 'newAccount', realm: 'all' });
    await waitFor(() => expect(steps()).not.toBeNull(), { timeout: 30_000 });
    let prefs!: ReturnType<typeof useWidgetPrefs>;
    function Other() {
      prefs = useWidgetPrefs();
      return null;
    }
    render(<Other />);
    act(() => prefs.setFlag('checklistHidden'));
    await waitFor(() => expect(steps()).toBeNull());
    act(() => prefs.setStartHidden(false));
    await waitFor(() => expect(steps()).not.toBeNull());
  }, 45_000);
});
