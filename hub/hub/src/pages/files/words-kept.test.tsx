// Vitest: "Share a folder", opened for a folder by the address (`?share=…`), asks before the Storage tab's own address takes
// what was chosen; an untouched one goes at once. The tab's other forms ask before another computer takes their place.
import { afterEach, beforeAll, expect } from 'vitest';
import { keepsWords, press, typed, WAIT, type Filled } from '@app/testing.kept';
import { cleanup, screen, userEvent, within } from '@app/testing';
import page from './page';
import { shareRules } from './shares/fixtures';
import strings from './shares/strings.en.json';
import storage from './storage/strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 120_000);
afterEach(() => cleanup());

const STORAGE = '/files?files=old&a=atlas.00a1&tab=storage';
/** The computer the folder is shared with, chosen from its list. */
const withOf = (d: HTMLElement) => within(d).findByRole('button', { name: new RegExp(strings['new.with']) }, WAIT);
const chosen: Filled = {
  fill: async (d) => {
    await userEvent.click(await withOf(d));
    const list = await screen.findByRole('dialog', { name: strings['new.with'] }, WAIT);
    await userEvent.click(within(list).getByRole('option', { name: /^cedar/ }));
  },
  holds: async (d) => { expect(await withOf(d)).toHaveTextContent('cedar'); },
};
/** The form of a service is named after it. */
const S3 = { title: /^Connect Amazon S3/, ...typed(/^Access key ID/, 'AKIDEXAMPLE') };

const PLACE = '/files?a=atlas.00a1&place=';

const OTHER = '/files?files=old&a=cedar.00c3&tab=storage';

keepsWords(page, [
  { what: 'a folder being shared', at: `${STORAGE}&share=%2Fsrv%2Fapp`, without: STORAGE, title: strings['new.title'], open: { rules: shareRules({ shares: [] }) }, ...chosen },
  // Opened by the tab's own buttons, no address names them: the tab with another computer in the first pane draws them anew.
  {
    what: 'a folder being shared, then another computer', at: STORAGE, without: OTHER, title: strings['new.title'], open: { rules: shareRules({ shares: [] }) },
    enter: () => press('button', strings['act.share']), ...chosen,
  },
  { what: 'new storage, then another computer', at: STORAGE, without: OTHER, enter: async () => { await press('button', storage.add); await press('button', /^Amazon S3/); }, ...S3 },
  // The page with the list of places: another place takes the form away as another tab did.
  { what: 'new storage, then another place', at: `${PLACE}add`, without: `${PLACE}shared`, enter: () => press('button', /^Amazon S3/), ...S3 },
  {
    what: 'a folder being shared, then another place', at: `${PLACE}shared`, without: `${PLACE}add`, title: strings['new.title'], open: { rules: shareRules({ shares: [] }) },
    // With no share yet the page has the button twice, in its head and in the empty place under it: both open the one form.
    enter: async () => userEvent.click((await screen.findAllByRole('button', { name: strings['act.share'] }, WAIT))[0]!), ...chosen,
  },
]);
