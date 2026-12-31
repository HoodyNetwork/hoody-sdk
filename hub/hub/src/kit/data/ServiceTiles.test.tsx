import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ServiceTiles, type ServiceTile } from './ServiceTiles';

const items: ServiceTile[] = [
  { id: 'drive', name: 'Google Drive', line: 'With a token', mark: <svg /> },
  { id: 'box', name: 'Box', line: 'With a token', mark: <svg />, isDisabled: true },
  { id: '', name: 'Another service', mark: <svg />, isWide: true },
];

describe('ServiceTiles', () => {
  it('is a named list with one button per service, and a press says which one', async () => {
    const onPress = vi.fn();
    render(<ServiceTiles label="Services" items={items} onPress={onPress} />);
    expect(within(screen.getByRole('list', { name: 'Services' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Google Drive', 'Box', 'Another service']);
    await userEvent.click(screen.getByRole('button', { name: 'Google Drive' }));
    await userEvent.click(screen.getByRole('button', { name: 'Another service' }));
    expect(onPress.mock.calls).toEqual([['drive'], ['']]);
  });

  it('beside its mark a tile also says its line; one that is off cannot be pressed', async () => {
    const onPress = vi.fn();
    render(<ServiceTiles label="Services" items={items} layout="beside" onPress={onPress} />);
    expect(screen.getByRole('button', { name: 'Google Drive With a token' })).toBeEnabled();
    const off = screen.getByRole('button', { name: 'Box With a token' });
    expect(off).toBeDisabled();
    await userEvent.click(off);
    expect(onPress).not.toHaveBeenCalled();
  });
});
