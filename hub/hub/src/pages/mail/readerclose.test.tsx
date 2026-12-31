// The opened email has a visible way back at the start of its bar: a pointer with no Escape key can always close it. It
// names the list it leads to, and the list comes back where it was.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, userEvent, waitFor } from '@app/testing';
import { MB_MAIN } from './fixtures';
import { WAIT, back, lineOf, listed, noPane, readingPane, replyButton, search } from './list.testkit';
import page from './page';
import strings from './strings.en.json';

afterEach(() => { cleanup(); noPane(); });

describe('the way back from an opened email', () => {
  it('stands first in its bar and brings the list back', async () => {
    const r = await renderPage(page, { path: `/mail?sel=${MB_MAIN}%2Ft0001` });
    await replyButton();
    expect(document.querySelector('[data-read] button')).toHaveAccessibleName(/^Back to /);
    // The email stands in the list's place.
    expect(lineOf(`${MB_MAIN}/t0001`)).toBeNull();
    await back();
    await waitFor(() => expect(search(r).sel).toBeUndefined(), WAIT);
    await listed();
  });

  it('beside the list it closes the email, and the list stays', async () => {
    const r = await renderPage(page, { path: '/mail' });
    await readingPane();
    await userEvent.click(lineOf(`${MB_MAIN}/t0001`)!.querySelector('[data-email]')!);
    await waitFor(() => expect(search(r).sel).toBe(`${MB_MAIN}/t0001`), WAIT);
    await listed();
    const close = document.querySelector<HTMLElement>('[data-read] button')!;
    expect(close).toHaveAccessibleName(strings['reader.back']);
    await userEvent.click(close);
    await waitFor(() => expect(search(r).sel).toBeUndefined(), WAIT);
    await listed();
  });
});
