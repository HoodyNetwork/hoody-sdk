// Vitest: a tab's warning (TabItem.warn). The warned tab shows a warn icon in the warning tone after its label, its
// sentence is the tab's accessible description, and the kit tooltip shows it on keyboard focus and after a resting
// pointer's delay, never at once on hover; the pointer can move onto the tip (WCAG 1.4.13); Escape shuts the tip only.
// A tab without `warn` gets none of it, and the label (the tab's name) is unchanged.
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { TOOLTIP_DELAY_MS } from './Button';
import { Tabs } from './Tabs';

const WARN = 'No access rules: anyone with the address can open its programs.';
const ITEMS = [
  { id: 'a', label: 'Overview' },
  { id: 'b', label: 'Permissions', warn: WARN },
];

describe('Tabs warn', () => {
  it('marks only the warned tab, describes it, and keeps its name', () => {
    render(<Tabs label="Computer" items={ITEMS} />);
    const warned = screen.getByRole('tab', { name: 'Permissions' });
    const plain = screen.getByRole('tab', { name: 'Overview' });
    expect(warned).toHaveAccessibleDescription(WARN);
    expect(plain).not.toHaveAttribute('aria-describedby');
    const icon = warned.querySelector('svg');
    expect(icon, 'a warn icon on the warned tab').not.toBeNull();
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon?.getAttribute('class') ?? '').toMatch(/toneWarn/);
    expect(plain.querySelector('svg')).toBeNull();
    expect(warned.textContent).toBe('Permissions');
  });

  it('keyboard focus shows the tip; Escape hides it', async () => {
    render(<Tabs label="Computer" items={ITEMS} />);
    await userEvent.tab();
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveFocus();
    expect(screen.queryByRole('tooltip')).toBeNull();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Permissions' })).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent(WARN);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('a resting pointer shows the tip after the delay; it stays while the pointer moves onto it, and goes after it leaves', async () => {
    // React Aria's tooltips share one warm-up: an earlier test's tip shown within its cooldown would make this one instant.
    await new Promise((r) => setTimeout(r, 700));
    vi.useFakeTimers();
    try {
      render(<Tabs label="Computer" items={ITEMS} />);
      const warned = screen.getByRole('tab', { name: 'Permissions' });
      fireEvent.pointerEnter(warned, { pointerType: 'mouse' });
      fireEvent.mouseEnter(warned);
      expect(screen.queryByRole('tooltip')).toBeNull();
      act(() => vi.advanceTimersByTime(TOOLTIP_DELAY_MS + 50));
      const tip = screen.getByRole('tooltip');
      expect(tip).toHaveTextContent(WARN);
      // Off the tab and onto the tip in one move (WCAG 1.4.13 hoverable): a browser enters the tip before the tab hears
      // it was left. It stays.
      fireEvent.pointerEnter(tip, { pointerType: 'mouse' });
      fireEvent.mouseEnter(tip);
      fireEvent.pointerLeave(warned, { pointerType: 'mouse' });
      fireEvent.mouseLeave(warned);
      act(() => vi.advanceTimersByTime(600));
      expect(screen.getByRole('tooltip')).toHaveTextContent(WARN);
      // Off the tip: it goes after the close delay.
      fireEvent.pointerLeave(screen.getByRole('tooltip'), { pointerType: 'mouse' });
      fireEvent.mouseLeave(screen.getByRole('tooltip'));
      act(() => vi.advanceTimersByTime(600));
      expect(screen.queryByRole('tooltip')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Escape shuts the tip and goes no further; inside a dialog it lets the dialog have it', async () => {
    const seen: string[] = [];
    const onKey = (e: KeyboardEvent) => seen.push(`${e.key}:${e.defaultPrevented ? 'prevented' : 'open'}`);
    window.addEventListener('keydown', onKey);
    try {
      const { unmount } = render(<Tabs label="Computer" items={ITEMS} />);
      await userEvent.tab();
      await userEvent.keyboard('{ArrowRight}');
      await screen.findByRole('tooltip');
      await userEvent.keyboard('{Escape}');
      expect(screen.queryByRole('tooltip')).toBeNull();
      expect(seen.filter((k) => k.startsWith('Escape'))).toEqual([]);
      unmount();
      render(
        <div role="dialog" aria-label="Computer">
          <Tabs label="Computer" items={ITEMS} />
        </div>,
      );
      await userEvent.tab();
      await userEvent.keyboard('{ArrowRight}');
      await screen.findByRole('tooltip');
      await userEvent.keyboard('{Escape}');
      expect(screen.queryByRole('tooltip')).toBeNull();
      expect(seen).toContain('Escape:open');
    } finally {
      window.removeEventListener('keydown', onKey);
    }
  });

  it('a tab that loses its warning takes its tip away at once', async () => {
    const { rerender } = render(<Tabs label="Computer" items={ITEMS} />);
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    await screen.findByRole('tooltip');
    rerender(<Tabs label="Computer" items={[{ id: 'a', label: 'Overview' }, { id: 'b', label: 'Permissions' }]} />);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Permissions' })).not.toHaveAttribute('aria-describedby');
  });

  it('a pointer that leaves the tab and crosses the gap for 100 ms still finds the tip there, and it stays', async () => {
    await new Promise((r) => setTimeout(r, 700));
    vi.useFakeTimers();
    try {
      render(<Tabs label="Computer" items={ITEMS} />);
      const warned = screen.getByRole('tab', { name: 'Permissions' });
      fireEvent.pointerEnter(warned, { pointerType: 'mouse' });
      fireEvent.mouseEnter(warned);
      act(() => vi.advanceTimersByTime(TOOLTIP_DELAY_MS + 50));
      const tip = screen.getByRole('tooltip');
      // Off the tab, on neither for 100 ms (the 6 px between them): the tooltip's close delay keeps it.
      fireEvent.pointerLeave(warned, { pointerType: 'mouse' });
      fireEvent.mouseLeave(warned);
      act(() => vi.advanceTimersByTime(100));
      expect(screen.getByRole('tooltip'), 'still there while the pointer crosses the gap').toBeInTheDocument();
      fireEvent.pointerEnter(tip, { pointerType: 'mouse' });
      fireEvent.mouseEnter(tip);
      act(() => vi.advanceTimersByTime(1000));
      expect(screen.getByRole('tooltip')).toHaveTextContent(WARN);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a tip shut under a resting pointer (Escape) does not stay stuck: the next tip goes when the pointer leaves the tab', async () => {
    await new Promise((r) => setTimeout(r, 700));
    vi.useFakeTimers();
    try {
      render(<Tabs label="Computer" items={ITEMS} />);
      const warned = screen.getByRole('tab', { name: 'Permissions' });
      fireEvent.pointerEnter(warned, { pointerType: 'mouse' });
      fireEvent.mouseEnter(warned);
      act(() => vi.advanceTimersByTime(TOOLTIP_DELAY_MS + 50));
      const tip = screen.getByRole('tooltip');
      fireEvent.pointerEnter(tip, { pointerType: 'mouse' });
      fireEvent.mouseEnter(tip);
      fireEvent.pointerLeave(warned, { pointerType: 'mouse' });
      fireEvent.mouseLeave(warned);
      act(() => vi.advanceTimersByTime(100));
      // Dismissed with the pointer on it (WCAG 1.4.13): the tip goes away under the pointer, so no leave is ever heard.
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(screen.queryByRole('tooltip')).toBeNull();
      act(() => vi.advanceTimersByTime(2000));
      // Later the pointer rests on the tab again, then leaves it for elsewhere.
      fireEvent.pointerEnter(warned, { pointerType: 'mouse' });
      fireEvent.mouseEnter(warned);
      act(() => vi.advanceTimersByTime(TOOLTIP_DELAY_MS + 50));
      expect(screen.getByRole('tooltip')).toHaveTextContent(WARN);
      fireEvent.pointerLeave(warned, { pointerType: 'mouse' });
      fireEvent.mouseLeave(warned);
      act(() => vi.advanceTimersByTime(1500));
      expect(screen.queryByRole('tooltip'), 'tip stuck open after the pointer left the tab').toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('no warn, no icon, no tip', async () => {
    render(<Tabs label="Computer" items={[{ id: 'a', label: 'Overview' }, { id: 'b', label: 'Permissions' }]} />);
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Permissions' }).querySelector('svg')).toBeNull();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});
