// The open email has a visible Close beside Hide list: a pointer with no Escape key can always close the reader.
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { MB_MAIN } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };

describe('the reader has a Close', () => {
  it('Close details closes the open email', async () => {
    const r = await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001` });
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    // The pane's own header: the nearest one outside the conversation (each email has its own inside it).
    const list = await screen.findByRole('list', { name: strings['reader.thread'] }, WAIT);
    let head: Element | undefined;
    for (let p = list.parentElement; p && !head; p = p.parentElement) head = [...p.querySelectorAll('header')].find((h) => !list.contains(h));
    const close = await screen.findByRole('button', { name: kitStrings['listDetail.close'] }, WAIT);
    expect(head?.contains(close)).toBe(true);
    await userEvent.click(close);
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('sel'), WAIT);
    cleanup();
  });
});
