// Vitest: an open Bot has the page to itself: no list of the other Bots stands beside it, "Back to list" leads to it. What a row said
// there, the list of all Bots says: the chat apps by name with the groups that wait and Telegram's privacy, the realm, the whole
// status with the sign of a Bot that works, why a locked Bot cannot be used, and how many Bots are paused on which computer.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kit from '@kit/strings.en.json';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ALL_BOTS, forgetNarrow, narrowRow, narrowRows, renderCards, renderNarrow } from './list.testkit';
import page from './page';
import strings from './strings.en.json';

afterEach(forgetNarrow);
beforeAll(async () => {
  await import('./view');
}, 30000);

const SLOW = { timeout: 10_000 };
const REALM = 'a1b2c3d4e5f60718293a4b5c';
const CHIEF = `c-atlas~${REALM}~chief`;
/** The row of a Bot in the table, by its own key: a name can be two Bots'. */
const rowOf = async (key: string): Promise<HTMLElement> => {
  await screen.findAllByRole('row', undefined, SLOW);
  const row = document.querySelector<HTMLElement>(`tr[data-row-id="${key}"]`);
  expect(row, `a row of ${key}`).not.toBeNull();
  return row!;
};
const apps = (row: HTMLElement) => [...row.querySelectorAll('[data-chat-app]')].map((m) => m.textContent?.trim());

describe('an open Bot', () => {
  it.each([['of many', undefined], ['of one', 'railOne']])('has no list of the Bots beside it, and the way back to the list (%s)', async (_name, state) => {
    await renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}`, ...(state ? { state } : {}) });
    await screen.findByRole('heading', { level: 2, name: 'Chief' }, SLOW);
    expect(document.querySelector('[data-rail]')).toBeNull();
    expect(document.querySelectorAll('[data-row-id]')).toHaveLength(0);
    expect(screen.getByRole('button', { name: kit['listDetail.backToList'] })).toBeInTheDocument();
  });
});

describe('the rows of the list of all Bots', () => {
  it('a Bot with chat apps: each app by its name, the groups that wait, Telegram\'s privacy, and the word that lets them in', async () => {
    await renderPage(page, { state: 'chatsWaiting', path: ALL_BOTS });
    const chief = await rowOf(CHIEF);
    expect(apps(chief).slice(0, 3)).toEqual(['Telegram', 'Slack', 'Discord']);
    expect(chief.textContent).toContain('2 groups waiting');
    expect(chief.textContent?.toLowerCase()).toContain(strings['list.privacySubject'].toLowerCase());
    expect(within(chief).getByRole('button', { name: strings['row.letInName'].replace('{{name}}', 'Chief') })).toHaveTextContent(strings['row.letIn']);
    // A Bot with one app and nothing that waits: the app alone, no word to press.
    const support = await rowOf(`c-atlas~${REALM}~support`);
    expect(apps(support)).toEqual(['Discord']);
    expect(support.textContent).not.toMatch(/waiting/);
    expect(within(support).queryByRole('button', { name: /^Let in/ })).toBeNull();
  });

  it('each row says its Bot\'s own realm', async () => {
    await renderPage(page, { state: 'chatsWaiting', path: ALL_BOTS });
    expect(within(await rowOf(CHIEF)).getByText('Acme client')).toBeInTheDocument();
    expect(within(await rowOf('c-atlas~c0ffee00c0ffee00c0ffee01~notes')).getByText('Personal')).toBeInTheDocument();
  });

  it('the whole status in words; only a Bot that works has the moving sign', async () => {
    await renderPage(page, { state: 'chatsWaiting', path: ALL_BOTS });
    const support = await rowOf(`c-atlas~${REALM}~support`);
    expect(within(support).getByText(strings['status.working'])).toBeInTheDocument();
    expect(support.querySelectorAll('[data-live-mark]')).toHaveLength(1);
    const chief = await rowOf(CHIEF);
    expect(within(chief).getByText(strings['status.idle'])).toBeInTheDocument();
    const digest = await rowOf(`c-atlas~${REALM}~digest`);
    expect(within(digest).getByText(strings['status.queuedN_other'].replace('{{count}}', '2'))).toBeInTheDocument();
    for (const quiet of [chief, digest]) expect(quiet.querySelector('[data-live-mark]')).toBeNull();
  });

  it('a locked Bot: its status says so in the table, and its card says why', async () => {
    // Harbor stands past the first page of the list: it is searched for.
    const { unmount } = await renderPage(page, { path: ALL_BOTS });
    await userEvent.type(await screen.findByRole('searchbox', undefined, SLOW), 'Harbor');
    const harbor = (await screen.findByText('Harbor', undefined, SLOW)).closest('tr') as HTMLElement;
    expect(within(harbor).getByText(strings['status.locked'])).toBeInTheDocument();
    unmount();
    await renderCards(page);
    await userEvent.type(await screen.findByRole('searchbox', undefined, SLOW), 'Harbor');
    const why = await screen.findByText(strings['now.locked'], { exact: false }, SLOW);
    expect(why.closest('[data-row-id]')?.textContent).toContain('Harbor');
  });

  describe('in a page too narrow for the table: two lines of one height for each Bot', () => {
    const line2 = (td: HTMLElement) => td.querySelector('[class*="listLine2"]') as HTMLElement;
    const fill = (td: HTMLElement) => td.querySelector('[data-list-fill]') as HTMLElement;
    const track = (td: HTMLElement) => td.querySelector<HTMLElement>('[class*="railStatusTrack"]') as HTMLElement;
    const phrases = (td: HTMLElement) => [...fill(td).querySelectorAll<HTMLElement>('[class*="railPhrase"]')].map((e) => e.textContent ?? '');

    it('no control among the words of the second line, only the row\'s own actions after them', async () => {
      await renderNarrow(page, { state: 'chatsWaiting' });
      const chief = narrowRow('Chief');
      const fields = line2(chief).querySelector('[class*="listMeta"]') as HTMLElement;
      expect(fields.children).toHaveLength(1);
      // A control there (the privacy tip's button) made the row stand taller than its neighbours: the note is words.
      expect(fields.querySelectorAll('button, a[href], [role="button"]')).toHaveLength(0);
      expect(line2(chief).querySelector('[data-row-actions]')?.textContent).toContain(strings['row.letIn']);
      expect(fill(chief).textContent).toContain('2 groups waiting');
      expect([...fill(chief).querySelectorAll('[data-chat-app]')].map((m) => m.getAttribute('aria-label'))).toEqual(['Telegram', 'Slack', 'Discord']);
      expect(fill(chief).textContent).toContain(strings['list.privacySubject']);
      expect([...fill(narrowRow('Support')).querySelectorAll('[data-chat-app]')].map((m) => m.getAttribute('aria-label'))).toEqual(['Discord']);
    });

    it('every row: one field that fills the second line, and no model of its own', async () => {
      await renderNarrow(page);
      expect(narrowRows().length).toBeGreaterThan(3);
      for (const td of narrowRows()) {
        const fields = [...(line2(td).querySelector('[class*="listMeta"]') as HTMLElement).children];
        expect(fields.length, td.textContent ?? '').toBeLessThanOrEqual(2);
        expect(fields.filter((f) => f.hasAttribute('data-list-fill'))).toHaveLength(1);
        expect(td.textContent).not.toContain(strings['col.model']);
      }
    });

    it('the realm is drawn where the Bots differ in it; one realm for all is only in the words for a screen reader', async () => {
      const { unmount } = await renderNarrow(page);
      expect(phrases(narrowRow('Notes'))[0]).toBe('Personal');
      unmount();
      await renderNarrow(page, { state: 'railOne' });
      const row = narrowRow('Chief');
      expect(fill(row).textContent).not.toContain('Acme client');
      const hidden = [...row.querySelectorAll<HTMLElement>('*')].filter((e) => e.textContent?.includes('Acme client'));
      expect(hidden.length, 'the realm is in the row').toBeGreaterThan(0);
      expect(hidden[hidden.length - 1]!.className).toMatch(/sr/i);
    });

    it('a dot only between two phrases, never before the first; what a Bot works on is in the row\'s words', async () => {
      await renderNarrow(page, { state: 'chatsWaiting' });
      const notes = phrases(narrowRow('Notes'));
      expect(notes).toHaveLength(2);
      expect(notes[0]).toBe('Personal');
      expect(notes[1]?.trim().startsWith('·')).toBe(true);
      expect(narrowRow('Support').textContent).toContain(strings['now.working']);
      // Its status says it already: the line does not say it a second time.
      expect(fill(narrowRow('Support')).textContent).not.toContain(strings['now.working']);
      for (const td of narrowRows()) expect(phrases(td)[0]?.trim().startsWith('·') ?? false, td.textContent ?? '').toBe(false);
    });

    it('the status: as wide on every row, a short word with the whole one beside it, a box only where the Bot waits on the person', async () => {
      await renderNarrow(page, { state: 'chatsWaiting' });
      for (const td of narrowRows()) {
        expect(track(td), td.textContent ?? '').not.toBeNull();
        // One width on every row comes from the stylesheet, never from the listed Bots.
        expect(track(td).getAttribute('style')).toBeNull();
        const word = (track(td).querySelector('[data-rail-status-word]') ?? track(td)).textContent ?? '';
        expect(track(td).hasAttribute('data-boxed'), td.textContent ?? '').toBe(word === strings['status.needsYou'] || word === strings['status.paused']);
      }
      const digest = track(narrowRow('Digest'));
      expect(digest.querySelector('[data-rail-status-word]')?.textContent).toBe(strings['status.queuedRail'].replace('{{count}}', '2'));
      expect(digest.textContent).toContain(strings['status.queuedN_other'].replace('{{count}}', '2'));
    });

    it('a locked Bot: no lock before its name, its status says it, with a short reason and the whole one in the words', async () => {
      await renderNarrow(page);
      await userEvent.type(await screen.findByRole('searchbox', undefined, SLOW), 'Harbor');
      await waitFor(() => expect(narrowRows()).toHaveLength(1), SLOW);
      const harbor = narrowRow('Harbor');
      expect(harbor.querySelector('[class*="listPrimary"] [class*="nameMark"]')).toBeNull();
      expect(track(harbor).textContent).toContain(strings['status.locked']);
      expect(fill(harbor).textContent).toContain(strings['now.lockedShort']);
      expect(harbor.textContent).toContain(strings['now.locked']);
    });
  });

  it('paused Bots stand in one group: how many there are, and a line for each computer with its own count, why, and Resume', async () => {
    await renderPage(page, { state: 'railPaused', path: ALL_BOTS });
    await screen.findByText('bright-crimson-lynx', undefined, SLOW);
    const lines = [...document.querySelectorAll<HTMLElement>('tr[data-group-depth="1"]')];
    const countOf = (row: Element | null | undefined) => row?.querySelector('[class*="groupCount"]')?.textContent;
    // The group with 3 Bots, then its lines: "2 more Bots" where one of that computer is listed, "1 Bot" where none is.
    expect(countOf(lines[0]?.previousElementSibling)).toBe('3 Bots');
    expect(lines.map(countOf)).toEqual(['2 more Bots', '1 Bot']);
    for (const [i, name] of ['sunny-red-lemur', 'glad-silver-falcon'].entries()) {
      expect(lines[i]?.textContent).toContain(name);
      expect(lines[i]?.textContent).toContain(strings['paused.why']);
    }
    // A header's only extra is a paused line's Resume.
    const extras = [...document.querySelectorAll('[data-group-extra], [data-group-extra-end], [data-group-extra-inline]')];
    expect(extras).toHaveLength(2);
    for (const e of extras) expect(e.textContent).toBe(strings['notice.resume']);
  });
});
