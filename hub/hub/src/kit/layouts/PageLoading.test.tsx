// The loading page keeps its header: the title is the page's h1, the subtitle and the tab strip stay when given, and
// the loading lines stand in the content's place. And FrameHead, the head of the kit's own page layouts: on a phone a
// title and a sentence alone have the head of every page, one that says more keeps its own.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onAPhone } from '@app/testing.phone';
import { PagePlacesContext } from '../look/places';
import { FrameHead } from './FrameHead';
import { PageLoading } from './Layouts';
import type { PageHeaderProps } from './PageHeader';

afterEach(cleanup);

describe('PageLoading: the header stays while the page loads', () => {
  it('draws the title as the h1 the route focus lands on, above the loading lines', () => {
    const { container } = render(<PageLoading title="Files" />);
    const h1 = screen.getByRole('heading', { level: 1, name: 'Files' });
    expect(h1.hasAttribute('data-hub-title')).toBe(true);
    const lines = container.querySelector('[data-page-loading]')!;
    expect(lines).not.toBeNull();
    expect(h1.compareDocumentPosition(lines) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelector('header [data-page-loading]')).toBeNull();
  });

  it('keeps a subtitle, behind the sign beside the actions, and a tab strip that are known before the page is', async () => {
    const { container } = render(<PageLoading title="Files" subtitle="The folders on your computers." tabs={<div data-testid="strip" />} />);
    fireEvent.click(container.querySelector('header button')!);
    expect((await screen.findAllByText('The folders on your computers.')).length).toBeGreaterThan(0);
    const strip = screen.getByTestId('strip');
    const header = container.querySelector('header')!;
    const lines = container.querySelector('[data-page-loading]')!;
    expect(header.compareDocumentPosition(strip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(strip.compareDocumentPosition(lines) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('draws no subtitle and no strip when none is given', () => {
    const { container } = render(<PageLoading title="Logs" />);
    expect(container.querySelector('header p')).toBeNull();
    expect(container.querySelector('header button')).toBeNull();
    expect(container.querySelectorAll('h1').length).toBe(1);
  });

  it('on a phone it has the head of the pages, and takes the strip of places away from the first drawing on', () => {
    const undo = onAPhone();
    try {
      const back = vi.fn();
      const take = vi.fn(() => back);
      const { container, unmount } = render(<PagePlacesContext value={{ label: 'Menu', open: () => undefined, take }}><PageLoading title="Files" /></PagePlacesContext>);
      const h1 = screen.getByRole('heading', { level: 1, name: 'Files' });
      expect(h1.closest('[data-phone-lead]')).not.toBeNull();
      expect(container.querySelectorAll('header').length).toBe(1);
      expect(container.querySelector('[data-page-body] > [data-page-loading]')).not.toBeNull();
      expect(take).toHaveBeenCalledTimes(1);
      unmount();
      expect(back).toHaveBeenCalledTimes(1);
    } finally {
      undo();
    }
  });
});

describe('FrameHead: one head for the pages and for the kit\'s own layouts', () => {
  const isPhoneHead = (props: PageHeaderProps) => {
    const { container } = render(<FrameHead {...props} />);
    expect(screen.getByRole('heading', { level: 1, name: 'ada.dev' })).toBeTruthy();
    return container.querySelector('[data-phone-lead]') !== null;
  };

  it('a wide window keeps the head it had', () => {
    expect(isPhoneHead({ title: 'ada.dev', subtitle: 'Your domain' })).toBe(false);
  });

  it.each<[string, PageHeaderProps, boolean]>([
    ['a title and a sentence', { title: 'ada.dev', subtitle: 'Your domain' }, true],
    ['slots that are given and empty', { title: 'ada.dev', tabsFollow: false, menu: undefined }, true],
    ['an action', { title: 'ada.dev', actions: <button type="button">Renew</button> }, false],
  ])('on a phone: %s', (_, props, phoneHead) => {
    const undo = onAPhone();
    try {
      expect(isPhoneHead(props)).toBe(phoneHead);
    } finally {
      undo();
    }
  });
});
