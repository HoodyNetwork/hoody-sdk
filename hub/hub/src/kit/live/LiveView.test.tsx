// A live view loads nothing until it is shown, has the same tools in the same order for every kind, and pauses by itself.
// drawn: what is loaded, where the focus goes after a press and what the bar offers exist only once the view is drawn.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AWAY_MS, IDLE_INSIDE_MS, IDLE_MS, sleepWhy, type Seen } from './asleep';
import { LiveView, type LiveKind, type LiveViewProps } from './LiveView';

const NOW = 100 * 60_000;
const seen = (over: Partial<Seen> = {}): Seen => ({ now: NOW, moved: NOW, focused: null, outSince: null, hiddenSince: null, ...over });
const KINDS: LiveKind[] = ['desktop', 'terminal', 'browser', 'app', 'vm'];

afterEach(() => vi.useRealTimers());

function view(over: Partial<LiveViewProps> = {}) {
  let drawn = 0;
  const all = { address: 'https://screen.example.com/', onBoard: vi.fn(), onPicture: vi.fn(), more: [{ id: 'again', label: 'Load again', onAction: vi.fn() }] };
  render(<LiveView kind="desktop" title="Desktop of atlas" {...all} {...over}>{() => { drawn++; return <iframe title="live" />; }}</LiveView>);
  return { ...all, drawn: () => drawn };
}
const show = () => fireEvent.click(screen.getByRole('button', { name: /^Show / }));
const names = () => [...screen.getByRole('group').querySelectorAll('button, a[href]')].map((b) => b.getAttribute('aria-label') ?? b.textContent);

describe('when it stops by itself', () => {
  it('goes on while somebody is there, and through a short look elsewhere', () => {
    expect(sleepWhy(seen())).toBeNull();
    expect(sleepWhy(seen({ outSince: NOW - AWAY_MS + 1, hiddenSince: NOW - AWAY_MS + 1 }))).toBeNull();
  });
  it('stops out of sight, behind another tab, and when nobody was there', () => {
    expect(sleepWhy(seen({ outSince: NOW - AWAY_MS }))).toBe('sight');
    expect(sleepWhy(seen({ hiddenSince: NOW - AWAY_MS }))).toBe('tab');
    expect(sleepWhy(seen({ moved: NOW - IDLE_MS }))).toBe('idle');
  });
  it('a view that is worked in stays longer, but not for ever', () => {
    const worked = { moved: NOW - IDLE_INSIDE_MS, focused: NOW - IDLE_MS };
    expect(sleepWhy(seen(worked))).toBeNull();
    expect(sleepWhy(seen({ ...worked, focused: NOW - IDLE_INSIDE_MS }))).toBe('idle');
  });
});

describe('LiveView', () => {
  it('draws nothing live until the press, then the tools; pausing takes the live thing away and gives the focus back', () => {
    const onPause = vi.fn();
    const v = view({ onPause });
    expect(v.drawn()).toBe(0);
    expect(screen.queryByRole('group')).toBeNull();
    show();
    expect(screen.getByTitle('live')).toBeInTheDocument();
    const pause = screen.getByRole('button', { name: 'Pause' });
    expect(pause).toHaveFocus();
    fireEvent.click(pause);
    expect(screen.queryByTitle('live')).toBeNull();
    expect(onPause).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /^Show / })).toHaveFocus();
  });

  it('has the same tools in the same order for every kind', () => {
    const rows = KINDS.map((kind) => {
      view({ kind, start: 'self' });
      const row = names();
      cleanup();
      return row;
    });
    expect(new Set(rows.map((r) => r.join('|'))).size).toBe(1);
    expect(rows[0]!.filter((n) => n !== 'Full size')).toEqual(['Pause', 'Open in a new tab', 'Put on Board', 'Take a picture', 'More']);
  });

  it('leaves out what a kind cannot do', () => {
    view({ start: 'self', address: undefined, onBoard: undefined, onPicture: undefined, more: undefined });
    expect(names().filter((n) => n !== 'Full size')).toEqual(['Pause']);
  });

  it('what cannot go on the Board now stays in its place, says why, and a press does nothing', () => {
    const v = view({ start: 'self', boardOff: 'atlas is in another realm.' });
    const board = screen.getByRole('button', { name: 'Put on Board' });
    expect(board).toHaveAttribute('aria-disabled', 'true');
    expect(board).toHaveAccessibleDescription(expect.stringContaining('atlas is in another realm.'));
    fireEvent.click(board);
    expect(v.onBoard).not.toHaveBeenCalled();
  });

  it('opened on purpose it starts by itself, and keeps its ways while it is paused', () => {
    view({ start: 'self' });
    expect(screen.getByTitle('live')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(names()).toEqual(['Open in a new tab', 'Put on Board', 'More']);
  });

  it('pauses by itself when nobody was there, says why, and does not take the focus', () => {
    vi.useFakeTimers();
    view();
    show();
    (document.activeElement as HTMLElement).blur();
    act(() => { vi.advanceTimersByTime(IDLE_MS + 6_000); });
    expect(screen.queryByTitle('live')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(/\S/);
    expect(document.body).toHaveFocus();
  });

  it('closed, it says nothing later: no picture is taken of what was left', () => {
    vi.useFakeTimers();
    const onPause = vi.fn();
    view({ start: 'self', onPause });
    cleanup();
    act(() => { vi.advanceTimersByTime(AWAY_MS + 1_000); });
    expect(onPause).not.toHaveBeenCalled();
  });

  it('full size: its signs have their words, Escape leads back to the sign that opened it, and it never comes back by itself', () => {
    const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
    const had = { showPopover: proto.showPopover, hidePopover: proto.hidePopover };
    proto.showPopover = vi.fn();
    proto.hidePopover = vi.fn();
    try {
      const at = (off?: LiveViewProps['off']) => <LiveView kind="desktop" title="Desktop of atlas" start="self" off={off} onPicture={vi.fn()}>{() => <iframe title="live" />}</LiveView>;
      const r = render(at());
      const frame = screen.getByRole('figure');
      const press = () => fireEvent.click(screen.getByRole('button', { name: 'Full size' }));
      press();
      expect(frame).toHaveAttribute('data-full');
      expect(screen.getByRole('button', { name: 'Back to the page' })).toHaveFocus();
      expect(screen.getByText('Take a picture')).toBeInTheDocument();
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(frame).not.toHaveAttribute('data-full');
      expect(screen.getByRole('button', { name: 'Full size' })).toHaveFocus();
      press();
      r.rerender(at({ state: 'stopped', face: 'atlas is off' }));
      r.rerender(at());
      expect(screen.getByTitle('live')).toBeInTheDocument();
      expect(frame).not.toHaveAttribute('data-full');
    } finally {
      for (const k of ['showPopover', 'hidePopover'] as const) if (had[k]) proto[k] = had[k]; else delete proto[k];
    }
  });

  it('while somebody has something to finish in it, it stays', () => {
    vi.useFakeTimers();
    view({ stay: true });
    show();
    act(() => { vi.advanceTimersByTime(IDLE_INSIDE_MS + 6_000); });
    expect(screen.getByTitle('live')).toBeInTheDocument();
  });

  it('a place opened to work or watch in it is not cut off after a while; behind another tab it still pauses', () => {
    vi.useFakeTimers();
    view({ start: 'self' });
    act(() => { vi.advanceTimersByTime(IDLE_INSIDE_MS * 2); });
    expect(screen.getByTitle('live')).toBeInTheDocument();
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => { document.dispatchEvent(new Event('visibilitychange')); vi.advanceTimersByTime(AWAY_MS + 6_000); });
    expect(screen.queryByTitle('live')).toBeNull();
    hidden.mockRestore();
  });

  it('a press on its row elsewhere shows it, also when it stood there calm or was paused; no press does not', () => {
    const at = (presses: number) => <LiveView kind="terminal" title="Terminal of atlas" start={presses ? 'self' : 'press'} presses={presses}>{() => <iframe title="live" />}</LiveView>;
    const r = render(at(0));
    expect(screen.queryByTitle('live')).toBeNull();
    r.rerender(at(1));
    expect(screen.getByTitle('live')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    r.rerender(at(1));
    expect(screen.queryByTitle('live')).toBeNull();
    r.rerender(at(2));
    expect(screen.getByTitle('live')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    // Another row was pressed: this one stays as it is.
    r.rerender(at(0));
    expect(screen.queryByTitle('live')).toBeNull();
  });

  it('where a press shows it, what was off comes back at rest', () => {
    const at = (off?: LiveViewProps['off']) => <LiveView kind="desktop" title="Desktop of atlas" off={off}>{() => <iframe title="live" />}</LiveView>;
    const r = render(at());
    show();
    expect(screen.getByTitle('live')).toBeInTheDocument();
    r.rerender(at({ state: 'starting', face: 'atlas restarts' }));
    r.rerender(at());
    expect(screen.queryByTitle('live')).toBeNull();
    expect(screen.getByRole('button', { name: /^Show / })).toBeInTheDocument();
  });

  it('who leaves the frame after a long time in it was there until then', () => {
    vi.useFakeTimers();
    view();
    show();
    const inside = vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    act(() => { screen.getByTitle('live').focus(); });
    act(() => { vi.advanceTimersByTime(IDLE_MS * 2); });
    inside.mockReturnValue(false);
    act(() => { vi.advanceTimersByTime(IDLE_MS - 10_000); });
    expect(screen.getByTitle('live')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(20_000); });
    expect(screen.queryByTitle('live')).toBeNull();
    inside.mockRestore();
  });

  it('something else in its place takes the live thing away, and gives it back', () => {
    const at = (over: string | null) => <LiveView kind="desktop" title="Desktop of atlas" start="self" over={over}>{() => <iframe title="live" />}</LiveView>;
    const r = render(at(null));
    r.rerender(at('All programs'));
    expect(screen.queryByTitle('live')).toBeNull();
    expect(screen.getByText('Paused')).toBeInTheDocument();
    r.rerender(at(null));
    expect(screen.getByTitle('live')).toBeInTheDocument();
  });

  it('a thing that is off shows its own words, never the press or a live frame', () => {
    const v = view({ start: 'self', off: { state: 'stopped', face: <p>atlas is off</p> } });
    expect(v.drawn()).toBe(0);
    expect(screen.getByText('atlas is off')).toBeInTheDocument();
    // The words say it already: the bar does not repeat them.
    expect(screen.queryByText('Stopped')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('a computer that is paused is not said to be stopped', () => {
    const v = view({ start: 'self', off: { state: 'paused', face: <p>atlas is paused</p> } });
    expect(v.drawn()).toBe(0);
    expect(screen.getByText('atlas is paused')).toBeInTheDocument();
    expect(screen.queryByText('Stopped')).toBeNull();
    // Where a list hides the words, the bar has them.
    cleanup();
    view({ start: 'self', over: <p>the list</p>, off: { state: 'paused', face: <p>atlas is paused</p> } });
    expect(screen.getByText('Paused')).toBeInTheDocument();
  });

  it('behind the words stands the last picture, else the wallpaper; a terminal and a VM never show the wallpaper', () => {
    const wall = () => document.querySelector('[data-tone]');
    const off = { state: 'stopped' as const, face: <p>atlas is off</p> };
    view();
    expect(wall()).toHaveAttribute('data-tone', 'rest');
    cleanup();
    view({ off });
    expect(wall()).toHaveAttribute('data-tone', 'off');
    cleanup();
    view({ off, last: { url: 'blob:x', at: NOW } });
    expect(wall()).toBeNull();
    expect(document.querySelector('img')).toHaveAttribute('src', 'blob:x');
    expect(screen.getByText(/^Last picture from /)).toBeInTheDocument();
    expect(screen.queryByText('Stopped')).toBeNull();
    for (const over of [{ kind: 'terminal' as const }, { kind: 'vm' as const }, { wallpaper: false }]) {
      cleanup();
      view(over);
      expect(wall()).toBeNull();
    }
  });

  it('says it starts until its picture stands', () => {
    view({ start: 'self', opening: true });
    expect(screen.getByText('Starting')).toBeInTheDocument();
  });
});
