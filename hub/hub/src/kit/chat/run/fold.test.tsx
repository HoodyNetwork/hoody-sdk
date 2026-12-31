// An output with its end first (EndOutput), and a set-up command on one line that opens in place (FoldCommand).
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EndOutput } from './EndOutput';
import { FoldCommand } from './FoldCommand';
import { foldText } from './run.pure';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const numbered = (n: number) => Array.from({ length: n }, (_, i) => `line ${i};`).join('\n');

describe('EndOutput', () => {
  it('shows a short output whole, with nothing to press for more', () => {
    render(<EndOutput code={'one\ntwo'} label="Output" />);
    expect(screen.getByText(/one/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Show/ })).toBeNull();
  });
  it('shows the end of a long one first, and all of it on a press', () => {
    const { container } = render(<EndOutput code={numbered(40)} label="Output" />);
    expect(container.textContent).toContain('line 39;');
    expect(container.textContent).not.toContain('line 0;');
    fireEvent.click(screen.getByRole('button', { name: 'Show all 40 lines' }));
    expect(container.textContent).toContain('line 0;');
    expect(screen.getByRole('button', { name: 'Show less' }).getAttribute('aria-expanded')).toBe('true');
  });
  it('the line break at the very end is no line of its own', () => {
    render(<EndOutput code={`${numbered(24)}\n`} label="Output" />);
    expect(screen.queryByRole('button', { name: /^Show/ })).toBeNull();
    cleanup();
    render(<EndOutput code={`${numbered(25)}\n`} label="Output" />);
    expect(screen.getByRole('button', { name: 'Show all 25 lines' })).toBeTruthy();
  });
});

describe('foldText cuts a long line', () => {
  const RED = '\u001b[31m';
  it('never inside a colour code', () => {
    const text = `aaaa${RED}bbbb`;
    // The last 6 signs would begin with "1m", the first 6 would end in the middle of the code.
    expect(foldText(text, 9, 6, true)).toEqual({ text: 'bbbb', folded: true });
    expect(foldText(text, 9, 6, false)).toEqual({ text: 'aaaa', folded: true });
    expect(foldText(text, 9, 9, true)).toEqual({ text: `${RED}bbbb`, folded: true });
  });
  it('never inside a window title', () => {
    expect(foldText('aa\u001b]0;name\u0007bbbb', 9, 7, true).text).toBe('bbbb');
  });
  it('never between the two halves of a sign', () => {
    expect(foldText('aa\u{1F600}bb', 9, 3, true).text).toBe('bb');
    expect(foldText('aa\u{1F600}bb', 9, 3, false).text).toBe('aa');
  });
});

describe('FoldCommand', () => {
  const cut = (wide: number) => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(wide);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
  };
  it('is plain words where the line shows all of it', () => {
    render(<FoldCommand text="npm run lint" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('npm run lint')).toBeTruthy();
  });
  it('opens in place where the line cuts it, and stays the same button when it closes, with the keyboard on it', () => {
    cut(900);
    render(<FoldCommand text="a very long command" />);
    const button = screen.getByRole('button', { name: 'a very long command' });
    button.focus();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    // Meanwhile the place became wide enough: the line would no longer be cut.
    cut(200);
    fireEvent.click(button);
    expect(screen.getByRole('button')).toBe(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });
  it('one of several lines shows its first and that more follow, and is always a press', () => {
    render(<FoldCommand text={'set -e\nnpm test'} />);
    const button = screen.getByRole('button', { name: 'set -e …' });
    fireEvent.click(button);
    expect(button.textContent).toBe('set -e\nnpm test');
  });
  it('a drag that selects a part of it folds nothing; a key still does', () => {
    render(<FoldCommand text={'set -e\nnpm test'} />);
    const button = screen.getByRole('button');
    fireEvent.click(button);
    const words = button.querySelector('code')!.firstChild!;
    window.getSelection()!.setBaseAndExtent(words, 0, words, 3);
    fireEvent.click(button, { detail: 1 });
    expect(button.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(button, { detail: 0 });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    window.getSelection()!.removeAllRanges();
  });
});
