// A shared folder says why it can't be opened also while the share itself is on, and why its access can't be changed now.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it } from 'vitest';
import { ShareTiles, type ShareTile } from './ShareTiles';
import strings from './strings.en.json';

const tile = (o: Partial<ShareTile>): ShareTile => ({
  id: 's', path: '/srv/data', mode: 'readonly', from: undefined, fromName: 'cedar', to: undefined, toName: 'atlas', whole: false,
  onOpen: null, tip: undefined, state: null, still: false, reason: '', ends: undefined, buttons: [], menu: [], ...o,
});
const access = (o: object) => ({ id: 'readWrite', label: 'Allow changes', onAction: () => {}, ...o }) as ShareTile['menu'][number];

afterEach(cleanup);

it('on, but it cannot be opened: the reason stands in the row', () => {
  render(<ShareTiles label="shares" tiles={[tile({ reason: 'atlas is stopped.' })]} />);
  expect(screen.getByText('atlas is stopped.')).toBeInTheDocument();
});

it('a change of access that is off stays in the menu with its reason', async () => {
  render(<ShareTiles label="shares" tiles={[tile({ menu: [access({ isDisabled: true, disabledReason: 'Another change is under way.' })] })]} />);
  await userEvent.click(within(screen.getByRole('list', { name: 'shares' })).getByRole('button', { name: new RegExp(strings['tile.more'].replace('{{name}}', 'data')) }));
  expect(await screen.findByRole('menuitem', { name: /Allow changes/ })).toHaveAttribute('aria-disabled', 'true');
  expect(screen.getByText('Another change is under way.')).toBeInTheDocument();
});

it('a change of access that can be made is chosen in the row, not in the menu', () => {
  render(<ShareTiles label="shares" tiles={[tile({ menu: [access({})] })]} />);
  expect(screen.queryByRole('button', { name: new RegExp(strings['tile.more'].replace('{{name}}', 'data')) })).toBeNull();
});
