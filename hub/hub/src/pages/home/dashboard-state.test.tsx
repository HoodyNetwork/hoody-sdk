// Vitest: Home's Start here card follows the stored preference at every render (it may load late, or another tab may
// set it), not the value of the first render.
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
