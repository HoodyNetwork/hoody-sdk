// Vitest: how many sessions are connected and since when the tunnel program runs is said on the number of ports in the first
// block, to who points at it (the computer's name beside it is the link to the computer); the page's head says only what the page is for.
import { describe, expect, it } from 'vitest';
import { interpolate } from '@kit';
import { renderPage, screen, userEvent, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const why = strings['lead.why'].replaceAll('{{name}}', 'atlas');

describe('tunnels: the header line', () => {
  it('the sessions summary waits on the number of ports, and the name leads to the computer', async () => {
    await renderPage(page);
    const list = await screen.findByRole('group', { name: strings.title });
    await within(list).findByText('127.0.0.1:5432');
    expect(screen.queryByText(/sessions? connected to atlas/)).toBeNull();
    expect(within(list).getAllByRole('link', { name: 'atlas' })[0]).toHaveAttribute('href', expect.stringContaining('/computers?sel=atlas.'));
    await userEvent.hover(within(list).getAllByText(/^\d+ ports?$/)[0] as HTMLElement);
    expect((await screen.findAllByText(/2 sessions connected to atlas · /)).length).toBeGreaterThan(0);
  });

  it('with no tunnel program the head says what the page is for', async () => {
    await renderPage(page, { state: 'not-installed' });
    await screen.findByText(interpolate(strings['st.none'], { name: 'atlas' }), { exact: false });
    // The computer's name in it is a link, so the sentence is read whole, not as one piece of text.
    expect(screen.getAllByText((_, el) => el?.textContent === why).length).toBeGreaterThan(0);
  });
});
