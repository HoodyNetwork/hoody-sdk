// Test-only helpers for the key inspector (the side pane a key row opens). The pane is the region "Details" (taken as
// the outermost one, should a region inside it ever carry the same name). Pause or Resume, Edit key…
// and, while the last change is not confirmed, Check again sit in the pane's footer; Copy with a new secret… and
// Delete key… are items of the header's ⋯ ("More for <name>").
import { expect } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import strings from './strings.en.json';

const PANE = 'Details';

/** The open key pane (the outermost region "Details"). */
export function inspPane(): HTMLElement {
  const all = screen.getAllByRole('region', { name: PANE });
  const outer = all.find((r) => !all.some((o) => o !== r && o.contains(r)));
  if (!outer) throw new Error('no key pane');
  return outer;
}

/** The open key pane, waited for. */
export async function findInspPane(timeout = 8000): Promise<HTMLElement> {
  return waitFor(() => inspPane(), { timeout });
}

/** The pane's sticky footer (Pause or Resume, Edit key…, or Check again), or null when it shows nothing. */
export function inspFooter(): HTMLElement | null {
  return inspPane().querySelector('footer');
}

/** The ⋯ of the open pane's header, named "More for <name>". */
export function inspMore(name?: string): HTMLElement {
  const label = name !== undefined
    ? strings['insp.more'].replace('{{name}}', name)
    : new RegExp(`^${strings['insp.more'].replace('{{name}}', '.*')}$`);
  return within(inspPane()).getByRole('button', { name: label });
}

/** Opens the pane's ⋯ and returns its menu. */
export async function openInspMenu(name?: string): Promise<HTMLElement> {
  const more = await waitFor(() => inspMore(name), { timeout: 8000 });
  await userEvent.click(more);
  return screen.findByRole('menu');
}

/** The item of the pane's ⋯ (opened first) named exactly by `label`. */
export async function inspMenuItem(label: string, name?: string): Promise<HTMLElement> {
  const menu = await openInspMenu(name);
  return within(menu).getByRole('menuitem', { name: (n: string) => n === label || n.startsWith(label) });
}

/** Opens the pane's ⋯ and picks the item named by `label` (Copy with a new secret…, Delete key…). */
export async function pickInsp(label: string, name?: string): Promise<void> {
  await userEvent.click(await inspMenuItem(label, name));
}

/** True when a menu item is off (React Aria marks it aria-disabled). */
export const itemOff = (el: Element): boolean => el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('data-disabled');

/** The items of the pane's ⋯, each with its label and whether it is off; the menu is closed again (Escape). */
export async function inspMenuItems(name?: string): Promise<{ label: string; off: boolean }[]> {
  const menu = await openInspMenu(name);
  const items = within(menu).getAllByRole('menuitem').map((i) => ({ label: i.textContent ?? '', off: itemOff(i) }));
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  return items;
}
