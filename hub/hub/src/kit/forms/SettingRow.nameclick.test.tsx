// Vitest: a click on a row's name puts the cursor into the row's one typed field, as a native label does, and a screen
// reader reads that name with the field. Grouped, in a settings form and standing alone.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { ReactNode } from 'react';
import { TextField } from './fields';
import { NumberField } from './NumberField';
import { SettingGroup } from './SettingGroup';
import { SettingRow } from './SettingRow';
import { SettingsForm } from './SettingsForm';

afterEach(() => cleanup());

const PLACES: readonly [string, (row: ReactNode) => ReactNode][] = [
  ['in a group', (row) => <SettingGroup variant="field" label="Mailbox">{row}</SettingGroup>],
  ['in a settings form', (row) => <SettingsForm><SettingGroup variant="field" label="Mailbox">{row}</SettingGroup></SettingsForm>],
  ['alone', (row) => row],
];

describe.each(PLACES)('a click on the name of a row %s', (_where, put) => {
  it('puts the cursor into its text field, which keeps the name', async () => {
    render(put(<SettingRow label="Display name" help="Seen by people.">{(ids) => <TextField aria-label="Display name" aria-describedby={ids.helpId} />}</SettingRow>));
    await userEvent.click(screen.getByText('Display name'));
    const field = screen.getByRole('textbox', { name: 'Display name' });
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription('Seen by people.');
  });

  it('puts it into a text of several lines and into a number', async () => {
    render(put(<><SettingRow label="Signature"><TextField aria-label="Signature" multiline /></SettingRow><SettingRow label="Days"><NumberField aria-label="Days" value={7} onChange={() => undefined} /></SettingRow></>));
    await userEvent.click(screen.getByText('Signature'));
    expect(screen.getByRole('textbox', { name: 'Signature' })).toHaveFocus();
    await userEvent.click(screen.getByText('Days'));
    expect(screen.getByRole('textbox', { name: 'Days' })).toHaveFocus();
  });

  it('leaves a field with a label of its own: the row names something else', async () => {
    render(put(<SettingRow label="Limit"><TextField label="Dollars a day" /></SettingRow>));
    await userEvent.click(screen.getByText('Limit'));
    expect(screen.getByRole('textbox', { name: 'Dollars a day' })).not.toHaveFocus();
  });

  it('takes nothing where the row has two fields, or only one that is off', async () => {
    render(put(<><SettingRow label="Range"><TextField aria-label="From" /><TextField aria-label="To" /></SettingRow><SettingRow label="Plan"><TextField aria-label="Plan" isDisabled /></SettingRow></>));
    await userEvent.click(screen.getByText('Range'));
    await userEvent.click(screen.getByText('Plan'));
    expect(document.body).toHaveFocus();
  });
});

it('leaves a control that stands in the name to itself', async () => {
  render(<SettingGroup variant="field" label="Mailbox"><SettingRow label={<>Realm <button type="button">What is it?</button></>}><TextField aria-label="Realm" /></SettingRow></SettingGroup>);
  const inName = screen.getByRole('button', { name: 'What is it?' });
  await userEvent.click(inName);
  expect(inName).toHaveFocus();
});
