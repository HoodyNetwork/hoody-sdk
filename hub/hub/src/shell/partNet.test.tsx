// One file of the frame that does not arrive never takes the Hub down (PartNet in shellBoundary.tsx).
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { lazy, Suspense } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PartNet, ShellBoundaries } from './shellBoundary';
import { resetStaleChunkForTests } from './staleChunk';

const missing = () => lazy(() => Promise.reject<{ default: () => null }>(new TypeError('Failed to fetch dynamically imported module: http://hub.test/assets/Part-1.js')));
const broken = () => lazy(() => Promise.reject<{ default: () => null }>(new TypeError("Cannot read properties of undefined (reading 'id')")));

/** The frame as AppShell has it: a part that loads late beside the page. */
const shell = (Part: ReturnType<typeof missing>, net: boolean) => {
  const part = <Suspense fallback={null}><Part /></Suspense>;
  return <ShellBoundaries themed={null} page={<p>The page alone</p>} full={() => <><nav>Menu</nav>{net ? <PartNet>{part}</PartNet> : part}<textarea aria-label="Typed" /></>} />;
};

describe('PartNet', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
  afterEach(() => { cleanup(); resetStaleChunkForTests(); vi.restoreAllMocks(); });

  it('without it, a missing file leaves the bare page (what build 6 did)', async () => {
    render(shell(missing(), false));
    await waitFor(() => expect(document.querySelector('[data-hub-bare]')).not.toBeNull());
    expect(screen.queryByText('Menu')).toBeNull();
  });

  it('with it, the menu, the page and what was typed stay', async () => {
    const part = missing();
    const { rerender } = render(shell(part, true));
    const box = screen.getByLabelText<HTMLTextAreaElement>('Typed');
    box.value = 'half a sentence';
    await waitFor(() => expect(console.error).toHaveBeenCalled());
    rerender(shell(part, true));
    expect(document.querySelector('[data-hub-bare]')).toBeNull();
    expect(screen.getByText('Menu')).toBeVisible();
    expect(screen.getByLabelText('Typed')).toBe(box);
    expect(box.value).toBe('half a sentence');
  });

  it("a fault in a part's own code still goes to the shell's boundary", async () => {
    render(shell(broken(), true));
    await waitFor(() => expect(document.querySelector('[data-hub-bare]')).not.toBeNull());
  });
});
