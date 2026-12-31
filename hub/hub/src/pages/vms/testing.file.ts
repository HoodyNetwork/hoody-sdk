// Tests only: a file of the computer chosen in the field called `label` (parts/VmFilePath.tsx). The field is a button that
// opens the chooser; a folder the computer does not list takes the typed path as it is.
import { expect } from 'vitest';
import { screen, userEvent, waitFor, within } from '@app/testing';

const WAIT = { timeout: 15000 };
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const fileField = (d: HTMLElement, label: string): Promise<HTMLElement> => within(d).findByRole('button', { name: new RegExp(escaped(label)) }, WAIT);

export async function chooseFile(d: HTMLElement, label: string, path: string): Promise<void> {
  await userEvent.click(await fileField(d, label));
  const chooser = await screen.findByRole('dialog', { name: label }, WAIT);
  await userEvent.type(await within(chooser).findByRole('combobox', undefined, WAIT), path);
  const go = () => within(chooser).getByRole('button', { name: new RegExp(`^Choose.*${escaped(path.slice(path.lastIndexOf('/') + 1))}$`) });
  await waitFor(() => expect(go()).toBeEnabled(), WAIT);
  await userEvent.click(go());
  // A file the sample computer does not list is asked for once; the chooser then offers to take it as typed.
  await waitFor(() => expect(screen.queryByRole('dialog', { name: label }) === null || within(chooser).queryByRole('button', { name: 'Use it anyway' }) !== null).toBe(true), WAIT);
  const anyway = screen.queryByRole('button', { name: 'Use it anyway' });
  if (anyway) await userEvent.click(anyway);
  await waitFor(() => expect(screen.queryByRole('dialog', { name: label })).toBeNull(), WAIT);
}
