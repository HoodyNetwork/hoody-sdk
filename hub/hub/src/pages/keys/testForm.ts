// Test-only helpers for the form of a key (Edit key, New key). On the web the limits (end, addresses, making keys) and each
// group of rights are folded: a test opens them first, as a person does.
import { waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import strings from './strings.en.json';

const LIMITS = new RegExp(`^${strings['nk.limitsTitle']}`);

/** Opens Limits, when it is folded. */
export async function openLimits(d: HTMLElement): Promise<void> {
  const fold = await within(d).findByRole('button', { name: LIMITS }, { timeout: 8000 });
  if (fold.getAttribute('aria-expanded') !== 'true') await userEvent.click(fold);
}

/** Edit key: opens the realms it works in, when they are folded. */
export async function openRealms(d: HTMLElement): Promise<void> {
  const fold = await within(d).findByRole('button', { name: new RegExp(`^${strings['nk.works']}`) }, { timeout: 8000 });
  if (fold.getAttribute('aria-expanded') !== 'true') await userEvent.click(fold);
}

/** The box of one right; the folded groups are opened until it shows. In Edit key all rights stand in a fold of their own. */
export async function findRight(d: HTMLElement, label: string | RegExp): Promise<HTMLElement> {
  const box = () => within(d).queryByRole('checkbox', { name: label });
  const all = within(d).queryByRole('button', { name: new RegExp(`^${strings['insp.rights']}`), expanded: false });
  if (all) await userEvent.click(all);
  return waitFor(
    async () => {
      // A group's button stands beside the box that ticks the whole group; every other closed button (Start from, a
      // question, Limits) is left alone: the window of Start from would hide the rest.
      const groups = within(d)
        .queryAllByRole('button', { expanded: false })
        .filter((b) => b.parentElement?.querySelector('input[type="checkbox"]'));
      for (const g of box() ? [] : groups) {
        await userEvent.click(g);
        if (box()) break;
      }
      const found = box();
      if (!found) throw new Error(`no checkbox ${label}`);
      return found;
    },
    { timeout: 8000, interval: 200 },
  );
}

/** The field for a realm's id (its fold carries the same words). */
export const realmIdField = (d: HTMLElement): HTMLElement => within(d).getByRole('textbox', { name: strings['nk.add'] });
