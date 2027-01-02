// For the tests of a chat app's window. A browser opens it on its settings: a menu of pages, and on a page the rows that lead deeper;
// the terminal draws Setup, People, Chats and Settings beside each other, with Setup as a Verdict and a Track. Both use the same
// parts and sends.
import { hostEnv } from '@core';
import { screen, userEvent, within } from '@app/testing';
import { afterEach, beforeEach, vi } from 'vitest';
import { placeOf, type AppPlace } from './appPlaces';
import { settingRow } from './chatSettings';
import guide from './parts/apps/guide.strings.en.json';
import pages from './parts/apps/pages.strings.en.json';
import words from './strings.en.json';

const ROW = { reads: guide['row.reads'], token: /^Tokens?$/, join: /^Add to a (group|channel|server)$/, owner: guide['do.owner'] } as const;
type Part = keyof typeof ROW | 'settings' | 'people' | 'chats';

/** A browser: one page of the window, by its name in the menu. */
export async function openPlace(place: AppPlace): Promise<HTMLElement> {
  const d = await screen.findByRole('dialog');
  // The owner's step has the window to itself: its way back leads to the settings.
  if (!within(d).queryByRole('button', { name: pages[place] })) await userEvent.click(await within(d).findByRole('button', { name: /^Back to / }));
  await userEvent.click(await within(d).findByRole('button', { name: pages[place] }));
  return d;
}

/** Opens one part of the window from wherever it is. 'settings' in a browser: the first page of settings. */
export async function openPart(part: Part): Promise<HTMLElement> {
  if (hostEnv().browserPage !== true && (part === 'people' || part === 'chats' || part === 'settings')) {
    const t = await screen.findByRole('dialog');
    await userEvent.click(await within(t).findByRole('button', { name: words[`chan.rail.${part}`] }));
    return t;
  }
  const d = await openPlace(part === 'token' ? 'limits' : part === 'settings' ? 'who' : part === 'people' ? 'people' : 'chats');
  if (part !== 'settings' && part !== 'people' && part !== 'chats') await userEvent.click(await within(d).findByRole('button', { name: ROW[part] }));
  return d;
}

/** A browser: the page a setting stands on, with "More" open when it is not in sight. Returns the setting's field. */
export async function openSetting(name: string): Promise<HTMLElement> {
  const row = settingRow(name);
  if (row === undefined) throw new Error(`no setting ${name}`);
  const d = await openPlace(placeOf(row));
  const label = words[`set.n.${name}` as keyof typeof words];
  const field = () => [...d.querySelectorAll<HTMLElement>('[data-chat-field]')].find((x) => x.textContent?.includes(label));
  const fold = within(d).getByRole('button', { name: new RegExp(`^${pages.more}`) });
  const folded = document.getElementById(fold.getAttribute('aria-controls') ?? '');
  if (fold.getAttribute('aria-expanded') !== 'true' && (!field() || folded?.contains(field() ?? null))) await userEvent.click(fold);
  const at = field();
  if (!at) throw new Error(`${name} is not on its page`);
  return at;
}

/** The tests of this file read the window as the terminal draws it. */
export function drawnForTerminal(): void {
  beforeEach(() => { vi.spyOn(hostEnv(), 'browserPage', 'get').mockReturnValue(false); });
  afterEach(() => { vi.restoreAllMocks(); });
}
