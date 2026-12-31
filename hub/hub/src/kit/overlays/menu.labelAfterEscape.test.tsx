// The label of a row's three dots: focus that comes back from the closed menu does not open it over the next row; Tab does.
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from 'react-aria-components';
import { beforeEach, expect, it } from 'vitest';
import { boot } from '@core/test/env';
import { IconButton } from '../controls/Button';
import { ActionMenu } from './Menu';
import { Tooltip } from './Popover';

beforeEach(() => {
  boot();
});

const later = () => new Promise((done) => { setTimeout(done, 700); });

it('a button that is off says why, also when the focus comes back to it after Escape', async () => {
  render(<IconButton icon="trash" label="Delete" isDisabled disabledReason="Stop it first" />);
  await userEvent.keyboard('{Escape}');
  act(() => screen.getByRole('button', { name: 'Delete' }).focus());
  await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Stop it first'));
});

it('a tip around any button: not when the focus comes back after Escape, unless the button is off; Tab shows it', async () => {
  render(<>
    <Tooltip content="Actions for two"><Button aria-label="Two">…</Button></Tooltip>
    <Tooltip content="Only the owner can"><Button aria-label="Off" aria-disabled>…</Button></Tooltip>
  </>);
  await userEvent.keyboard('{Escape}');
  act(() => screen.getByRole('button', { name: 'Two' }).focus());
  await later();
  expect(screen.queryByRole('tooltip')).toBeNull();
  act(() => screen.getByRole('button', { name: 'Off' }).focus());
  await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Only the owner can'));
  await userEvent.tab({ shift: true });
  await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Actions for two'));
});

it('Escape closes the menu and the focus comes back without the label; Tab away and back shows it', async () => {
  render(<>
    <ActionMenu label="Actions for one" items={[{ id: 'open', label: 'Open', onAction: () => undefined }]} />
    <button type="button">Next</button>
  </>);
  const dots = screen.getByRole('button', { name: 'Actions for one' });
  await userEvent.tab();
  expect(document.activeElement).toBe(dots);
  await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Actions for one'));
  await userEvent.keyboard('{Enter}');
  await screen.findByRole('menu');
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(dots));
  await later();
  expect(screen.queryByRole('tooltip')).toBeNull();
  await userEvent.tab();
  await userEvent.tab({ shift: true });
  expect(document.activeElement).toBe(dots);
  await waitFor(() => expect(screen.getByRole('tooltip')).toHaveTextContent('Actions for one'));
});
