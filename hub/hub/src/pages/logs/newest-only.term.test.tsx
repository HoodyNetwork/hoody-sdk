// Logs in the terminal, account activity: an answer that looked at only the newest entries of the range says so above the
// list, whole at both sizes, and the count reads "5+"; an answer without the field (an older API) says nothing.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import './fixtures';
import { installFixtureApi } from './fixtureApiSeam';
import strings from './strings.en.json';
import { fixtureApi } from './world';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; installFixtureApi(fixtureApi); });

const SAID = strings['st.newestOnly'].replace('{{n}}', '100,000').replace('{{choice}}', strings['win.around']);
/** The page's words in reading order: a wrapped sentence is one again (side menu, borders and marks dropped). */
const words = (frame: string): string => frame.replace(/^.{23}│/gmu, ' ').replace(/[│┃║▌▐█▀▄░▒▓]/gu, ' ').replace(/\s+/gu, ' ');

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  for (const capped of [true, undefined]) {
    test(`${capped ? 'shortened: said, and "5+"' : 'no such field: nothing said'} (${cols}x${rows})`, async () => {
      s = await renderPage({
        page: 'logs', path: '/logs?src=account', cols, rows,
        afterBoot: () => { installFixtureApi((world) => fixtureApi({ ...world, ...(capped ? { accountCap: 100_000 } : {}) })); },
      });
      const text = words(await s.settle());
      expect(text).toContain(capped ? '5+ account actions' : '5 account actions');
      if (capped) expect(text).toContain(SAID);
      else expect(text).not.toContain(strings['st.newestOnly'].split('{{n}}')[0]!.trim());
      expect(s.traps).toEqual([]);
      expect(s.failures).toEqual([]);
    }, 180_000);
  }
}
