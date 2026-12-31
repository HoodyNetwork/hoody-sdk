// Earlier versions of a file: what counts as one, the comparison, and that bringing one back never costs the text of now.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { hostEnv } from '@core';
import { resetFiles, sentChanges } from './fixtures';
import page from './page';
import { resetUploads } from './uploadRun';
import { linesOf, versionsOf } from './versions';
import vs from './Versions.strings.en.json';

describe('versionsOf', () => {
  const page1 = (revisions: unknown[], over: object = {}) => ({ path: '/a', revisions, count: revisions.length, has_more: false, next_after_id: null, ...over });
  it('takes what has kept content, and no record of rights, or of a content that was not kept', () => {
    const got = versionsOf(page1([
      { id: 1, seq: 1, ts: 5, op: 'create', size_after: 3, blob: true, blob_after: true },
      { id: 2, seq: 2, ts: 6, op: 'chmod' },
      { id: 3, seq: 3, ts: 7, op: 'write', size_after: 9, blob: true, blob_after: false },
      { id: 4, seq: 4, ts: 8, op: 'copy', size: 4, blob: true },
    ], { head_matches_disk: true }));
    expect(got).toEqual({ items: [{ seq: 1, at: 5, size: 3 }, { seq: 4, at: 8, size: 4 }], known: true, next: null });
  });
  it('without the word that the file is as recorded, it is not known; another answer is none', () => {
    expect(versionsOf(page1([]))?.known).toBe(false);
    expect(versionsOf({ entries: [] })).toBeNull();
  });
  it('linesOf leaves out the two title lines and shows a gap for each place', () => {
    expect(linesOf('--- a/x (rev 1)\n+++ b/x (on disk)\n@@ -1 +1 @@\n-a\n+b\n@@ -9 +9 @@\n-c\n')).toBe('-a\n+b\n…\n-c');
    expect(linesOf('')).toBe('');
  });
});

describe('the window', () => {
  beforeAll(async () => { await import('./view'); }, 120_000);
  beforeEach(() => { resetFiles(); resetUploads(); hostEnv().local?.clear?.(); });
  const open = async (file: string, state = 'many') => {
    await renderPage(page, { state, path: `/files?a=atlas.00a1&ap=${encodeURIComponent('/home/ada')}` });
    const row = (await screen.findByText(file)).closest('[data-row-id]') as HTMLElement;
    await userEvent.click(within(row).getAllByRole('button').at(-1)!);
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${vs.title}`) }));
    const d = within(await screen.findByRole('dialog'));
    await userEvent.click((await d.findAllByRole('button', { name: /^Open the version/ })).at(-1)!);
    return d;
  };
  it('the text of now is kept too: the version takes the place of the file', async () => {
    const d = await open('notes.txt');
    await userEvent.click(await d.findByRole('button', { name: vs.bring }));
    await waitFor(() => expect(sentChanges).toEqual(['upload:/home/ada/notes.txt']));
    expect(await screen.findByText(/ is back\./)).toBeInTheDocument();
  });
  it('it is not certain that it is: the version goes beside the file, which is not touched', async () => {
    const d = await open('meeting-notes.md', 'placesHome');
    expect(await d.findByText(vs.besideWhy)).toBeInTheDocument();
    expect(d.queryByRole('button', { name: vs.bring })).toBeNull();
    await userEvent.click(d.getByRole('button', { name: vs.save }));
    await waitFor(() => expect(sentChanges).toEqual(['upload:/home/ada/meeting-notes-1.md']));
  });
});
