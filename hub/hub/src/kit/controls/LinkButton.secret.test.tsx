// A LinkButton marked `secret` whose address holds an id never puts that address in the page, as a Link never does: it
// is drawn as the same button with no href (so no status bar, no "copy link address"), its words are the caller's plain
// words, and a press opens the address in a new tab without opener. Any other address stays an anchor with its href, and
// so does an address with an id on a LinkButton that is not marked (a computer's own address).
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { RouterProvider } from 'react-aria-components';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hubHref } from '@app/hrefs';
import { LinkButton } from './Button';

const ID = '0123456789abcdef01234567';
const SECRET = `https://pay.example.test/i/${ID}`;
const InHub = ({ children }: { children: ReactNode }) => (
  <RouterProvider navigate={() => {}} useHref={hubHref}>
    {children}
  </RouterProvider>
);

afterEach(() => vi.restoreAllMocks());

describe('LinkButton secret: an address that holds an id', () => {
  it('is a button with no href: nothing of the address is in the page', () => {
    const { container } = render(<InHub><LinkButton variant="primary" href={SECRET} secret>Open the payment page</LinkButton></InHub>);
    expect(screen.queryByRole('link')).toBeNull();
    const button = screen.getByRole('button', { name: 'Open the payment page' });
    expect(button).not.toHaveAttribute('href');
    expect(container.querySelector('[href]')).toBeNull();
    expect(container.innerHTML).not.toContain(ID);
    expect(container.innerHTML).not.toContain('pay.example.test');
    // The same look as the anchor form.
    expect(button).toHaveAttribute('data-variant', 'primary');
  });

  it('a press opens the address in a new tab, without opener', async () => {
    const opened = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<InHub><LinkButton href={SECRET} secret>Open</LinkButton></InHub>);
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(opened).toHaveBeenCalledTimes(1);
    expect(opened).toHaveBeenCalledWith(SECRET, '_blank', 'noopener');
  });

  it('words that repeat the id show the mask in their place; a disabled one opens nothing', async () => {
    const opened = vi.spyOn(window, 'open').mockImplementation(() => null);
    const { container } = render(<InHub><LinkButton href={SECRET} secret isDisabled>{`Open ${ID}`}</LinkButton></InHub>);
    expect(container.innerHTML).not.toContain(ID);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(opened).not.toHaveBeenCalled();
  });

  it.each([
    ['an ordinary web address', 'https://checkout.example.test/c/pay/cs_live_a1b2c3d4e5', 'https://checkout.example.test/c/pay/cs_live_a1b2c3d4e5'],
    ['a Hub path', '/billing', '#/billing'],
  ])('%s stays an anchor with its href', (_n, href, shown) => {
    render(<InHub><LinkButton href={href} secret>Go</LinkButton></InHub>);
    expect(screen.getByRole('link', { name: 'Go' }).getAttribute('href')).toBe(shown);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('without `secret` an address with an id stays an anchor: a computer\'s own address is a link', () => {
    render(<InHub><LinkButton href={SECRET}>Go</LinkButton></InHub>);
    expect(screen.getByRole('link', { name: 'Go' }).getAttribute('href')).toBe(SECRET);
  });
});
