// Vitest: an Install given to the computer's agent closes "Add a tile", with no question, so the chat that opens is seen. The
// picker itself is not drawn here: only what the window does when the picker says so.
import { bootFixtureCore, CoreQueryProvider } from '@core';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EmptySlot, type EmptySlotProps } from './EmptySlot';
import type { PickerProps } from './Picker';
import strings from '../strings.en.json';

const S = strings as Record<string, string>;
vi.mock('./Picker', async (orig) => ({
  ...(await orig<object>()),
  Picker: ({ onInstall, onDirty }: PickerProps) => <><button onClick={() => onDirty?.(true)}>fill</button><button onClick={onInstall}>install</button></>,
}));

const picker: EmptySlotProps['picker'] = { computers: [], failed: false, onRetry: () => {}, recents: [], known: [], onBoard: [], realmName: null, onComputers: null };
function Slot() {
  const [open, setOpen] = useState(true);
  return (
    <CoreQueryProvider>
      <EmptySlot domId="slot-a" active hidden={false} only={false} keys addKey pickerOpen={open} onPickerOpen={setOpen} picker={picker}
        recents={[]} onPick={() => {}} onClose={() => {}} onActivate={() => {}} />
    </CoreQueryProvider>
  );
}
beforeEach(() => { bootFixtureCore({ rules: [] }); });
afterEach(cleanup);

it('closes at once, also with a form filled in', async () => {
  render(<Slot />);
  expect(await screen.findByRole('dialog', { name: S['picker.title'] })).toBeTruthy();
  fireEvent.click(screen.getByText('fill'));
  fireEvent.click(screen.getByText('install'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.queryByRole('alertdialog')).toBeNull();
});
