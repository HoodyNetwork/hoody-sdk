// The mail list's lines: the same parts in the same order on every line, read or unread, and an unread one says Unread to
// a screen reader; Compose on a phone. What a line does: list.messages.test.tsx.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN } from './fixtures';
import { lines, listed, noPane, phone, replyButton } from './list.testkit';
import page from './page';
import { senderText } from './logic';
import { routes } from './routes';
import { composeWait } from './parts/common';
import strings from './strings.en.json';

const WAIT = { timeout: 5000 };

describe('mail list lines: one form', () => {
  for (const path of ['/mail', '/mail?group=0']) {
    it(`${path}: every line has the same parts in the same order, read or unread, and an unread one says so`, async () => {
      await renderPage(page, { path });
      await listed(4);
      let read = 0, unread = 0;
      for (const l of lines()) {
        const parts = [...l.querySelector('[data-email]')!.children].map((x) => x.className);
        expect(parts).toEqual([...lines()[0]!.querySelector('[data-email]')!.children].map((x) => x.className));
        const isUnread = l.hasAttribute('data-unread');
        if (isUnread) unread++; else read++;
        // Said before the sender. The mark of its mailbox says how many are unread there, which is not about this email.
        expect(l.querySelector('[data-email]')!.firstElementChild!.textContent.includes(strings['col.unreadMark'])).toBe(isUnread);
      }
      expect(read).toBeGreaterThan(0);
      expect(unread).toBeGreaterThan(0);
      cleanup();
    });
  }
});

// Beside the page the Hub's menu carries Compose; on a phone the list's own head does.
describe('mail list: one accent, and Compose waits for the mailboxes', () => {
  beforeEach(() => phone());
  afterEach(() => noPane());
  const railCompose = async (): Promise<HTMLElement> => screen.findByRole('button', { name: strings.compose }, WAIT);

  it('loaded: the rail Compose is on and the accent', async () => {
    await renderPage(page, { path: '/mail' });
    const compose = await railCompose();
    await waitFor(() => expect(compose.getAttribute('data-variant')).toBe('primary'), WAIT);
    expect(compose.getAttribute('aria-disabled')).not.toBe('true');
    cleanup();
  });

  // Until the mailboxes are known the page is its loading or failed state alone: no Compose that could be pressed.
  const noCompose = () => expect(screen.queryByRole('button', { name: strings.compose })).toBeNull();
  const tryAgain = () => screen.findByRole('button', { name: /^Try again/ }, WAIT);

  it('while the mailboxes load there is no Compose', async () => {
    await renderPage(page, { state: 'loading', path: '/mail' });
    await screen.findByRole('heading', { name: strings['tab.mail'], level: 1 }, WAIT);
    noCompose();
    cleanup();
  });

  it('every read failed: Try again, and no Compose', async () => {
    await renderPage(page, { state: 'error', path: '/mail' });
    await tryAgain();
    noCompose();
    cleanup();
  });

  it('only the mailboxes read failed (usage answered): Try again, and no Compose', async () => {
    let reads = 0;
    await renderPage(page, { path: '/mail', rules: [reply(routes.mailboxes, () => { reads += 1; return answers.refused(400, 'VALIDATION_ERROR'); })] });
    // One refused read, no retry and no timer: the page shows the failed state and stops reading (view.tsx).
    await tryAgain();
    noCompose();
    // The failed read is not read again and again (a loading/failed loop is what made this slow under load).
    const settled = reads;
    await new Promise((r) => setTimeout(r, 300));
    expect(reads).toBe(settled);
    cleanup();
  });

  it('a re-read that fails while the last good mailboxes are on hand keeps Compose on', () => {
    const t = (k: string): string => k;
    const boxes = [] as unknown as NonNullable<Parameters<typeof composeWait>[1]['mailboxes']>;
    expect(composeWait(t as never, { loading: false, mailboxesError: new Error('500'), mailboxes: boxes })).toBeUndefined();
    expect(composeWait(t as never, { loading: false, mailboxesError: new Error('500'), mailboxes: undefined })).toBe('compose.notLoaded');
  });
});

describe('reader byline', () => {
  it('the date is one whole piece, with the exact moment for assistive technology', async () => {
    await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001` });
    await replyButton();
    const current = document.querySelector('[role="listitem"][aria-current="true"]')!;
    const date = current.querySelector('time')!;
    expect((date.textContent ?? '').trim().length).toBeGreaterThan(0);
    expect(date.getAttribute('datetime')).toMatch(/^\d{4}-/);
    expect(date.textContent ?? '', 'the whole date stands in sight').toMatch(/\d{4}/);
    cleanup();
  });
});

describe('conversation sender line', () => {
  it('first participant whole, then +N; never a list of addresses', async () => {
    expect(senderText({ from: 'a@x.test', fromName: null, participants: ['a@x.test', 'b@y.test', 'c@z.test'] }, (f, n) => `${f} +${n}`)).toBe('a@x.test +2');
    expect(senderText({ from: 'a@x.test', fromName: null, participants: ['a@x.test'] }, (f, n) => `${f} +${n}`)).toBe('a@x.test');
    expect(senderText({ from: 'a@x.test', fromName: 'Ada', }, (f, n) => `${f} +${n}`)).toBe('Ada');
    await renderPage(page, { path: '/mail' });
    await listed(4);
    const senders = lines().map((l) => l.querySelector('[data-email] bdi')!);
    // The +N sits after the sender, outside the part an ellipsis cuts: a long address loses its end, never the count.
    expect(senders.some((e) => /^\+\d+$/.test(e.nextElementSibling?.textContent ?? ''))).toBe(true);
    for (const e of senders) {
      expect(e.textContent ?? '').not.toMatch(/\+\d+/);
      expect(e.textContent ?? '').not.toMatch(/,/);
    }
    cleanup();
  });
});
