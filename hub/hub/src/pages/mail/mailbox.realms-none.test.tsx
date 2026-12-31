// The realm boxes can go back to none: unticking the last one asks first, then saves an empty realm list (the mailbox
// then shows only to sessions of the whole account).
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import pick from '@kit/pick/strings.en.json';
import { MB_MAIN } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 10000 };
const T = { timeout: 40_000 };

describe('realms back to none', () => {
  it('the last ticked realm can be unticked; it asks, then saves realm_ids: []', T, async () => {
    const bodies: Record<string, unknown>[] = [];
    const user = userEvent.setup();
    await renderPage(page, {
      path: `/mail/addresses/${MB_MAIN}?section=sharing`,
      rules: [reply(routes.mailboxSet, (r) => { bodies.push(r.body as Record<string, unknown>); return answers.refused(500, 'SERVER_ERROR'); })],
    });
    const group = await screen.findByRole('group', { name: strings['box.realms'] }, WAIT);
    // What a realm is stands behind the "?" beside the heading.
    expect(screen.getByRole('button', { name: pick['realm.help'] })).toBeInTheDocument();
    const boxes = await within(group).findAllByRole('switch', undefined, WAIT);
    const ticked = boxes.filter((b) => (b as HTMLInputElement).checked);
    expect(ticked).toHaveLength(1);
    expect(ticked[0]).not.toBeDisabled();
    await user.click(ticked[0]!);
    const d = await screen.findByRole('alertdialog', undefined, WAIT).catch(() => screen.findByRole('dialog', undefined, WAIT));
    expect(within(d).getByText(strings['box.realmsNoneBody'])).toBeInTheDocument();
    expect(bodies).toHaveLength(0);
    await user.click(within(d).getByRole('button', { name: strings['box.realmsNoneGo'] }));
    await waitFor(() => expect(bodies.length).toBeGreaterThan(0), WAIT);
    expect(bodies[0]).toMatchObject({ realm_ids: [] });
    cleanup();
  });
});
