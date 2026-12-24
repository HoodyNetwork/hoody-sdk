// Vitest: the entry owns the session it opened. Here the panel's code never finishes loading (its module is mocked
// to a load that never ends), so only the entry can close the session when the page goes.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeDesignerEntry, type DesignerWiring } from './Entry';
import type { DesignerSession } from './session';

vi.mock('./Panel', () => new Promise(() => {}));

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe('the entry while the panel loads', () => {
  it('leaving the page closes the session though the panel never mounted', async () => {
    vi.stubGlobal('__HUB_DESIGNER__', true);
    const close = vi.fn();
    const session: DesignerSession = {
      models: async () => [],
      computer: () => null,
      estimate: () => ({ key: 'estimate.unlisted' }),
      send: async () => ({ k: 'stale' }),
      cancel: vi.fn(),
      changed: vi.fn(),
      close,
    };
    const w: DesignerWiring = { open: vi.fn(() => session), preview: vi.fn(() => null), keep: vi.fn() };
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
