// Vitest: a header's title is never squeezed by the controls beside it. Where they don't fit, the title gets the whole line
// (--title-room in PageHeader.module.css) and the actions stand below; with room again nothing holds it.
import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageHeader } from './PageHeader';

vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));
vi.mock('../ask', () => ({ useAskDock: () => ({ isOpen: false }) }));
afterEach(() => vi.unstubAllGlobals());

describe('PageHeader title room', () => {
  it.each([['a text title', 'Addresses'], ['a title that is not text', <span key="t">Addresses</span>]])('%s has the whole line where the actions do not fit beside it', (_, title) => {
    let resize: (width: number) => void = () => undefined;
    vi.stubGlobal('ResizeObserver', class {
      private parts = new Set<Element>();
      constructor(private notify: (entries: { target: Element; contentRect: { width: number } }[]) => void) {}
      observe(target: Element) {
        this.parts.add(target);
        if (target.matches('header')) resize = (width) => this.notify([...this.parts].map((part) => ({ target: part, contentRect: { width: part === target ? width : part.matches('[data-head-gap]') ? 8 : part.childNodes.length ? 200 : 0 } })));
      }
      unobserve(target: Element) { this.parts.delete(target); }
      disconnect() { this.parts.clear(); }
    });
    // A control the head cannot fold into its menu.
    const { container } = render(<PageHeader title={title} actions={<input aria-label="Name" />} meta={<i>new</i>} />);
    const row = container.querySelector<HTMLElement>('[data-head-row]')!;
    act(() => resize(390));
    expect(row).toHaveAttribute('data-crowded');
    expect(row.style.getPropertyValue('--title-room')).toBe('390px');
    act(() => resize(1200));
    expect(row).not.toHaveAttribute('data-crowded');
    expect(row.style.getPropertyValue('--title-room')).toBe('');
  });
});
