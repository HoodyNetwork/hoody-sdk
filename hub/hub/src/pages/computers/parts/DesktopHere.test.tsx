// Vitest: a desktop shown in a place of another page says "loading" each time it is drawn anew. The page around it stays while
// the computer restarts and would otherwise keep the last one's "loaded" over an empty frame.
// drawn: the fault comes from drawing the frame a second time inside a page that stays, which no logic test does.
import { describe, expect, it, vi } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- a test harness for the component, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@app/testing';
import { queryClient, subjectOf, targetOf } from '@core';
import { computers } from '../fixtures';
import { DesktopHere } from './DesktopHere';

const atlas = computers.find((c) => c.name === 'atlas');
if (!atlas) throw new Error('fixture computer atlas');
const target = targetOf(subjectOf(atlas));

describe('computers: a desktop in another page', () => {
  it('says loading when it is drawn anew, and only then', async () => {
    const said = vi.fn();
    const at = (round: number, title = 'Desktop') => <QueryClientProvider client={queryClient}><DesktopHere key={round} target={target} title={title} inTabOrder onState={said} /></QueryClientProvider>;
    const { rerender } = render(at(0));
    fireEvent.load(await screen.findByTitle('Desktop'));
    expect(said).toHaveBeenLastCalledWith('loaded');
    // The same frame, drawn again with another name: it stays loaded.
    rerender(at(0, 'Desktop of atlas'));
    expect(said).toHaveBeenLastCalledWith('loaded');
    // Another frame in its place: it loads from the start.
    rerender(at(1));
    expect(said).toHaveBeenLastCalledWith('loading');
    fireEvent.load(await screen.findByTitle('Desktop'));
    expect(said).toHaveBeenLastCalledWith('loaded');
  });
});
