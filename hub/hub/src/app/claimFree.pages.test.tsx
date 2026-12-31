// A person whose free server can be claimed at once: every page says so with the same button, to the claim on Plans, and offers nothing
// that needs a server. In both answers of the API: today's says the claim itself (held, to claim), the older one names no state for it.
// drawn: which button stands on a page is decided in the page's own view, after the account's answer.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { setupFixtures } from '@core';
import type { PageManifest } from '@kit';
import words from '@kit/states/strings.en.json';
import ai from '../pages/ai/page';
import apps from '../pages/apps/page';
import board from '../pages/board/page';
import bots from '../pages/bots/page';
import browsers from '../pages/browsers/page';
import computers from '../pages/computers/page';
import domains from '../pages/domains/page';
import files from '../pages/files/page';
import guide from '../pages/guide/page';
import mail from '../pages/mail/page';
import notes from '../pages/notes/page';
import schedules from '../pages/schedules/page';

const ANSWERS = [['today', { full: true }], ['the older API', {}]] as const;
const CLAIM = words['availability.claim'];
const LINKS: readonly (readonly [string, PageManifest])[] = [
  ['/computers', computers], ['/browsers', browsers], ['/notes', notes], ['/board', board], ['/files', files], ['/mail', mail], ['/domains', domains],
  ['/apps', apps], ['/schedules', schedules], ['/ai/new', ai], ['/ai/auto/todos', ai], ['/ai/agents', ai], ['/guide', guide],
];
const open = (path: string, page: PageManifest, how: (typeof ANSWERS)[number][1]) => renderPage(page, {
  path, state: 'eligible', rules: setupFixtures('empty', how), realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] },
});

describe.each(ANSWERS)('a free server to claim, as %s says it', (_name, how) => {
  it.each(LINKS)('%s: the claim, on Plans', async (path, page) => {
    await open(path, page, how);
    const claim = await screen.findAllByRole('link', { name: CLAIM });
    expect(claim[0]!.getAttribute('href')).toMatch(/\/plans\?setup=1$/);
  });

  it.each(['/bots/ready', '/bots/ready/hoody/website-builder'])('%s: the claim in the place of Add', async (path) => {
    const { router } = await open(path, bots, how);
    const claim = await screen.findByRole('button', { name: CLAIM });
    expect(screen.queryByText(/answer its questions/)).toBeNull();
    await userEvent.click(claim);
    await waitFor(() => expect(router.state.location.pathname).toBe('/plans'));
  });

  it('New computer: the claim in the place of a form that has no server', async () => {
    await open('/computers?new=1', computers, how);
    const drawer = await screen.findByRole('dialog');
    await waitFor(() => expect(within(drawer).getByRole('link', { name: CLAIM })).toBeInTheDocument());
  });
});
