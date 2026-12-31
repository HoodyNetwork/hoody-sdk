// Vitest: the reply pieces the dock and the AI page share. Prose draws markdown as React text (no HTML),
// FoldedCode folds past 14 lines, the footer carries Copy, cost and time, and a link opens in a new tab.
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FoldedCode, Prose, ReplyBox, ReplyFooter } from './Reply';
import strings from './Conversation.strings.en.json';
import cs from './Conversation.module.css';

describe('Prose', () => {
  it('draws paragraphs, lists and inline code as text', () => {
    const { container } = render(<Prose text={'Hello **bold** and `code`\n\n- one\n- two'} />);
    expect(container.querySelector('strong')?.textContent).toBe('bold');
    expect(container.querySelector('code')?.textContent).toBe('code');
    expect(container.querySelectorAll('li')).toHaveLength(2);
  });
  // The marker stands outside the item, in the list's own indent; the box around a reply cuts what sticks out. A list
  // that reaches 157 with the room of one digit read "57." (thread.layout.spec.ts measures the drawn room).
  it('a numbered list keeps room for its widest number: the digits of its last item', () => {
    const digits = (text: string) => {
      const { container, unmount } = render(<Prose text={text} />);
      const ol = container.querySelector('ol') as HTMLElement;
      const out = [ol.getAttribute('start'), ol.style.getPropertyValue('--olist-digits')];
      unmount();
      return out;
    };
    expect(digits('1. one\n2. two')).toEqual(['1', '1']);
    expect(digits(Array.from({ length: 10 }, (_, i) => `${i + 1}. item`).join('\n'))).toEqual(['1', '2']);
    expect(digits('57. a\n58. b')).toEqual(['57', '2']);
    expect(digits('99. a\n100. b')).toEqual(['99', '3']);
    expect(digits('157. a')).toEqual(['157', '3']);
  });
  it('never makes HTML of model text', () => {
    const { container } = render(<Prose text={'<img src=x onerror=alert(1)> <b>x</b>'} />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('b')).toBeNull();
    expect(container.textContent).toContain('<img src=x');
  });
  it('a link opens in a new tab with no opener; javascript: stays text', () => {
    const { container } = render(<Prose text={'[ok](https://example.com/a) [bad](javascript:alert(1))'} />);
    const a = container.querySelector('a') as HTMLAnchorElement;
    expect(a.getAttribute('href')).toBe('https://example.com/a');
    expect(a.getAttribute('target')).toBe('_blank');
    expect(a.getAttribute('rel')).toContain('noopener');
    expect(container.querySelectorAll('a')).toHaveLength(1);
  });
  it('a heading keeps its level: read out as a heading, the top two levels drawn larger than the rest', () => {
    render(<Prose text={'# One\n\n## Two\n\n### Three\n\n###### Six\n\nbody'} />);
    const hs = screen.getAllByRole('heading');
    expect(hs.map((h) => [h.textContent, h.getAttribute('aria-level')])).toEqual([['One', '1'], ['Two', '2'], ['Three', '3'], ['Six', '6']]);
    expect(hs.map((h) => h.classList.contains(cs.h1 as string))).toEqual([true, true, false, false]);
    expect(hs.map((h) => h.classList.contains(cs.h3 as string))).toEqual([false, false, true, true]);
    expect(screen.getByText('body').getAttribute('role')).toBeNull();
  });
  it('puts table headers and cells in a named, keyboard-reachable horizontal region', () => {
    render(<Prose text={'| Check | Duration |\n| --- | --- |\n| Complete | 11 ms |'} />);
    const region = screen.getByRole('region', { name: strings['agent.table'] });
    expect(region).toHaveAttribute('data-axis', 'inline');
    expect(region).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('columnheader', { name: 'Duration' })).toHaveAttribute('scope', 'col');
    expect(screen.getByRole('cell', { name: '11 ms' })).toBeVisible();
  });
  it('the caret follows the last paragraph while streaming', () => {
    const { container } = render(<Prose text="Streaming" caret />);
    expect(container.querySelector('p > span[aria-hidden="true"]')).not.toBeNull();
  });
  it('in a list the caret stands after the last words, never on a line of its own that comes and goes', () => {
    const { container } = render(<Prose text={'- one\n- two'} caret />);
    expect(container.querySelectorAll('li > span[aria-hidden="true"]')).toHaveLength(1);
    expect(container.querySelector('li:last-child > span[aria-hidden="true"]')).not.toBeNull();
    expect(container.querySelector('ul + span')).toBeNull();
  });
});

describe('FoldedCode', () => {
  const long = Array.from({ length: 30 }, (_, i) => `line ${i}`).join('\n');
  it('a block past 14 lines folds with the count of hidden lines; Show less puts it back', () => {
    render(<FoldedCode text={long} lang="text" />);
    const more = screen.getByRole('button', { name: /more lines/ });
    expect(more.textContent).toMatch(/18 more lines/);
    fireEvent.click(more);
    expect(screen.getByRole('button', { name: strings['agent.showLess'] })).toBeTruthy();
  });
  it('keeps the copy action in the header and leaves the wrapped code in reading order', () => {
    render(<FoldedCode text="some code" lang="text" />);
    const figure = screen.getByRole('figure');
    const code = figure.querySelector('pre');
    expect(code).toHaveAttribute('dir', 'ltr');
    expect(code).not.toHaveAttribute('tabindex');
    expect(figure.firstElementChild).toContainElement(screen.getByRole('button', { name: 'Copy code' }));
  });
  it('a short block has no fold control', () => {
    render(<FoldedCode text={'a\nb'} lang="text" />);
    expect(screen.queryByRole('button', { name: /more lines|Show less/ })).toBeNull();
  });
});

describe('ReplyFooter', () => {
  it('Copy always; cost only when positive; the time when known', () => {
    const { rerender } = render(<ReplyBox><ReplyFooter text="hi" cost={null} at={null} /></ReplyBox>);
    expect(screen.getByRole('button', { name: new RegExp(strings['agent.copy']) })).toBeTruthy();
    expect(screen.queryByText(/^\$/)).toBeNull();
    rerender(<ReplyBox><ReplyFooter text="hi" cost={0} at={null} /></ReplyBox>);
    expect(screen.queryByText(/^\$/)).toBeNull();
    rerender(<ReplyBox><ReplyFooter text="hi" cost={0.0042} at={Date.UTC(2026, 9, 27, 12, 30)} /></ReplyBox>);
    expect(screen.getByText('$0.0042')).toBeTruthy();
  });
});
