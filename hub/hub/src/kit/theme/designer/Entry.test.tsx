// Vitest: the entry owns the session it opened. Here the panel's code never finishes loading (its module is mocked
// to a load that never ends), so only the entry can close the session when the page goes.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeDesignerEntry, type DesignerWiring } from './Entry';
import type { DesignerSession } from './session';

vi.mock('./Panel', () => new Promise(() => {}));

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const wired = (close = vi.fn()): DesignerWiring => {
  const session: DesignerSession = {
    models: async () => [],
    computer: () => null,
    estimate: () => ({ key: 'estimate.unlisted' }),
    send: async () => ({ k: 'stale' }),
    cancel: vi.fn(),
    changed: vi.fn(),
    startOver: vi.fn(),
    close,
  };
  return { open: vi.fn(() => session), preview: vi.fn(() => null), keep: vi.fn() };
};

describe('the entry asked to open at once', () => {
  it('opens one session without a press and says so once, however often the page draws', async () => {
    vi.stubGlobal('__HUB_DESIGNER__', true);
    const w = wired();
    const opened = vi.fn();
    const at = (openNow: boolean) => <StrictMode><ThemeDesignerEntry wiring={{ ...w }} openNow={openNow} onOpened={() => { opened(); }} /></StrictMode>;
    const view = render(at(true));
    view.rerender(at(true));
    view.rerender(at(false));
    expect(w.open).toHaveBeenCalledTimes(1);
    expect(opened).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Make with AI' })).toBeNull();
  });
});

describe('the entry while the panel loads', () => {
  it('leaving the page closes the session though the panel never mounted', async () => {
    vi.stubGlobal('__HUB_DESIGNER__', true);
    const close = vi.fn();
    const w = wired(close);
    const user = userEvent.setup();
    const view = render(<ThemeDesignerEntry wiring={w} />);
    await user.click(screen.getByRole('button', { name: 'Make with AI' }));
    expect(w.open).toHaveBeenCalledTimes(1);
    // The panel is still loading: no panel, the fallback spinner.
    expect(document.querySelector('[data-designer-panel]')).toBeNull();
    expect(close).not.toHaveBeenCalled();
    view.unmount();
    await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  });
});
