// Beside the list the newest email shows by itself and stays unread. A key pressed in it (Enter, Space) opens it as a touch does:
// from then on it is the person's own pick. Any other key only moves the focus.
// drawn: a key pressed inside the email shown beside the list has to reach the pane around it, which only the page has
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, renderPage, waitFor } from '@app/testing';
import { WAIT, noPane, readingPane, search } from './list.testkit';
import page from './page';

afterEach(() => { cleanup(); noPane(); });

describe('the email shown beside the list, by keyboard', () => {
  it.each(['Enter', ' '])('%j in it opens it', async (key) => {
    const r = await renderPage(page, { path: '/mail' });
    await readingPane();
    const button = await waitFor(() => {
      const at = document.querySelector<HTMLElement>('[data-read] button');
      expect(at).not.toBeNull();
      return at!;
    }, WAIT);
    expect(search(r).sel).toBeUndefined();
    fireEvent.keyDown(button, { key: 'Tab' });
    expect(search(r).sel).toBeUndefined();
    fireEvent.keyDown(button, { key });
    await waitFor(() => expect(search(r).sel).toBeDefined(), WAIT);
  });
});
