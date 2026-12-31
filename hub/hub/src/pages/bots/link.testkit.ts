// Tests only: "Give it a link" keeps its two choices behind a row each, one open at a time. This opens the row of one.
import { userEvent, within } from '@app/testing';
import calm from './parts/link/calm.strings.en.json';

/** The row of the name in the address, or of other websites, open in the window `dlg` (pressed only while it is closed). */
export async function openLinkRow(dlg: HTMLElement, row: 'name' | 'sites'): Promise<void> {
  const head = await within(dlg).findByRole('button', { name: (n) => n.startsWith(calm[row]) }, { timeout: 15000 });
  if (head.getAttribute('aria-expanded') !== 'true') await userEvent.click(head);
}
