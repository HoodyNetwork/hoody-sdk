// Vitest: "Share a folder", opened for a folder by the address (`?share=…`), asks before the Storage tab's own address takes
// what was typed; an untouched one goes at once. The tab's other forms ask before another computer takes their place.
import { afterEach, beforeAll } from 'vitest';
import { keepsWords, press, typed, type Filled } from '@app/testing.kept';
import { cleanup, userEvent } from '@app/testing';
import page from './page';
import { shareRules } from './shares/fixtures';
import strings from './shares/strings.en.json';
import storage from './storage/strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 120_000);
afterEach(() => cleanup());

const STORAGE = '/files?files=old&a=atlas.00a1&tab=storage';
const folder = typed(strings['new.folder'], 'srv/data', true);
/** The field lists folders while it is typed in: Escape closes that list only. */
const chosen: Filled = {
  ...folder,
  fill: async (d) => {
    await folder.fill(d);
    if (document.activeElement?.getAttribute('aria-expanded') === 'true') await userEvent.keyboard('{Escape}');
  },
};

const PLACE = '/files?a=atlas.00a1&place=';

const OTHER = '/files?files=old&a=cedar.00c3&tab=storage';

keepsWords(page, [
  { what: 'a folder being shared', at: `${STORAGE}&share=%2Fsrv%2Fapp`, without: STORAGE, title: strings['new.title'], open: { rules: shareRules({ shares: [] }) }, ...chosen },
  // Opened by the tab's own buttons, no address names them: the tab with another computer in the first pane draws them anew.
  {
    what: 'a folder being shared, then another computer', at: STORAGE, without: OTHER, title: strings['new.title'], open: { rules: shareRules({ shares: [] }) },
    enter: () => press('button', strings['act.share']), ...chosen,
  },
  { what: 'new storage, then another computer', at: STORAGE, without: OTHER, title: storage.add, enter: () => press('button', storage.add), ...typed(/^Access key ID/, 'AKIDEXAMPLE') },
  // The page with the list of places: another place takes the form away as another tab did.
  { what: 'new storage, then another place', at: `${PLACE}add`, without: `${PLACE}shared`, title: storage.add, enter: () => press('button', /^Amazon S3/), ...typed(/^Access key ID/, 'AKIDEXAMPLE') },
  {
    what: 'a folder being shared, then another place', at: `${PLACE}shared`, without: `${PLACE}add`, title: strings['new.title'], open: { rules: shareRules({ shares: [] }) },
    enter: () => press('button', strings['act.share']), ...chosen,
  },
]);
