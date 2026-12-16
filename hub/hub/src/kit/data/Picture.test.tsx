// Picture: a picture from outside the kit, or its words where it has no address or does not load; a failure holds for
// its address only while that address is shown.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Picture } from './Picture';

afterEach(cleanup);

const LIGHT = 'https://hub.test/light.png';
const DARK = 'https://hub.test/dark.png';
const draw = (href: string | null) => <Picture href={href} alt="Hoody is on X" width={1500} height={500} caption="Picture: Hoody is on X" />;

describe('Picture', () => {
  it('draws the picture at its size, with its words for a reader and no referrer', () => {
    render(draw(LIGHT));
    const img = screen.getByRole('img', { name: 'Hoody is on X' });
    expect(img).toHaveAttribute('src', LIGHT);
    expect(img).toHaveAttribute('width', '1500');
    expect(img).toHaveAttribute('height', '500');
    expect(img).toHaveAttribute('referrerpolicy', 'no-referrer');
  });
  it('no address: its words instead', () => {
    render(draw(null));
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('Picture: Hoody is on X')).toBeInTheDocument();
  });
  it('a picture that fails shows its words; another address is tried, and the first again when it comes back', () => {
    const { rerender } = render(draw(LIGHT));
    fireEvent.error(screen.getByRole('img'));
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('Picture: Hoody is on X')).toBeInTheDocument();
    // The theme turns dark: its variant is drawn.
    rerender(draw(DARK));
    expect(screen.getByRole('img')).toHaveAttribute('src', DARK);
    // Back to light: tried again, not left on its words.
    rerender(draw(LIGHT));
    expect(screen.getByRole('img')).toHaveAttribute('src', LIGHT);
    expect(screen.queryByText('Picture: Hoody is on X')).toBeNull();
  });
  it('a late failure of an address already left behind never hides the one shown', () => {
    const { rerender } = render(draw(LIGHT));
    const old = screen.getByRole('img');
    rerender(draw(DARK));
    fireEvent.error(old);
    expect(screen.getByRole('img')).toHaveAttribute('src', DARK);
  });
});
