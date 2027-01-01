import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import { Activity } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Icon } from '../icons';
import { Toaster, closeToast, showToast } from './Toast';
import { toastQueue, toastStays } from './Toast.store';
import { GATHER_MS, useRestartNotice, useStood } from './restartNotice';

const open: string[] = [];
const show = (...args: Parameters<typeof showToast>) => {
  const key = showToast(...args);
  open.push(key);
  return key;
};
afterEach(() => {
  for (const k of open.splice(0)) act(() => closeToast(k));
});

const press = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

describe('Toast: a sticky Check again', () => {
  it('stays open while the read-back runs and closes once it answers', async () => {
    let answer: (v: boolean) => void = () => undefined;
    render(<Toaster />);
    act(() => {
      show({ tone: 'unknown', title: 'This may have gone through', action: { label: 'Check again', onAction: () => new Promise<boolean>((r) => (answer = r)) } });
    });
    await press('Check again');
    expect(screen.getByText('This may have gone through')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check again' })).toHaveAttribute('data-pending', 'true');
    await act(async () => answer(true));
    expect(screen.queryByText('This may have gone through')).toBeNull();
  });

  it('a read-back that fails (offline) keeps the toast, says the check got no answer, and can run again', async () => {
    let calls = 0;
    render(<Toaster />);
    act(() => {
      show({
        tone: 'unknown',
        title: 'This may have gone through',
        action: {
          label: 'Check again',
          onAction: () => {
            calls += 1;
            return Promise.reject(new Error('offline'));
          },
        },
      });
    });
    await press('Check again');
    expect(screen.getByText('This may have gone through')).toBeInTheDocument();
    expect(screen.getByText("Couldn't check: no answer. Try again when you're back online.")).toBeInTheDocument();
    const btn = screen.getByRole('button', { name: 'Check again' });
    expect(btn).not.toHaveAttribute('data-pending', 'true');
    await press('Check again');
    expect(calls).toBe(2);
  });

  it.each([
    ['false (the read could not prove it)', false, true],
    ['nothing (no proof either way)', undefined, false],
  ])('a read-back that resolves %s keeps the toast and its Check again ready', async (_, value, saysNoAnswer) => {
    let calls = 0;
    render(<Toaster />);
    act(() => {
      show({
        tone: 'unknown',
        title: 'This may have gone through',
        action: {
          label: 'Check again',
          onAction: () => {
            calls += 1;
            return Promise.resolve(value);
          },
        },
      });
    });
    await press('Check again');
    expect(screen.getByText('This may have gone through')).toBeInTheDocument();
    const line = screen.queryByText("Couldn't check: no answer. Try again when you're back online.");
    if (saysNoAnswer) expect(line).toBeInTheDocument();
    else expect(line).toBeNull();
    expect(screen.getByRole('button', { name: 'Check again' })).not.toHaveAttribute('data-pending', 'true');
    await press('Check again');
    expect(calls).toBe(2);
  });

  it.each([
    ['nothing', undefined, false],
    ['false', false, true],
  ])('a Check again that returns %s at once (no promise) keeps the unknown toast', async (_, value, saysNoAnswer) => {
    render(<Toaster />);
    act(() => {
      show({ tone: 'unknown', title: 'This may have gone through', action: { label: 'Check again', onAction: () => value } });
    });
    await press('Check again');
    expect(screen.getByText('This may have gone through')).toBeInTheDocument();
    const line = screen.queryByText("Couldn't check: no answer. Try again when you're back online.");
    if (saysNoAnswer) expect(line).toBeInTheDocument();
    else expect(line).toBeNull();
  });

  it('a Check again that returns true at once closes the unknown toast', async () => {
    render(<Toaster />);
    act(() => {
      show({ tone: 'unknown', title: 'This may have gone through', action: { label: 'Check again', onAction: () => true } });
    });
    await press('Check again');
    expect(screen.queryByText('This may have gone through')).toBeNull();
  });

  it('a non-check toast whose action resolves closes once it answers', async () => {
    render(<Toaster />);
    act(() => {
      show({ title: 'Removed', action: { label: 'Undo', onAction: () => Promise.resolve() } });
    });
    await press('Undo');
    expect(screen.queryByText('Removed')).toBeNull();
  });

  it('an action that returns nothing (Undo) still closes the toast at once', async () => {
    let undone = false;
    render(<Toaster />);
    act(() => {
      show({ title: 'Removed', action: { label: 'Undo', onAction: () => void (undone = true) } });
    });
    await press('Undo');
    expect(undone).toBe(true);
    expect(screen.queryByText('Removed')).toBeNull();
  });
});

describe('Toast: placement and marks', () => {
  it('on phone widths the region sits above the bottom bar, safe area included', () => {
    const css = readFileSync(path.join(import.meta.dirname, 'Toast.module.css'), 'utf8');
    const block = /@media \(width < 768px\)\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    const region = /\.region\s*\{([^}]*)\}/.exec(block)?.[1] ?? '';
    expect(region).toMatch(/inset-block-end:\s*calc\(var\(--bottom-nav-h\)\s*\+\s*var\(--safe-bottom\)/);
  });

  it('on a phone the button of a toast goes under the words only when they do not fit beside it unbroken', () => {
    const css = readFileSync(path.join(import.meta.dirname, 'Toast.module.css'), 'utf8');
    // A low window keeps the button beside the words: three messages have to fit there (Toast.placement.spec.ts).
    const phone = /@media \(width < 600px\) and \(height >= 600px\)\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    const own = /\.toast\.acts:not\(\.unknown\)\s*\{([\s\S]*?)\n {2}\}/.exec(phone)?.[1] ?? '';
    expect(own).toMatch(/flex-wrap:\s*wrap/);
    expect(/& > \.action\s*\{([^}]*)\}/.exec(own)?.[1]).toMatch(/margin-inline-start:\s*auto/);
    // The words ask for their natural width: that, and no script, decides where the button stands.
    expect(/& > \.content\s*\{([^}]*)\}/.exec(own)?.[1]).toMatch(/flex:\s*1 1 auto/);
  });

  it('an unknown toast steps aside while an open window says the same, and comes back when it no longer does', async () => {
    const page = (frame: string | undefined, outcome: string | undefined) => <><Toaster /><div data-window-frame={frame}><p data-outcome={outcome} /></div></>;
    const { rerender } = render(page('dialog', undefined));
    act(() => {
      show({ tone: 'unknown', title: 'This may have gone through' });
      show({ tone: 'error', title: 'Not saved' });
    });
    const aside = (title: string) => screen.getByText(title).closest('[data-outcome]')!.hasAttribute('data-said-in-window');
    expect(aside('This may have gone through')).toBe(false);
    for (const [frame, outcome, is] of [['dialog', 'pending', true], ['dialog', 'failed', false], ['drawer', 'pending', true], ['popup', 'pending', false], ['drawer', 'pending', true], [undefined, 'pending', false]] as const) {
      await act(async () => { rerender(page(frame, outcome)); });
      expect(aside('This may have gone through')).toBe(is);
      expect(aside('Not saved')).toBe(false);
    }
  });

  it('an unknown ("may have gone through") toast shows the pending hourglass, not a warning', () => {
    const waiting = render(<Icon name="hourglass" />).container.innerHTML;
    render(<Toaster />);
    act(() => {
      show({ tone: 'unknown', title: 'This may have gone through' });
    });
    const toast = screen.getByText('This may have gone through').closest('[data-outcome]');
    expect(toast?.querySelector('svg')?.innerHTML).toBe(new DOMParser().parseFromString(waiting, 'text/html').querySelector('svg')?.innerHTML);
  });
});

// restartNotice.ts: a new version known when the rows are drawn stands over them; one that is known later is said at the page's edge and moves nothing.
describe('useStood', () => {
  const of = (drawn: boolean, ready: string[]) => renderHook((p: { drawn: boolean; ready: string[] }) => useStood(p.drawn, p.ready), { initialProps: { drawn, ready } });

  it('holds what was known at the first drawing, and nothing that comes later', () => {
    const { result, rerender } = of(true, ['a']);
    rerender({ drawn: true, ready: ['a', 'b'] });
    expect([result.current('a'), result.current('b')]).toEqual([true, false]);
  });

  it('lets a late one stand the next time the page is opened', () => {
    const { result, rerender } = of(true, []);
    rerender({ drawn: true, ready: ['a'] });
    expect(result.current('a')).toBe(false);
    rerender({ drawn: false, ready: [] });
    rerender({ drawn: true, ready: ['a'] });
    expect(result.current('a')).toBe(true);
  });

  it('also where the page was kept out of sight meanwhile, as it stood', () => {
    let stands: (id: string) => boolean = () => false;
    function Kept({ ready }: { ready: string[] }) { stands = useStood(true, ready); return null; }
    const at = (mode: 'visible' | 'hidden', ready: string[]) => <Activity mode={mode}><Kept ready={ready} /></Activity>;
    const { rerender } = render(at('visible', []));
    rerender(at('visible', ['a']));
    expect(stands('a')).toBe(false);
    rerender(at('hidden', ['a']));
    rerender(at('visible', ['a']));
    expect(stands('a')).toBe(true);
  });

  it('does not put back a row that went', () => {
    const { result, rerender } = of(true, ['a']);
    rerender({ drawn: true, ready: [] });
    rerender({ drawn: true, ready: ['a'] });
    expect(result.current('a')).toBe(false);
  });
});

describe('useRestartNotice', () => {
  const up = () => toastQueue().visibleToasts;
  const atlas = { id: 'a', name: 'atlas' }, ember = { id: 'b', name: 'ember' };
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
  afterEach(() => {
    act(() => { for (const x of [...up()]) closeToast(x.key); });
    vi.useRealTimers();
  });
  const gather = () => act(() => { vi.advanceTimersByTime(GATHER_MS); });
  const say = (late: { id: string; name: string }[], onRestart = vi.fn()) => ({ onRestart, ...renderHook((p: { late: { id: string; name: string }[]; asking?: boolean }) => useRestartNotice(p.late, onRestart, p.asking ?? false), { initialProps: { late } as { late: { id: string; name: string }[]; asking?: boolean } }) });

  it('says it in the words of the row, with its Restart, until it is closed', () => {
    const { onRestart } = say([atlas]);
    gather();
    expect(up()).toHaveLength(1);
    const { content } = up()[0]!;
    expect(content.title).toBe('Restart atlas to update it');
    expect(content.action?.label).toBe('Restart');
    expect(toastStays(content)).toBe(true);
    content.action!.onAction();
    expect(onRestart).toHaveBeenCalledTimes(1);
  });

  it('is said once for several that come one after the other, and goes with the page', () => {
    render(<Toaster />);
    const { rerender, unmount } = say([atlas]);
    act(() => { vi.advanceTimersByTime(GATHER_MS - 100); });
    expect(screen.queryByRole('alert')).toBeNull();
    rerender({ late: [atlas, ember] });
    gather();
    expect(up().map((x) => x.content.title)).toEqual(['Restart 2 computers to update them']);
    // One part for a screen reader, with both sentences in it.
    expect(screen.getByRole('alert')).toHaveTextContent(/^Restart 2 computers to update them.*Some features may not work until you do\./);
    unmount();
    expect(up()).toHaveLength(0);
  });

  it('carries the "!" of "Needs you" and a button, not a triangle and a word', () => {
    render(<Toaster />);
    say([atlas]);
    gather();
    const notice = screen.getByRole('alertdialog');
    expect(notice.querySelector('svg[data-state="needs"]')).not.toBeNull();
    const ghost = within(notice).getByRole('button', { name: 'Dismiss' }).className.split(' ').filter((c) => c.includes('ghost'));
    expect(ghost).not.toHaveLength(0);
    for (const c of ghost) expect(within(notice).getByRole('button', { name: 'Restart' })).not.toHaveClass(c);
  });

  it('is quiet while a question is open, and its own Restart is no closing: after "Not now" it is said again', () => {
    render(<Toaster />);
    const { rerender } = say([atlas]);
    gather();
    act(() => screen.getByRole('button', { name: 'Restart' }).click());
    rerender({ late: [atlas], asking: true });
    rerender({ late: [atlas, ember], asking: true });
    gather();
    expect(up()).toHaveLength(0);
    rerender({ late: [atlas, ember], asking: false });
    gather();
    expect(up().map((x) => x.content.title)).toEqual(['Restart 2 computers to update them']);
  });

  it('does not say again what the person closed', () => {
    const { rerender, onRestart } = say([atlas]);
    gather();
    act(() => closeToast(up()[0]!.key));
    expect(up()).toHaveLength(0);
    rerender({ late: [atlas, ember] });
    gather();
    expect(up().map((x) => x.content.title)).toEqual(['Restart ember to update it']);
    // And its Restart asks about the one it names, not about the closed one too.
    up()[0]!.content.action!.onAction();
    expect(onRestart).toHaveBeenCalledWith(['b']);
  });
});
