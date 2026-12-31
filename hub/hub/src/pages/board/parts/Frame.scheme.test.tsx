// Vitest: Files and SQLite in a frame take the Hub's light or dark by message, on load and on every change, in the same
// frame; a scheme the person set for the tile, a program that names no page to hear, and a foreign page get none.
// drawn: the message goes to the window of a frame that must stay the same element, so the frame has to be there.
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Frame } from './Frame';

const FILES = 'https://p-c-files-1.n12.fixture.invalid/?embedderOrigin=https%3A%2F%2Fhub.fixture.invalid';
const root = document.documentElement;
const nothing = () => undefined;
const post = vi.fn();
const show = (src: string, foreign = false) => {
  render(<Frame src={src} title="Files" inTabOrder foreign={foreign} onState={nothing} register={nothing} />);
  act(() => { document.querySelector('iframe')!.dispatchEvent(new Event('load')); });
};

beforeEach(() => {
  root.setAttribute('data-hx-theme', 'dark');
  vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockReturnValue({ postMessage: post } as never);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); post.mockReset(); root.removeAttribute('data-hx-theme'); });

it('tells the scheme when the program has loaded and again when it changes, without another address', async () => {
  show(FILES);
  expect(post).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'hoody-theme-update', colorScheme: 'dark' }), 'https://p-c-files-1.n12.fixture.invalid');
  act(() => root.setAttribute('data-hx-theme', 'light'));
  await waitFor(() => expect(post).toHaveBeenLastCalledWith(expect.objectContaining({ colorScheme: 'light' }), 'https://p-c-files-1.n12.fixture.invalid'));
  expect(document.querySelector('iframe')!.getAttribute('src')).toBe(FILES);
});

it.each([
  ['a scheme set for the tile', `${FILES}&colorScheme=light`, false],
  ['a program that names no page to hear', 'https://p-c-code-1.n12.fixture.invalid/', false],
  ['a foreign page', FILES, true],
])('%s: no message', (_what, src, foreign) => {
  show(src, foreign);
  expect(post).not.toHaveBeenCalled();
});
