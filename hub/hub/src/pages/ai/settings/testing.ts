// For the tests of the settings lists: finds what a row offers where a person finds it, whether the row stands large (its switch, a press on
// its words, the rest in "...") or in the table (everything in "..."); and types a folder into the Hub's folder chooser.
import folderWords from '@kit/pick/folder.strings.en.json';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** The row that shows `el`: the large row, or the smallest element around it that holds the row's menu. */
export const rowOf = (el: HTMLElement): HTMLElement => {
  let n: HTMLElement | null = el;
  while (n && n.tagName !== 'LI' && !n.querySelector('[data-row-menu]')) n = n.parentElement;
  return n as HTMLElement;
};

/** The row's own control named `item`; opens the row's menu only when the action stands there. */
export async function rowAct(row: HTMLElement, item: string): Promise<HTMLElement> {
  // The switch is named by what a press does ("Turn off: Guard shell"), the row's words by what they open ("Guard shell, Edit").
  const [control] = within(row).queryAllByRole('switch', { hidden: true, name: new RegExp(`^${item}`) });
  if (control) return control;
  const [words] = row.matches('[data-opens]') ? within(row).queryAllByRole('button', { hidden: true, name: new RegExp(`, ${item}[^,]*$`) }) : [];
  if (words) return words;
  if (screen.queryByRole('menu') === null) await userEvent.click(row.querySelector<HTMLElement>('[data-row-menu] button')!);
  return screen.findByRole('menuitem', { name: new RegExp(item) });
}

export const isOff = (el: HTMLElement): boolean => el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true';

/** Opens the folder chooser of the field named `field` and types `path`; Enter then chooses it. */
export async function typeFolder(field: string, path: string): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: new RegExp(field) }));
  await userEvent.type(within(await screen.findByRole('dialog')).getByRole('combobox'), path);
}

/** Enter in the folder chooser: the typed path is looked for once and chosen; where nothing answers for it, "Use it anyway" is pressed. */
export async function chooseTyped(): Promise<void> {
  await userEvent.keyboard('{Enter}');
  await waitFor(() => {
    if (screen.queryByRole('combobox') && !screen.queryByRole('button', { name: folderWords.anyway })) throw new Error('the folder is still being looked for');
  }, { timeout: 5000 });
  const anyway = screen.queryByRole('button', { name: folderWords.anyway });
  if (anyway) await userEvent.click(anyway);
}
