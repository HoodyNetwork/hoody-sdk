// Vitest: the one-tap Telegram pairing link on the page, in the two places a code shows: Setup's owner step and People's
// invite row. The link comes with a Telegram code and goes with it; the typed code and the plain open-chat link stay.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { resetCodesForTests } from './codes';
import page from './page';
import strings from './strings.en.json';

const LABEL = strings['flow.pair.label'];

// The two places a code shows, on the real page: Setup's owner step and People's invite row.
beforeAll(async () => {
  await import('./view');
}, 30000);

const KEY = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = (state: string | undefined, app: string) => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(KEY)}&tab=apps&app=${app}` });
const FIXTURE_LINK = 'https://t.me/atlas_support_bot?start=4F7K-92QX';

describe('the pairing link on the page', () => {
  afterEach(() => resetCodesForTests());

  it('Setup: the owner code of a Telegram app comes with its link; the plain Open the chat stays', async () => {
    await open('channelOwnerless', 'ch-tg');
    expect((await screen.findAllByRole('link', { name: new RegExp(strings['flow.owner.openChat']) })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('group', { name: LABEL })).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: strings['chan.ownerCode'] }));
    const link = await screen.findByRole('group', { name: LABEL });
    expect(document.body.innerHTML).not.toContain(FIXTURE_LINK);
    await userEvent.click(within(link).getByRole('button', { name: 'Show' }));
    expect(link.textContent).toContain(FIXTURE_LINK);
    // The typed code stays as the fallback, and the open-chat link stays as it was, with no code in it.
    expect(screen.getByRole('group', { name: strings['chan.codeTitle'] })).toBeInTheDocument();
    for (const a of screen.getAllByRole('link', { name: new RegExp(strings['flow.owner.openChat']) })) expect(a.getAttribute('href')).toBe('https://t.me/atlas_support_bot');
  }, 60_000);

  it('Setup: a cancel takes the link away with the code', async () => {
    await open('channelOwnerless', 'ch-tg');
    await userEvent.click(await screen.findByRole('button', { name: strings['chan.ownerCode'] }));
    await screen.findByRole('group', { name: LABEL });
    await userEvent.click(screen.getByRole('button', { name: strings['chan.cancelCode'] }));
    await waitFor(() => expect(screen.queryByRole('group', { name: LABEL })).toBeNull());
  }, 60_000);

  it('Setup: a Slack owner code has no link', async () => {
    await open(undefined, 'ch-sl');
    await userEvent.click(await screen.findByRole('button', { name: strings['chan.ownerCode'] }));
    expect(await screen.findByText(strings['chan.codeNote'])).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: LABEL })).toBeNull();
    expect(document.body.innerHTML).not.toContain('?start=');
  }, 60_000);

  it('People: the invite code comes with its link, and Done takes both away', async () => {
    await open('channelPairing', 'ch-tg');
    await userEvent.click(await screen.findByRole('button', { name: 'People' }));
    await userEvent.click(await screen.findByRole('button', { name: strings['chan.invite.go'] }));
    const link = await screen.findByRole('group', { name: LABEL });
    expect(document.body.innerHTML).not.toContain(FIXTURE_LINK);
    await userEvent.click(within(link).getByRole('button', { name: 'Show' }));
    expect(link.textContent).toContain(FIXTURE_LINK);
    expect(screen.getByRole('group', { name: strings['chan.invite.codeTitle'] })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['chan.invite.done'] }));
    await waitFor(() => expect(screen.queryByRole('group', { name: LABEL })).toBeNull());
    expect(document.body.innerHTML).not.toContain(FIXTURE_LINK);
  }, 60_000);
});
