// Received mail whose Reply-To is the person's own address still offers Reply all when other people are in To or Cc
// (the reply reaches them). In All realms, Block waits for the whole read of the person's own addresses: when that read
// fails, Block shows off with the reason instead of going without a word.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { MB_MAIN, PD_MAIN, world } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const OWN = `${fixtureWorld.account.username}@${PD_MAIN.name}`;
const pause = (ms: number) => new Promise((res) => setTimeout(res, ms));
afterEach(() => cleanup());

describe('Reply all on received mail with an own Reply-To', () => {
  it('stays when Cc holds another person', async () => {
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001`, rules: world({ firstDetail: { reply_to: OWN, cc: ['lee@lab.example.test'] } }) });
    await screen.findAllByRole('button', { name: strings['reader.forward'] }, WAIT);
    await pause(300);
    expect(screen.getAllByRole('button', { name: strings['reader.replyAll'] }).length).toBeGreaterThan(0);
  });
});

describe('Block when the read of the own addresses failed', () => {
  it('shows off, with the reason', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0001`, realm: 'all', shell: { realms: [], realmId: 'all', computers: [] }, rules: [reply(routes.addresses, () => answers.refused(500, 'SERVER_ERROR'))] });
    await screen.findAllByRole('button', { name: strings['reader.forward'] }, WAIT);
    await pause(400);
    const heads = [...document.querySelectorAll('header')].filter((h) => within(h as HTMLElement).queryAllByRole('button', { name: /more|actions|⋯/i }).length > 0);
    await user.click(within(heads.at(-1) as HTMLElement).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
    const item = await screen.findByRole('menuitem', { name: new RegExp(strings['reader.blockSender']) }, WAIT);
    expect(item).toHaveAttribute('aria-disabled', 'true');
    await waitFor(() => expect(item).toHaveAccessibleDescription(strings['reader.blockReadFailed']), WAIT);
  });
});
