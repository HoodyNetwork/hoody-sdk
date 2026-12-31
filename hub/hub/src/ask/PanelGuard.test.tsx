// A fault in the AI panel stays in the panel: what stands beside it is drawn on, Try again asks anew and draws the panel, Close closes it.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PanelGuard } from './PanelGuard';
import strings from './guard.strings.en.json';

let broken = true;
function Panel() {
  if (broken) throw new TypeError('Failed to fetch dynamically imported module');
  return <p>The chat</p>;
}
beforeEach(() => { broken = true; vi.spyOn(console, 'error').mockImplementation(() => undefined); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function show() {
  const onRetry = vi.fn(), onClose = vi.fn();
  render(<><main>The page</main><PanelGuard onRetry={onRetry} onClose={onClose}><Panel /></PanelGuard></>);
  return { onRetry, onClose };
}

describe('a panel that fails', () => {
  it('leaves the page beside it and says so', () => {
    show();
    expect(screen.getByText('The page')).toBeInTheDocument();
    expect(screen.getByText(strings.title)).toBeInTheDocument();
  });

  it('Try again asks anew and draws the panel; still broken, it says so again', async () => {
    const { onRetry } = show();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.getByText(strings.title)).toBeInTheDocument();
    broken = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('The chat')).toBeInTheDocument();
    expect(screen.queryByText(strings.title)).toBeNull();
  });

  it('Close closes it', async () => {
    const { onClose } = show();
    await userEvent.click(screen.getByRole('button', { name: strings.close }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
