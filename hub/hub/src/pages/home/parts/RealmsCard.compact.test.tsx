// Your realms under a theme's footprint. At xs the compact form: no level rows; the realm shown is one button
// that opens the switch (every realm, All realms first, the shown one marked; choosing another switches, the shown one
// does nothing). At s, or with no footprint, the level rows as before.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { WidgetFootprint, type CardFootprint } from '@kit';

const setRealm = vi.fn();
const A = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const B = 'bbbbbbbbbbbbbbbbbbbbbbb2';
/** A realm the shell shows that the (partial) list does not hold. */
const C = 'ccccccccccccccccccccccc3';
const fx = vi.hoisted(() => ({ selected: 'aaaaaaaaaaaaaaaaaaaaaaa1' }));

vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useShellData: () => ({ setRealm }) }));
vi.mock('@core', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useRealms: () => ({
    selected: fx.selected,
    pinned: null,
    rows: [
      { id: A, name: { text: 'Personal' }, tint: 'red', computers: 3 },
      { id: B, name: { text: 'Studio' }, tint: '', computers: null },
    ],
  }),
}));

import { RealmsCard } from './RealmsCard';

const draw = (fp?: CardFootprint) => render(<WidgetFootprint.Provider value={fp}><RealmsCard title="Your realms" /></WidgetFootprint.Provider>);

beforeEach(() => {
  setRealm.mockReset();
  fx.selected = A;
});

describe('RealmsCard: the compact switch', () => {
  it('xs: no level rows; the shown realm is the one button', () => {
    const { container } = draw('xs');
    expect(container.querySelectorAll('button[data-realm]')).toHaveLength(0);
    const buttons = within(container).getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]!.textContent).toContain('Personal');
  });

  it('xs: the button opens every realm; another switches, the shown one does nothing', async () => {
    draw('xs');
    await userEvent.click(screen.getByRole('button'));
    const items = within(await screen.findByRole('menu')).getAllByRole('menuitemcheckbox');
    expect(items.map((i) => i.textContent)).toEqual([expect.stringContaining('All realms'), expect.stringContaining('Personal'), expect.stringContaining('Studio')]);
    expect(items.map((i) => i.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false']);
    await userEvent.click(items[2]!);
    expect(setRealm).toHaveBeenCalledWith(B);
  });

  it('xs: a shown realm missing from a partial list keeps its own name, never "All realms"', () => {
    fx.selected = C;
    const { container } = draw('xs');
    const button = within(container).getByRole('button');
    expect(button.textContent).not.toContain('All realms');
    // Its short name (the id's start and end), as the top-bar realm menu shows a realm with no alias.
    expect(button.textContent).toContain(C.slice(-4));
  });

  it('s, and no footprint: the level rows', () => {
    for (const fp of ['s', undefined] as const) {
      const { container, unmount } = draw(fp);
      expect(container.querySelectorAll('button[data-realm]')).toHaveLength(3);
      unmount();
    }
  });
});
