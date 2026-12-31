// Vitest: an open note follows the Hub's look by message. The frame's address is fixed while the note is open: another
// address would load the note again, and what is typed in it would be gone.
import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { NoteFrame } from './parts/NoteFrame';

const SRC = 'https://notes.fixture.invalid/notebook/a1/b2?sidebar=hidden&head=outside';
const root = document.documentElement;
const frame = () => document.querySelector('iframe') as HTMLIFrameElement;
const DRAWN = { '--hx-bg': '#f4f7f8', '--hx-card': '#ffffff', '--hx-ink': '#141413', '--hx-line': 'rgb(0 0 0 / 20%)', '--hx-link': '#0f5f6e', '--r-1': '9px' };
const LOOK = { ground: '#f4f7f8', card: '#ffffff', text: '#141413', line: '#cccccc', accent: '#0f5f6e', onAccent: '#ffffff', corner: 9 };

beforeEach(() => {
  for (const [name, value] of Object.entries(DRAWN)) root.style.setProperty(name, value);
  root.setAttribute('data-hx-theme', 'light');
  root.setAttribute('data-hx-look', 'studio');
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const name of Object.keys(DRAWN)) root.style.removeProperty(name);
  for (const name of ['data-hx-theme', 'data-hx-look', 'data-hx-skin']) root.removeAttribute(name);
});

/** The note says hello; what the Hub posts to it from then on. The test page gives a frame that loads nothing no window; a browser's always has one. */
function greet() {
  const post = vi.fn();
  const win = { postMessage: post } as unknown as Window;
  vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockReturnValue(win as never);
  act(() => { window.dispatchEvent(new MessageEvent('message', { data: { type: 'hoody.notes.hello', v: 1 }, source: win, origin: 'https://notes.fixture.invalid' })); });
  return post;
}

it('opens with the look in its address and hears every change by message, in the same frame', async () => {
  render(<NoteFrame src={SRC} title="Q4 plan" tabUrl={SRC} />);
  const first = frame();
  const address = `${SRC}&colorScheme=light&look=f4f7f8.ffffff.141413.cccccc.0f5f6e.ffffff.9`;
  expect(first.getAttribute('src')).toBe(address);
  const post = greet();
  expect(post).toHaveBeenLastCalledWith({ v: 1, type: 'hoody.notes.host', colorScheme: 'light', look: LOOK }, 'https://notes.fixture.invalid');

  root.style.setProperty('--hx-link', '#141413');
  act(() => root.setAttribute('data-hx-skin', 'ink'));
  await waitFor(() => expect(post).toHaveBeenLastCalledWith({ v: 1, type: 'hoody.notes.host', colorScheme: 'light', look: { ...LOOK, accent: '#141413' } }, 'https://notes.fixture.invalid'));

  // The base look sets no mark: it is sent like the others, or the note's own ground would show an edge.
  root.style.setProperty('--hx-bg', '#f1f0f0');
  act(() => { root.removeAttribute('data-hx-look'); root.removeAttribute('data-hx-skin'); });
  await waitFor(() => expect(post).toHaveBeenLastCalledWith({ v: 1, type: 'hoody.notes.host', colorScheme: 'light', look: { ...LOOK, accent: '#141413', ground: '#f1f0f0' } }, 'https://notes.fixture.invalid'));
  expect(frame()).toBe(first);
  expect(first.getAttribute('src')).toBe(address);
});

it('colours that cannot be read add nothing to the address', () => {
  root.removeAttribute('data-hx-look');
  // Marks no other test here draws: a look once read is kept for its marks.
  root.setAttribute('data-hx-theme', 'dark');
  root.style.setProperty('--hx-bg', 'rgb(0 0 0 / 50%)');
  render(<NoteFrame src={SRC} title="Q4 plan" tabUrl={SRC} />);
  expect(frame().getAttribute('src')).toBe(SRC);
});
