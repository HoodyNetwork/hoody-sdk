// The filter window finds a choice by words it does not show: a country by its English name in a translated Hub.
// drawn: the search stands in the window's own state, and that the other name is not shown is only known once it is drawn
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { FilterWindow } from './FilterWindow';

const LANDS = [['DE', 'Deutschland', 'Germany'], ['FI', 'Finnland', 'Finland'], ['FR', 'Frankreich', 'France'], ['GB', 'Vereinigtes Königreich', 'United Kingdom'], ['US', 'Vereinigte Staaten', 'United States'], ['SG', 'Singapur', 'Singapore'], ['PL', 'Polen', 'Poland'], ['CA', 'Kanada', 'Canada'], ['AU', 'Australien', 'Australia']] as const;

it.each(['Germany', 'Deutschland'])('"%s" leaves the one row, and the other name is not drawn', async (typed) => {
  render(<FilterWindow filters={[{ id: 'country', label: 'Land', value: undefined, onChange: () => undefined, options: LANDS.map(([value, label, says]) => ({ value, label, says })) }]} onClearAll={() => undefined} close={() => undefined} />);
  await userEvent.type(screen.getByRole('searchbox'), typed);
  const rows = screen.getAllByRole('option').map((x) => x.textContent);
  expect(rows).toEqual(['Deutschland']);
});
