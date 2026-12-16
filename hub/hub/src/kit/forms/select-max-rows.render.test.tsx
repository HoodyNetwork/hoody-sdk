// Vitest: an open Select draws its own row count when the field passes one (maxRows): every country, the last one
// reachable without typing; a Select that passes none is still held to SELECT_MAX_ROWS and says how many more match.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { boot } from '@core/test/env';
import { type Option, SELECT_MAX_ROWS, Select } from './more';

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

describe('a Select with its own row count', () => {
  it('draws all 249 countries; one past row 100 is there to pick without typing', async () => {
    render(<Host maxRows={countries.length} />);
    const { user, list } = await openList();
    expect(within(list).getAllByRole('option')).toHaveLength(249);
    expect(screen.queryByText(/more match/)).toBeNull();
    await user.click(within(list).getByRole('option', { name: 'Country 248' }));
    expect(screen.getByRole('button', { name: /Country/ })).toHaveTextContent('Country 248');
  });

  it('an ordinary Select is still held to the default rows, and says how many more match', async () => {
    render(<Host />);
    const { list } = await openList();
    expect(within(list).getAllByRole('option')).toHaveLength(SELECT_MAX_ROWS);
    expect(within(list).queryByRole('option', { name: 'Country 248' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(`${249 - SELECT_MAX_ROWS} more match`);
  });
});
