// A Hub opened from a file, in Safari: the place of a computer's program says that Safari can't show it and opens it in a tab. No
// other browser, no Hub at a web address and no page of the person's own loses its frame.
// drawn: what stands in the frame's place, and the frame coming back on the next page, exist only once mounted.
import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { shutFromFile } from './fileFrame';
import { ProgramDoor } from './ProgramDoor';

vi.mock('@core', async (real) => ({ ...(await real<object>()), doorNeeded: () => false }));

const at = (program: string) => `https://${'a'.repeat(24)}-${'b'.repeat(24)}-${program}-1.node-1.cloud.example/x?view=hub`;
const LINE = "Safari can't show this from a saved file.";
/** `safari`: what the engine answers to the style only it knows. */
function browser(safari: boolean, protocol: string) {
  vi.stubGlobal('CSS', { ...globalThis.CSS, supports: (q: string) => safari && q.includes('-webkit-hyphens') });
  vi.stubGlobal('location', { ...window.location, protocol });
}
afterEach(() => { vi.unstubAllGlobals(); });

// One for each frame of the Hub: a note, a desktop (its address and its viewer's), a VM's screen, and what a Board tile or a web
// card can hold.
it.each(['notes', 'desktop', 'display', 'terminal', 'code', 'files', 'browser', 'agent', 'exec'])('Safari, from a file: %s has the line in its place, and a way out', (program) => {
  browser(true, 'file:');
  const asks = vi.fn();
  render(<ProgramDoor href={at(program)} onAsks={asks}><b>frame</b></ProgramDoor>);
  expect(screen.queryByText('frame')).toBeNull();
  expect(screen.getByText(LINE)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Open in a new tab/ })).toHaveAttribute('href', at(program));
  expect(asks.mock.calls).toEqual([[true]]);
});

it('Safari, from a file: a port of the person’s own and another website show', () => {
  browser(true, 'file:');
  for (const url of [at('http'), at('https'), 'https://example.com/', 'no address']) expect(shutFromFile(url), url).toBe(false);
});

it('Safari at a web address, and the other browsers from a file: nothing changes', () => {
  browser(true, 'https:');
  expect(shutFromFile(at('notes'))).toBe(false);
  browser(false, 'file:');
  expect(shutFromFile(at('notes'))).toBe(false);
});

it('the tab opens at its own address where the frame’s is made for the frame', () => {
  browser(true, 'file:');
  render(<ProgramDoor href={at('notes')} tabHref="https://tab.example/note"><b>frame</b></ProgramDoor>);
  expect(screen.getByRole('link', { name: /Open in a new tab/ })).toHaveAttribute('href', 'https://tab.example/note');
});

it('going on to a page that shows brings the frame, and the page around it hears of it', () => {
  browser(true, 'file:');
  const asks = vi.fn();
  const v = render(<ProgramDoor href={at('desktop')} onAsks={asks}><b>frame</b></ProgramDoor>);
  v.rerender(<ProgramDoor href={at('http')} onAsks={asks}><b>frame</b></ProgramDoor>);
  expect(screen.getByText('frame')).toBeInTheDocument();
  expect(asks.mock.calls).toEqual([[true], [false]]);
});
