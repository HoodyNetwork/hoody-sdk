// The card of a server's row in the menu: found by the computers under the row, what needs the person first, and only what is known.
import { renderPage, screen, waitFor } from '@app/testing';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fixtureWorld } from '@core';
import page from '../../page';
import { ServerCards, type FindCard } from './ServerCard';

const idOf = (name: string) => fixtureWorld.computers.find((c) => c.name === name)!.id;

function Rows() {
  const [find, setFind] = useState<FindCard>();
  const [on] = useState(() => (f: FindCard) => setFind(() => f));
  return <>
    <ServerCards on={on} />
    {['atlas', 'fjord'].map((name) => {
      const x = find?.([idOf(name)]);
      return <section key={name} aria-label={name} aria-describedby={x?.id}>{x?.card(() => undefined)}</section>;
    })}
    <p>{find && !find(['nobody']) ? 'no card for a server it does not know' : ''}</p>
  </>;
}
const open = async () => {
  await renderPage({ ...page, load: async () => ({ default: Rows }) } as typeof page, { state: 'world', path: '/billing' });
  await screen.findByText('no card for a server it does not know', undefined, { timeout: 15_000 });
  await waitFor(() => expect(screen.getByRole('region', { name: 'atlas' })).toHaveTextContent('Swift Otter'), { timeout: 15_000 });
  return { metal: screen.getByRole('region', { name: 'atlas' }), free: screen.getByRole('region', { name: 'fjord' }) };
};

describe('the card of a server', () => {
  it('a whole machine: what is missing and the step for it, the size its page on Computers says too, and the speed of its network', async () => {
    const { metal } = await open();
    await waitFor(() => expect(metal).toHaveTextContent(/16 cores · 64\s?GB RAM · 1\s?TB storage · 1\s?Gbit\/s/));
    // The words of its line in "Your servers".
    expect(metal).toHaveTextContent(/Not covered: renews \w+ \d+/);
    expect([...metal.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Add funds', 'Open server']);
  });

  it('a free server: no speed is promised, nothing asks for money', async () => {
    const { free } = await open();
    await waitFor(() => expect(free).toHaveTextContent('3 of 3 computers'));
    expect(free).toHaveTextContent('Vivid Hawk');
    expect(free).not.toHaveTextContent(/guaranteed|missing/);
    expect([...free.querySelectorAll('a')].map((a) => a.textContent)).toEqual(['Open server']);
  });

  it('whoever hears the row gets the same facts', async () => {
    const { metal } = await open();
    await waitFor(() => expect(metal).toHaveAccessibleDescription(/Not covered: renews .*Bare metal.*2 computers.*16 cores/));
  });
});
