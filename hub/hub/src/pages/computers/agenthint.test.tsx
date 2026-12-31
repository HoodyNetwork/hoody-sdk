// "Use with your agent": in the page head's menu for the list in each of its orders; with a computer open it is a button of
// the head, before the button that gets a computer.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const HINT = strings['head.agent'];
const T = { timeout: 15_000 };

describe('computers: agent hint', () => {
  it.each(['/computers', '/computers/servers', '/computers/projects'])('%s: the head\'s menu offers it, and it opens', async (path) => {
    await renderPage(page, { path });
    await userEvent.click(await screen.findByRole('button', { name: strings['head.more'] }, T));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${HINT}`) }, T));
    expect(await screen.findByRole('dialog', undefined, T)).toBeInTheDocument();
  }, 60_000);

  it('with a detail open it comes before the Get button', async () => {
    await renderPage(page, { path: '/computers?sel=borealis.00b2' });
    const get = await screen.findByRole('button', { name: strings['action.get'] }, T);
    const hint = screen.getByRole('button', { name: HINT });
    expect(hint.compareDocumentPosition(get) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }, 60_000);
});
