// Vitest: a header's title column keeps about its own width beside the actions on a phone (the floor in PageHeader.module.css
// reads --title-chars), so two actions never squeeze a word of it; a title that is not text keeps the whole floor.
import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PageHeader } from './PageHeader';

vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));
vi.mock('../ask', () => ({ useAskDock: () => ({ isOpen: false }) }));

const titles = (c: HTMLElement) => c.querySelector('[data-hub-title]')!.closest('div')!.parentElement as HTMLElement;

describe('PageHeader title floor', () => {
  it('carries the length of a text title', () => {
    const { container } = render(<PageHeader title="Addresses" />);
    expect(titles(container).style.getPropertyValue('--title-chars')).toBe('9');
  });

  it('carries nothing for a title that is not text', () => {
    const { container } = render(<PageHeader title={<span>Addresses</span>} />);
    expect(titles(container).style.getPropertyValue('--title-chars')).toBe('');
  });
});
