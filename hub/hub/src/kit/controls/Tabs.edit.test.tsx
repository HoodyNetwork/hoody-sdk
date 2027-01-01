// Vitest: editable Tabs (as on the Board): rename by double-click, F2 or the menu; reorder by drag, by
// Alt+Shift+Arrow and by the menu's Move left/right (mouse, keyboard and touch parity); a per-tab ⋯ menu.
import { act, cleanup, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { installTypingStays } from '../overlays/typingStays';
import { Tabs } from './Tabs';

const VIEWS = [
  { id: 'a', label: 'Overview' },
  { id: 'b', label: 'Builds' },
  { id: 'c', label: 'Logs' },
];

function setup(extra: { menu?: (id: string) => { id: string; label: string; onAction: () => void }[] } = {}) {
  const onRename = vi.fn();
  const onMove = vi.fn();
  render(<Tabs label="Board" items={VIEWS} value="a" edit={{ onRename, onMove, ...extra }} />);
  return { onRename, onMove };
}

describe('Tabs, editable', () => {
  it('a double-click renames in place; Enter keeps the new name', async () => {
    const { onRename } = setup();
    await userEvent.dblClick(screen.getByText('Builds'));
    const input = screen.getByRole('textbox', { name: /Rename Builds/ });
    await userEvent.clear(input);
    await userEvent.type(input, 'Deploys{Enter}');
    expect(onRename).toHaveBeenCalledWith('b', 'Deploys');
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('F2 on the focused tab renames; Escape drops the edit; an empty or unchanged name sends nothing', async () => {
    const { onRename } = setup();
    screen.getByRole('tab', { name: 'Overview' }).focus();
    await userEvent.keyboard('{F2}');
    const input = screen.getByRole('textbox', { name: /Rename Overview/ });
    await userEvent.type(input, 'x{Escape}');
    expect(screen.queryByRole('textbox')).toBeNull();
    screen.getByRole('tab', { name: 'Overview' }).focus();
    await userEvent.keyboard('{F2}');
    await userEvent.clear(screen.getByRole('textbox'));
    await userEvent.keyboard('{Enter}');
    screen.getByRole('tab', { name: 'Overview' }).focus();
    await userEvent.keyboard('{F2}{Enter}');
    expect(onRename).not.toHaveBeenCalled();
  });

  it('Alt+Shift+Arrow moves the focused tab one place; never past either end', async () => {
    const { onMove } = setup();
    screen.getByRole('tab', { name: 'Overview' }).focus();
    await userEvent.keyboard('{Alt>}{Shift>}{ArrowRight}{/Shift}{/Alt}');
    expect(onMove).toHaveBeenLastCalledWith('a', 1);
    await userEvent.keyboard('{Alt>}{Shift>}{ArrowLeft}{/Shift}{/Alt}');
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  });

  // The direction is the computed one (jsdom does not derive it from `dir`, so the style says it).
  const rightToLeft = () => {
    document.documentElement.style.direction = 'rtl';
    return () => { document.documentElement.style.direction = ''; };
  };

  it('right to left, Alt+Shift+Arrow still moves the tab toward the side the arrow names', async () => {
    const undo = rightToLeft();
    try {
      const { onMove } = setup();
      // The first tab is the rightmost one: nothing lies to its right, and the tab to its left is the next.
      screen.getByRole('tab', { name: 'Overview' }).focus();
      await userEvent.keyboard('{Alt>}{Shift>}{ArrowRight}{/Shift}{/Alt}');
      expect(onMove).not.toHaveBeenCalled();
      await userEvent.keyboard('{Alt>}{Shift>}{ArrowLeft}{/Shift}{/Alt}');
      expect(onMove).toHaveBeenLastCalledWith('a', 1);
    } finally {
      undo();
    }
  });

  it('right to left, the menu moves the same way: Move right is off on the first tab, Move left goes to the next place, each arrow drawn toward its side', async () => {
    const glyphs = async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Tab actions: Overview' }));
      const menu = await screen.findByRole('menu');
      const left = within(menu).getByRole('menuitem', { name: /Move left/ });
      const right = within(menu).getByRole('menuitem', { name: /Move right/ });
      return { left, right, leftArt: left.querySelector('svg')?.innerHTML, rightArt: right.querySelector('svg')?.innerHTML };
    };
    const first = setup();
    const ltr = await glyphs();
    expect(ltr.leftArt).toBeTruthy();
    expect(ltr.leftArt).not.toBe(ltr.rightArt);
    expect(ltr.left).toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{Escape}');
    cleanup();
    expect(first.onMove).not.toHaveBeenCalled();
    const undo = rightToLeft();
    try {
      const { onMove } = setup();
      const rtl = await glyphs();
      expect(rtl.right).toHaveAttribute('aria-disabled', 'true');
      expect(rtl.left).not.toHaveAttribute('aria-disabled', 'true');
      // The menu's sign mirrors right to left (overlays/MenuSign), so the one drawn for "left" is the other arrow, mirrored once.
      expect(rtl.leftArt).toBe(ltr.rightArt);
      expect(rtl.rightArt).toBe(ltr.leftArt);
      expect(rtl.left.querySelector('svg')).toHaveAttribute('data-icon-mirror');
      await userEvent.click(rtl.left);
      expect(onMove).toHaveBeenCalledWith('a', 1);
    } finally {
      undo();
    }
  });

  it("the ⋯ menu of the open tab renames and moves, and carries the page's own items", async () => {
    const dup = vi.fn();
    const { onMove } = setup({ menu: (id) => [{ id: 'dup', label: `Duplicate ${id}`, onAction: dup }] });
    await userEvent.click(screen.getByRole('button', { name: 'Tab actions: Overview' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: /Rename/ })).toBeInTheDocument();
    expect(within(menu).getByRole('menuitem', { name: /Move left/ })).toHaveAttribute('aria-disabled', 'true');
    expect(within(menu).getByRole('menuitem', { name: /Duplicate a/ })).toBeInTheDocument();
    await userEvent.click(within(menu).getByRole('menuitem', { name: /Move right/ }));
    expect(onMove).toHaveBeenCalledWith('a', 1);
  });

  it('a right-click (a long press on touch) opens the menu of the tab under it', async () => {
    const { onRename } = setup();
    fireEvent.contextMenu(screen.getByText('Logs'));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: /Move right/ })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(within(menu).getByRole('menuitem', { name: /Rename/ }));
    const input = await screen.findByRole('textbox', { name: /Rename Logs/ });
    await userEvent.type(input, ' 2{Enter}');
    expect(onRename).toHaveBeenCalledWith('c', 'Logs 2');
  });

  it('a tab dropped on the far half of another takes its place', () => {
    const { onMove } = setup();
    const data = { setData: vi.fn(), getData: vi.fn(), effectAllowed: '', dropEffect: '' };
    // happy-dom has no DragEvent and draws no boxes: x 0 is the far half of a zero-width tab.
    const at = (kind: 'dragOver' | 'drop') => {
      const ev = createEvent[kind](screen.getByText('Logs'), { dataTransfer: data });
      Object.defineProperty(ev, 'clientX', { value: 0 });
      fireEvent(screen.getByText('Logs'), ev);
    };
    fireEvent.dragStart(screen.getByText('Overview'), { dataTransfer: data });
    at('dragOver');
    at('drop');
    expect(onMove).toHaveBeenCalledWith('a', 2);
  });

  it('without `edit` the bar stays plain: no ⋯, no rename, nothing draggable', async () => {
    render(<Tabs label="Board" items={VIEWS} value="a" />);
    expect(screen.queryByRole('button', { name: /Tab actions/ })).toBeNull();
    await userEvent.dblClick(screen.getByText('Builds'));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText('Builds').closest('[draggable="true"]')).toBeNull();
  });

  it('focus comes back to the open tab after a rename ends, and the field is not inside a tab', async () => {
    setup();
    await userEvent.dblClick(screen.getByText('Builds'));
    const input = screen.getByRole('textbox', { name: /Rename Builds/ });
    expect(input.closest('[role="tab"]')).toBeNull();
    await userEvent.type(input, '{Enter}');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Overview' })));
    screen.getByRole('tab', { name: 'Overview' }).focus();
    await userEvent.keyboard('{F2}{Escape}');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Overview' })));
  });

  it('a frame that takes the keyboard in the middle of a name: the rename goes on, and the whole name is kept once', async () => {
    const stop = installTypingStays();
    const frame = document.body.appendChild(document.createElement('iframe'));
    frame.tabIndex = 0;
    try {
      const { onRename } = setup();
      await userEvent.dblClick(screen.getByText('Builds'));
      const input = screen.getByRole('textbox', { name: /Rename Builds/ });
      await userEvent.keyboard('Dep');
      act(() => frame.focus());
      await waitFor(() => expect(document.activeElement).toBe(input));
      await userEvent.keyboard('loys');
      expect(input).toHaveValue('Deploys');
      expect(onRename).not.toHaveBeenCalled();
      await userEvent.keyboard('{Enter}');
      expect(onRename.mock.calls).toEqual([['b', 'Deploys']]);
    } finally { frame.remove(); stop(); }
  });

  it('leaving the field for nothing in particular keeps the name', async () => {
    const { onRename } = setup();
    await userEvent.dblClick(screen.getByText('Builds'));
    await userEvent.keyboard('Deploys');
    act(() => screen.getByRole('textbox').blur());
    await waitFor(() => expect(onRename.mock.calls).toEqual([['b', 'Deploys']]));
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('a menu opened on a tab gives focus back to the open tab, never the ⋯ button or another tab', async () => {
    setup();
    fireEvent.contextMenu(screen.getByText('Logs'));
    await screen.findByRole('menu');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Overview' })));
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
  });
});
