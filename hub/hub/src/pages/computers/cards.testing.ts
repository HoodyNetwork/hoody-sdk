// For tests: one computer in "All computers" (a card, or a row of the List), its "..." menu, and picking several.
import { expect } from 'vitest';
import { screen, userEvent, waitFor, within } from '@app/testing';
import { DANGER_STANDS_MS } from '@kit/overlays/Menu.still';
import own from './parts/inside/all/strings.en.json';
import quick from './quick/strings.en.json';

const LONG = { timeout: 15_000 };

/** The card or row of the computer with this name. */
export const cardOf = (name: string): Promise<HTMLElement> => waitFor(() => {
  // A row of the List has the name in the piece that opens the computer's card on hover, inside the strong.
  const found = [...document.querySelectorAll<HTMLElement>('[data-row-id]')].find((r) => within(r).queryAllByText(name, { selector: 'strong, strong *' }).length > 0);
  if (!found) throw new Error(`no computer called ${name}`);
  return found;
}, LONG);

/** Opens the menu of one computer. */
export async function menuOf(name: string): Promise<HTMLElement> {
  // One of many small cards is its name and its state until it is known to be in sight; the button comes a moment after them.
  await userEvent.click(await within(await cardOf(name)).findByRole('button', { name: (label) => label === own['tile.menu'].replace('{{name}}', name) || label === 'Row actions' }, LONG));
  await screen.findByRole('menu', {}, LONG);
  // A card's menu opens with what is done often; the rest comes with More, in the same menu.
  await waitFor(() => expect(screen.getAllByRole('menuitem').length).toBeGreaterThan(1), LONG);
  const more = screen.queryByRole('menuitem', { name: quick.more });
  if (more) {
    await userEvent.click(more);
    // Stop, Restart and their like take no press in the first moment they stand under the pointer (kit/overlays/Menu.still.ts).
    await new Promise((go) => { setTimeout(go, DANGER_STANDS_MS + 20); });
  }
  return screen.findByRole('menu', {}, LONG);
}

/** Presses one entry of a computer's menu. */
export async function pressIn(name: string, entry: string): Promise<void> {
  await userEvent.click(within(await menuOf(name)).getByRole('menuitem', { name: new RegExp(entry) }));
}

/** Starts picking, in the menu beside Cards / List. */
export async function startPicking(): Promise<void> {
  await userEvent.click(await screen.findByRole('button', { name: own.more }, LONG));
  await userEvent.click(await screen.findByRole('menuitem', { name: own.pick }, LONG));
}

/** Starts picking and picks these computers. */
export async function pickComputers(...names: string[]): Promise<void> {
  await cardOf(names[0]!);
  await startPicking();
  for (const name of names) await userEvent.click(within(await cardOf(name)).getByRole('checkbox'));
}
