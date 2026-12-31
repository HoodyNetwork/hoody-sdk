// The floating action button: the end glyph is the one the header button would
// show (the action's own `glyph` when it names one, the plus for `icon: 'plus'`, the arrow otherwise), never a forced plus
// and never one read from the label's words. Collapsed to its glyph (content scrolled down) it shows its name as a tooltip on hover or focus; at full
// width the label is the name and no tip shows.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { Fab } from './PageHeader';

vi.mock('../ask', () => ({ useAskDock: () => ({ isOpen: false }) }));

let main: HTMLElement;
beforeEach(() => {
  boot();
  main = document.createElement('div');
  main.id = 'hub-main';
  document.body.appendChild(main);
});
afterEach(() => {
  main.remove();
});

async function mount(children: ReactNode) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

const glyphOf = () => document.querySelector('[data-hub-fab] [data-glyph-mark] [data-px]')?.getAttribute('data-px');

const scrollDown = () => {
  act(() => {
    main.scrollTop = 400;
    fireEvent.scroll(main);
  });
};

describe('Fab quiet', () => {
  it('a page with one accent already (header.primaryQuiet) floats its action as a quiet button', async () => {
    await mount(<Fab quiet action={{ label: 'New note', onPress: () => undefined }} />);
    expect(document.querySelector('[data-hub-fab] button')?.getAttribute('data-variant')).toBe('secondary');
  });
  it('without it the floating action is the primary', async () => {
    await mount(<Fab action={{ label: 'New note', onPress: () => undefined }} />);
    expect(document.querySelector('[data-hub-fab] button')?.getAttribute('data-variant')).toBe('primary');
  });
});

describe('Fab glyph', () => {
  it('an action that asks for the plus shows it, whatever its words', async () => {
    await mount(<Fab action={{ label: 'Get a computer', icon: 'plus', onPress: () => undefined }} />);
    expect(glyphOf()).toBe('plus');
  });

  it('an action that does not ask for it shows the arrow, also when its words start with "New"', async () => {
    await mount(<Fab action={{ label: 'New value', onPress: () => undefined }} />);
    expect(glyphOf()).toBe('arrow');
  });

  it("the action's own glyph wins", async () => {
    await mount(<Fab action={{ label: 'Add funds', glyph: 'dollar', onPress: () => undefined }} />);
    expect(glyphOf()).toBe('dollar');
  });
});

describe('Fab name tip', () => {
  it('collapsed, it shows its name as a tooltip on focus', async () => {
    await mount(<Fab action={{ label: 'Add funds', glyph: 'dollar', onPress: () => undefined }} />);
    scrollDown();
    expect(document.querySelector('[data-hub-fab]')!.className).toMatch(/fabSmall/);
    await userEvent.tab();
    const tip = await waitFor(() => screen.getByRole('tooltip'));
    expect(tip.textContent).toBe('Add funds');
    expect(tip.hasAttribute('data-hub-fab-tip')).toBe(true);
  });

  it('at full width the label is the name: no tip', async () => {
    await mount(<Fab action={{ label: 'Add funds', glyph: 'dollar', onPress: () => undefined }} />);
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Add funds' })).toHaveFocus();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('the button keeps one name in both states', async () => {
    await mount(<Fab action={{ label: 'New note', onPress: () => undefined }} />);
    expect(screen.getByRole('button', { name: 'New note' })).toBeTruthy();
    scrollDown();
    expect(screen.getByRole('button', { name: 'New note' })).toBeTruthy();
  });
});

describe('Fab collapse: only when the glyph names the action', () => {
  const isSmall = () => /fabSmall/.test(document.querySelector('[data-hub-fab]')!.className);

  it('a float whose glyph is the generic arrow keeps its label on scroll down', async () => {
    await mount(<Fab action={{ label: 'Share this realm', onPress: () => undefined }} />);
    scrollDown();
    expect(isSmall()).toBe(false);
  });

  it('an action with the plus collapses on scroll down', async () => {
    await mount(<Fab action={{ label: 'New key', icon: 'plus', onPress: () => undefined }} />);
    // The shell reads which of the two is drawn: the wide one keeps a band of its own, the shrunk one floats over the list.
    expect(document.querySelector('[data-hub-fab]')?.getAttribute('data-hub-fab')).toBe('');
    expect(document.documentElement).toHaveAttribute('data-shell-fab');
    expect(document.documentElement).not.toHaveAttribute('data-shell-fab-small');
    scrollDown();
    expect(isSmall()).toBe(true);
    expect(document.querySelector('[data-hub-fab]')?.getAttribute('data-hub-fab')).toBe('small');
    expect(document.documentElement).toHaveAttribute('data-shell-fab-small');
  });

  it('stays shrunk when the page is moved back to its new end by the room the shrunk button gives up, and grows on a real scroll up', async () => {
    let seen = 500;
    Object.defineProperties(main, { scrollHeight: { configurable: true, get: () => 900 }, clientHeight: { configurable: true, get: () => seen } });
    const to = (y: number) => act(() => { main.scrollTop = y; fireEvent.scroll(main); });
    await mount(<Fab action={{ label: 'New key', icon: 'plus', onPress: () => undefined }} />);
    to(400);
    expect(isSmall()).toBe(true);
    seen = 556;
    to(344);
    expect(isSmall()).toBe(true);
    to(300);
    expect(isSmall()).toBe(false);
  });

  it('decorative marks replace a named glyph and stay with their label on scroll', async () => {
    await mount(<Fab action={{ label: 'Add funds', glyph: 'dollar', marks: <svg />, onPress: () => undefined }} />);
    scrollDown();
    expect(isSmall()).toBe(false);
    expect(glyphOf()).toBeUndefined();
    expect(document.querySelector('[data-hub-fab] button')).toHaveAccessibleName('Add funds');
  });

  it('an own glyph other than the arrow collapses', async () => {
    await mount(<Fab action={{ label: 'Add funds', glyph: 'dollar', onPress: () => undefined }} />);
    scrollDown();
    expect(isSmall()).toBe(true);
  });

  it('an action that names the arrow as its own glyph keeps its label', async () => {
    await mount(<Fab action={{ label: 'Open', glyph: 'arrow', onPress: () => undefined }} />);
    scrollDown();
    expect(isSmall()).toBe(false);
  });
  it('a shrunk float whose action changes to an arrow-only one grows back at once, with no scroll', async () => {
    function Swap() {
      const [shares, setShares] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setShares(true)}>
            swap
          </button>
          <Fab action={shares ? { label: 'Share this realm', onPress: () => undefined } : { label: 'New key', icon: 'plus', onPress: () => undefined }} />
        </>
      );
    }
    await mount(<Swap />);
    scrollDown();
    expect(isSmall()).toBe(true);
    await act(async () => screen.getByText('swap').click());
    expect(isSmall()).toBe(false);
  });
});
