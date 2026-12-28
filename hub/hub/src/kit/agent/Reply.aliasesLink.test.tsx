// Vitest: a written answer that holds a link to a computer's Aliases. Pressed in a chat it asks the Hub for exactly that place, inside
// the Hub; the same link with anything that acts in it asks for the place alone.
import { fireEvent, render, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LinkHost, type LinkHostValue } from './linkHost';
import { Prose } from './Reply';

const PLACE = '/computers?sel=atlas.0000000000a1&tab=ports&at=aliases';
const hub = (path: string) => `${window.location.origin}/auth/home#${path}`;

let unmount: (() => void) | null = null;
afterEach(() => { unmount?.(); unmount = null; vi.restoreAllMocks(); });

/** What pressing the one link of an answer opens in the Hub. */
function pressed(text: string): string[] {
  const openHub = vi.fn<(path: string) => void>();
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  const host: LinkHostValue = { realm: 'global', lives: null, runs: null, computers: null, openHub };
  const root = document.body.appendChild(document.createElement('div'));
  const r = render(<LinkHost value={host}><Prose text={text} marks /></LinkHost>, { baseElement: root });
  unmount = () => { r.unmount(); root.remove(); };
  const press = [...within(root).queryAllByRole('link'), ...within(root).queryAllByRole('button')].filter((el) => !/^(?:Copy|More)/.test(el.getAttribute('aria-label') ?? ''));
  expect(press).toHaveLength(1);
  fireEvent.click(press[0]!);
  expect(open).not.toHaveBeenCalled();
  return openHub.mock.calls.map(([path]) => path);
}

describe("a link to a computer's Aliases in an answer", () => {
  it('opens exactly there', () => {
    expect(pressed(`Free one of them here: [Aliases of atlas](${hub(PLACE)}).`)).toEqual([PLACE]);
  });
  it('with something that acts in it, the place alone', () => {
    expect(pressed(`Free one of them here: [Aliases of atlas](${hub(`${PLACE}&alias=new&open_realm=all`)}).`)).toEqual([PLACE]);
  });
  it("behind a script's view, which runs the script, it is no way there", () => {
    const query = PLACE.slice(PLACE.indexOf('?'));
    expect(pressed(`See [Aliases](${hub(`/board/open/atlas.00a1/script/deploy${query}`)}).`)).toEqual(['/scripts']);
    expect(pressed(`See [Aliases](${hub(`/computers/../board/open/atlas.00a1/script/deploy${query}`)}).`)).toEqual(['/scripts']);
  });
});
