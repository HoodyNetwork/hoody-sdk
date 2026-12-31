// One step in the command search, by mouse or by key, draws only the rows it changes: the one that was active and the one
// that is. React Aria's own Menu draws all of them (LongMenu.tsx says why), about a hundred, twice a step. And
// the menu as a whole hears of a step once, not a second time when the field is told the active row.
// It counts drawings and never a time.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as ReactAria from 'react-aria';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PageManifest } from '@kit/page';
import { CommandPalette } from './CommandPalette';

const drawn = vi.hoisted(() => ({ keys: [] as string[] }));
vi.mock('react-aria', async (load) => {
  const real = await load<typeof ReactAria>();
  return {
    ...real,
    // Asked once each time a row is drawn.
    useMenuItem: (...a: Parameters<typeof real.useMenuItem>) => {
      drawn.keys.push(String(a[0].key));
      return real.useMenuItem(...a);
    },
  };
});

const ROWS = 40;
const pages = [
  {
    id: 'keys',
    path: '/keys',
    title: 'title',
    strings: { title: 'Keys', ...Object.fromEntries(Array.from({ length: ROWS - 1 }, (_, i) => [`cmd.${i}`, `Command ${i}`])) },
    status: 'ready',
    nav: { icon: 'home', group: 'main' },
    commands: Array.from({ length: ROWS - 1 }, (_, i) => ({ id: `c${i}`, label: `cmd.${i}`, to: `/keys?c=${i}` })),
  },
] as unknown as PageManifest[];

async function open() {
  const onOpenChange = vi.fn();
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <CommandPalette pages={pages} isOpen onOpenChange={onOpenChange} /> }),
    history: createMemoryHistory({ initialEntries: ['/home'] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  const field = screen.getByRole('searchbox');
  // The pages and all their commands: the long list.
  await userEvent.click(field);
  drawn.keys = [];
  await userEvent.click(screen.getByText('Pages and settings'));
  return { field, onOpenChange, navigate: vi.spyOn(router, 'navigate') };
}

const rows = () => screen.getAllByRole('menuitem');
const active = () => rows().filter((r) => r.dataset.focused === 'true');

describe('one step in the command search', () => {
  beforeEach(() => { drawn.keys = []; });

  it('by an arrow key draws only the row left and the row reached', async () => {
    const { field } = await open();
    expect(rows().length).toBeGreaterThanOrEqual(ROWS);
    expect(rows().filter((r) => !drawn.keys.includes(r.dataset.key!)), 'every row is drawn by MenuRow').toEqual([]);
    await userEvent.keyboard('{ArrowDown}');
    for (let step = 1; step <= 5; step++) {
      const from = active()[0]!;
      drawn.keys = [];
      await userEvent.keyboard('{ArrowDown}');
      const to = active();
      expect(to).toHaveLength(1);
      expect(to[0]).toBe(rows()[rows().indexOf(from) + 1]);
      expect(field.getAttribute('aria-activedescendant')).toBe(to[0]!.id);
      expect(new Set(drawn.keys)).toEqual(new Set([from.dataset.key, to[0]!.dataset.key]));
    }
  });

  it('by the mouse draws only the row left and the row reached, and Enter runs the one reached', async () => {
    const { field, navigate, onOpenChange } = await open();
    await userEvent.hover(rows()[3]!);
    expect(active()).toEqual([rows()[3]]);
    drawn.keys = [];
    await userEvent.hover(rows()[9]!);
    expect(active()).toEqual([rows()[9]]);
    expect(field.getAttribute('aria-activedescendant')).toBe(rows()[9]!.id);
    expect(new Set(drawn.keys)).toEqual(new Set([rows()[3]!.dataset.key, rows()[9]!.dataset.key]));
    const to = `/keys?c=${rows()[9]!.dataset.key!.split(':c')[1]}`;
    await userEvent.keyboard('{Enter}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(navigate.mock.calls[0]?.[0]).toMatchObject({ href: to });
  });

  it('a press on a row that was not drawn again runs what the search does now, once', async () => {
    const { navigate } = await open();
    await userEvent.keyboard('{ArrowDown}');
    const row = rows()[7]!;
    fireEvent.click(row);
    expect(navigate).toHaveBeenCalledTimes(1);
  });
});
