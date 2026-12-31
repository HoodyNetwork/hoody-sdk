// Vitest: a closed part stands still, and is up to date the moment it shows.
import { render, screen } from '@app/testing';
import { expect, it, vi } from 'vitest';
import { Held } from './Held';

it('is not drawn again while closed, shows the newest when opened, and once more as it closes', () => {
  const drawn = vi.fn();
  const Inside = ({ n }: { n: number }) => { drawn(); return <p>piece {n}</p>; };
  const at = (n: number, shown: boolean, of = 'a') => <Held shown={shown} of={of}><Inside n={n} /></Held>;
  const { rerender } = render(at(1, false));
  drawn.mockClear();
  for (let n = 2; n < 20; n++) rerender(at(n, false));
  expect(drawn).not.toHaveBeenCalled();
  expect(screen.getByText('piece 1')).toBeInTheDocument();
  rerender(at(20, true));
  expect(screen.getByText('piece 20')).toBeInTheDocument();
  rerender(at(21, false));
  expect(screen.getByText('piece 21')).toBeInTheDocument();
  rerender(at(22, false));
  expect(screen.getByText('piece 21')).toBeInTheDocument();
});

it('another chat is drawn at once, open or not', () => {
  const { rerender } = render(<Held shown={false} of="a"><p>chat a</p></Held>);
  rerender(<Held shown={false} of="b"><p>chat b</p></Held>);
  expect(screen.getByText('chat b')).toBeInTheDocument();
});
