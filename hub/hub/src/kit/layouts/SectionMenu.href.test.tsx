// A SectionMenuItem link renders the href every kit link renders: React Aria's router resolves it (in the Hub, hubHref),
// so a '//host' href stays on the Hub as the hash '#//host' and another scheme renders as '#/'; the '#/' fragments the
// Guide and the settings rail pass stay as they are.
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { RouterProvider } from 'react-aria-components';
import { describe, expect, it } from 'vitest';
import { hubHref } from '@app/hrefs';
import { SectionMenuItem, SectionMenuList } from './SectionMenu';

const InHub = ({ children }: { children: ReactNode }) => (
  <RouterProvider navigate={() => {}} useHref={hubHref}>
    <SectionMenuList>{children}</SectionMenuList>
  </RouterProvider>
);
const link = () => screen.getByRole('link', { name: 'Start' });

describe('SectionMenuItem: the href of a link item', () => {
  it.each([
    ['the Guide’s section fragment', '#/guide#start', '#/guide#start'],
    ['the settings rail’s fragment', '#/settings/account', '#/settings/account'],
    ['a Hub path', '/guide', '#/guide'],
    ['a host-relative href', '//evil.example/phish', '#//evil.example/phish'],
    ['another scheme', 'data:text/html,x', '#/'],
  ])('%s renders as hubHref resolves it', (_n, href, shown) => {
    render(<InHub><SectionMenuItem href={href}>Start</SectionMenuItem></InHub>);
    expect(link().getAttribute('href')).toBe(shown);
    expect(link().hasAttribute('target')).toBe(false);
  });

  it('an http(s) URL opens a new tab without opener, whatever the caller passed', () => {
    render(<InHub><SectionMenuItem href="https://example.invalid/" target="_self" rel="opener">Start</SectionMenuItem></InHub>);
    expect(link().getAttribute('href')).toBe('https://example.invalid/');
    expect(link().getAttribute('target')).toBe('_blank');
    expect(link().getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('keeps the caller’s other props and the current look', () => {
    render(<InHub><SectionMenuItem href="#/guide#start" current aria-current="location" data-x="1">Start</SectionMenuItem></InHub>);
    expect(link()).toHaveAttribute('aria-current', 'location');
    expect(link()).toHaveAttribute('data-x', '1');
  });
});
