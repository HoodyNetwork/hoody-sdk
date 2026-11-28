// A soft-disabled LinkButton takes its href away and gives it back when the soft state ends. It gives back the href React
// Aria renders (its router's useHref: in the Hub, hubHref), never the caller's raw href: a '//host' href React Aria rendered
// as the in-Hub hash '#//host', or another scheme it rendered as '#/', must not come back raw (React never writes the href
// again, so a raw one would stay and take the tab off the Hub).
import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { RouterProvider } from 'react-aria-components';
import { describe, expect, it } from 'vitest';
import { hubHref } from '@app/hrefs';
import { LinkButton } from './Button';

const REASON = 'Not yet';
const InHub = ({ children }: { children: ReactNode }) => (
  <RouterProvider navigate={() => {}} useHref={hubHref}>
    {children}
  </RouterProvider>
);

describe('LinkButton: the href the soft state gives back', () => {
  it.each([
    ['a host-relative href', '//evil.example/phish', '#//evil.example/phish'],
    ['another scheme', 'javascript:alert(1)', '#/'],
    ['a Hub path', '/computers', '#/computers'],
    ['an http(s) URL', 'https://example.invalid/', 'https://example.invalid/'],
  ])('%s comes back as React Aria rendered it', (_n, href, shown) => {
    const { rerender } = render(<InHub><LinkButton href={href} isDisabled disabledReason={REASON}>Go</LinkButton></InHub>);
    const el = screen.getByRole('link', { name: 'Go' });
    expect(el.getAttribute('href')).toBeNull();
    rerender(<InHub><LinkButton href={href}>Go</LinkButton></InHub>);
    expect(screen.getByRole('link', { name: 'Go' })).toBe(el);
    expect(el.getAttribute('href')).toBe(shown);
  });

  it('an href that changes while soft comes back as the new one, resolved', () => {
    const { rerender } = render(<InHub><LinkButton href="/a" isDisabled disabledReason={REASON}>Go</LinkButton></InHub>);
    rerender(<InHub><LinkButton href="//evil.example/" isDisabled disabledReason={REASON}>Go</LinkButton></InHub>);
    rerender(<InHub><LinkButton href="//evil.example/">Go</LinkButton></InHub>);
    expect(screen.getByRole('link', { name: 'Go' }).getAttribute('href')).toBe('#//evil.example/');
  });
});
