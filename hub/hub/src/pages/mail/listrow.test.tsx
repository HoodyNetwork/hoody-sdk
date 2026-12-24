// The mail list's table rows: the sender starts at one left edge on every row, read or unread (the unread dot has its
// own place), and an unread row says Unread to a screen reader. The list's rows: list.messages.test.tsx.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { MB_MAIN } from './fixtures';
import page from './page';
import { senderText } from './logic';
import { routes } from './routes';
import { composeWait } from './parts/common';
import strings from './strings.en.json';

const WAIT = { timeout: 5000 };

// A MarkCell's text is the element carrying data-weight; whatever comes before it in its cell box is a leading gutter.
function leadOf(text: Element): number {
  const outer = text.parentElement!;
  return [...outer.children].indexOf(text);
}

describe('mail list rows: one left edge', () => {
  for (const path of ['/mail', '/mail?group=0']) {
    it(`${path}: sender and subject each keep one start edge, on read and unread rows`, async () => {
      await renderPage(page, { path });
      await userEvent.click(await screen.findByRole('switch', { name: strings['list.table'] }, WAIT));
      await waitFor(() => expect(document.querySelectorAll('[data-weight]').length).toBeGreaterThan(6), WAIT);
      const rows = screen.getAllByRole('row').filter((r) => r.querySelector('[data-weight]'));
      expect(rows.length).toBeGreaterThan(2);
      let read = 0, unread = 0;
      for (const r of rows) {
        const texts = [...r.querySelectorAll('[data-weight]')];
        // The sender after the unread dot's place, which a read row keeps empty; subject and time start with their words.
        // All three share the row's weight.
        expect(texts.length).toBe(3);
        expect(texts.map(leadOf)).toEqual([1, 0, 0]);
        expect(new Set(texts.map((x) => x.getAttribute('data-weight'))).size).toBe(1);
        const isUnread = texts[0]!.getAttribute('data-weight') === 'strong';
        if (isUnread) unread++; else read++;
        expect(r.textContent?.includes(strings['col.unreadMark'])).toBe(isUnread);
      }
      expect(read).toBeGreaterThan(0);
      expect(unread).toBeGreaterThan(0);
      cleanup();
    });
  }
});

describe('mail list: one accent, and Compose waits for the mailboxes', () => {
  const railCompose = async (): Promise<HTMLElement> => screen.findByRole('button', { name: strings.compose }, WAIT);

  it('loaded: the rail Compose is on and the accent', async () => {
    await renderPage(page, { path: '/mail' });
    const compose = await railCompose();
    await waitFor(() => expect(compose.getAttribute('data-variant')).toBe('primary'), WAIT);
    expect(compose.getAttribute('aria-disabled')).not.toBe('true');
    cleanup();
  });

  it('while the mailboxes load, the rail Compose is off and not the accent', async () => {
    await renderPage(page, { state: 'loading', path: '/mail' });
    const compose = await railCompose();
    expect(compose.getAttribute('aria-disabled')).toBe('true');
    expect(compose).toHaveAccessibleDescription(strings['mailboxes.reading']);
    expect(compose.getAttribute('data-variant')).toBe('secondary');
    cleanup();
  });

  it('every read failed: the rail Compose is off', async () => {
    await renderPage(page, { state: 'error', path: '/mail' });
    const compose = await railCompose();
    await waitFor(() => expect(compose.getAttribute('aria-disabled')).toBe('true'), WAIT);
    cleanup();
  });

  it('only the mailboxes read failed (usage answered): the rail Compose is off and not the accent', async () => {
    let reads = 0;
    await renderPage(page, { path: '/mail', rules: [reply(routes.mailboxes, () => { reads += 1; return answers.refused(400, 'VALIDATION_ERROR'); })] });
    const compose = await railCompose();
    // Settled on the failure (not on the read still out): the reason is the one for mailboxes that did not load. One
    // refused read, no retry and no timer: the page shows the failed state and stops reading (view.tsx), so this settles
    // in one pass.
    await waitFor(() => expect(compose).toHaveAccessibleDescription(strings['compose.notLoaded']), WAIT);
    expect(compose.getAttribute('aria-disabled')).toBe('true');
    expect(compose.getAttribute('data-variant')).toBe('secondary');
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
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    const current = document.querySelector('[role="listitem"][aria-current="true"]')!;
    const date = current.querySelector('time')!;
    expect((date.textContent ?? '').trim().length).toBeGreaterThan(0);
    expect(date.getAttribute('datetime')).toMatch(/^\d{4}-/);
    expect(date.getAttribute('title') ?? '').toMatch(/\d{4}/);
    cleanup();
  });
});

describe('conversation sender line', () => {
  it('first participant whole, then +N; never a list of addresses', async () => {
    expect(senderText({ from: 'a@x.test', fromName: null, participants: ['a@x.test', 'b@y.test', 'c@z.test'] }, (f, n) => `${f} +${n}`)).toBe('a@x.test +2');
    expect(senderText({ from: 'a@x.test', fromName: null, participants: ['a@x.test'] }, (f, n) => `${f} +${n}`)).toBe('a@x.test');
    expect(senderText({ from: 'a@x.test', fromName: 'Ada', }, (f, n) => `${f} +${n}`)).toBe('Ada');
    await renderPage(page, { path: '/mail' });
    await userEvent.click(await screen.findByRole('switch', { name: strings['list.table'] }, WAIT));
    await waitFor(() => expect(document.querySelectorAll('[data-weight]').length).toBeGreaterThan(6), WAIT);
    const senders = [...document.querySelectorAll('[data-weight]')].filter((_, i) => i % 3 === 0);
    // The +N sits after the sender, outside the part an ellipsis cuts: a long address loses its end, never the count.
    expect(senders.some((e) => /\+\d+/.test(e.parentElement?.textContent ?? ''))).toBe(true);
    for (const e of senders) {
      expect(e.textContent ?? '').not.toMatch(/\+\d+/);
      expect(e.textContent ?? '').not.toMatch(/,/);
    }
    cleanup();
  });
});
