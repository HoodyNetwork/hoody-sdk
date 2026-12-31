// Test helpers for Add a program's computer step: its rows are tiles (grid rows) in groups under one another, each under its name.
// The computer is chosen in the head's own field.
import { screen, waitFor } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import strings from '../strings.en.json';

type Name = string | RegExp;

const groups = () => [...document.querySelectorAll<HTMLElement>('[data-group]')];
/** The names of the groups shown, in order. */
export const groupNames = () => groups().map((g) => g.querySelector('h2, h3, h4, h5')?.textContent ?? '');
export const queryTile = (name: Name): HTMLElement | null => screen.queryAllByRole('row', { name })[0] ?? null;
export function tile(name: Name): HTMLElement {
  const found = queryTile(name);
  if (!found) throw new Error(`no tile ${String(name)} in ${groupNames().join(', ') || 'no groups'}`);
  return found;
}
export async function findTile(name: Name, timeout = 4000): Promise<HTMLElement> {
  let found: HTMLElement | null = null;
  await waitFor(() => { found = tile(name); }, { timeout, interval: 200 });
  return found!;
}
/** The names of the tiles shown, in order. */
export const tileNames = () => screen.queryAllByRole('row').map((r) => r.getAttribute('aria-label') ?? r.textContent ?? '');
/** The titles of the counted section cards, in order. */
export const cardTitles = () => screen.queryAllByRole('heading').map((h) => h.textContent ?? '').filter((x) => / · \d+$/.test(x));

/** The head's field: the computer the step is about. Null while Add a tile is closed. */
export const queryComputerField = (): HTMLElement | null => screen.queryAllByRole('button', { name: new RegExp(strings['picker.on']) }).find((b) => b.closest('[role="dialog"]')) ?? null;
export async function findComputerField(): Promise<HTMLElement> {
  let found: HTMLElement | null = null;
  await waitFor(() => { found = queryComputerField(); if (!found) throw new Error('Add a tile shows no computer field'); });
  return found!;
}
/** The step is about this computer: it opens on one by itself, another is chosen in the field. */
export async function onComputer(user: UserEvent, name: string): Promise<void> {
  const field = await findComputerField();
  if (field.textContent?.includes(name)) return;
  await user.click(field);
  await user.click(await screen.findByRole('option', { name: new RegExp(name) }));
  await waitFor(() => { if (!queryComputerField()?.textContent?.includes(name)) throw new Error(`the field does not say ${name}`); });
}
