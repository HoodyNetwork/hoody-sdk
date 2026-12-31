// Email in the terminal Hub's shell: the sidebar shows a page's own count (its manifest navCount:
// Email's unread mail) as the web's sidebar does, and so does the narrow page list; typed text in the palette finds the
// mailboxes (the navCount reader's items) with where = Email. (g m is held by keymap.term.test.tsx's TABLE
// coverage and shell/shortcuts.test.tsx over the shared JUMPS.)
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | The sidebar's Email row carries the unread count | 'sidebar' |
// | 2 | The narrow page list ([) carries it too | 'narrow' |
// | 3 | Typing a mailbox address lists that mailbox, where Email | 'palette' |
// | 4 | One settle() waits for the count reader's import (render.ts counts navCount loads), even a slow one | 'sidebar' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import mail from '../../pages/mail/page';

// Email's count reader is imported slowly the first time (this file runs in a process of its own: term check runs one
// per file), before the harness counts its loads: a settle() that did not wait for navCount imports went idle before
// it and drew the Email row without its count. Bun.sleep is no Hub timer, so only the import counting can wait for it.
const nc = mail.navCount as unknown as { load: () => Promise<unknown> };
const first = nc.load;
nc.load = async () => {
  await Bun.sleep(3000);
  return first();
};

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const emailRow = (frame: string): string => frame.split('\n').map((l) => l.slice(0, 23)).find((l) => /^[ ▌]Email\b/.test(l)) ?? '';

test('sidebar: the Email row carries the unread count', async () => {
  s = await renderPage({ page: 'notes', cols: 120, rows: 40 });
  const f = await s.settle();
  expect(emailRow(f), f).toMatch(/^ Email\s+\d+\s*$/);
}, 240_000);

test('narrow: the page list carries the Email count', async () => {
  s = await renderPage({ page: 'notes', cols: 80, rows: 24 });
  await s.settle();
  await s.keys.press('[');
  await s.settle();
  // The list opens on the current page, and Email stands below what 24 rows show: down until it is there.
  let f = s.frame;
  for (let i = 0; i < 30 && !/Email\s+\d+/.test(f); i++) { await s.keys.press('down'); f = await s.settle(); }
  expect(f, f).toMatch(/Email\s+\d+/);
}, 240_000);

test('palette: a typed mailbox address lists that mailbox, where Email', async () => {
  s = await renderPage({ page: 'notes', cols: 120, rows: 40 });
  await s.settle();
  await s.keys.press('k', { ctrl: true });
  await s.settle();
  await s.keys.type('ada@hoody');
  const f = await s.settle();
  const row = f.split('\n').find((l) => l.includes('ada@hoody.email')) ?? '';
  expect(row, f).toContain('Email');
}, 240_000);
