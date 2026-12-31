// Vitest: an open Select draws its own row count when the field passes one (maxRows): every country, the last one
// reachable without typing; a Select that passes none is held to PICK_DRAWN rows and says that the search finds the others.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { boot } from '@core/test/env';
import { PICK_DRAWN } from '../pick/pick.pure';
import { type Option, Select } from './more';

beforeEach(() => {
  boot();
});

const countries: Option[] = Array.from({ length: 249 }, (_, i) => ({ value: `C${i}`, label: `Country ${String(i).padStart(3, '0')}` }));

function Host({ maxRows }: { maxRows?: number }) {
  const [v, setV] = useState<string | undefined>();
  return <Select label="Country" options={countries} value={v} onChange={setV} maxRows={maxRows} />;
}

const openList = async () => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: /Country/ }));
  return { user, list: await screen.findByRole('listbox') };
};
const cut = /are shown\. Search to find the others/;

describe('a Select with its own row count', () => {
  it('draws all 249 countries; the last one is there to pick without typing', async () => {
    render(<Host maxRows={countries.length} />);
    const { user, list } = await openList();
    expect(within(list).getAllByRole('option')).toHaveLength(249);
    expect(screen.queryByText(cut)).toBeNull();
    await user.click(within(list).getByRole('option', { name: 'Country 248' }));
    expect(screen.getByRole('button', { name: /Country/ })).toHaveTextContent('Country 248');
  });

  it('an ordinary Select is still held to the default rows, says so, and the search finds the rest', async () => {
    render(<Host />);
    const { user, list } = await openList();
    expect(within(list).getAllByRole('option')).toHaveLength(PICK_DRAWN);
    expect(within(list).queryByRole('option', { name: 'Country 248' })).toBeNull();
    expect(screen.getByText(cut)).toHaveTextContent(String(PICK_DRAWN));
    await user.type(screen.getByRole('combobox', { name: 'Search: Country' }), '248');
    expect(screen.getAllByRole('option').map((x) => x.textContent)).toEqual(['Country 248']);
  });
});
