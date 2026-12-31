// Vitest: where the computers questions show up. Every table view of the page (computers, projects, servers) has all
// nine behind the "?" of its head, under three headings; beside a selected computer the rail leaves them out.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { openAnswer, openQuestions } from '@kit/layouts/faq.testkit';
import page from './page';
import strings from './strings.en.json';

const IDS = ['whatYouGet', 'sshAndTerminal', 'realmsAndProjects', 'whoCanOpen', 'projectAccess', 'ownDomain', 'proxyAndExit', 'firewall', 'snapshotsAndBackups'] as const;
const q = (id: (typeof IDS)[number]) => strings[`faq.${id}.q` as const];

describe('computers questions', () => {
  it('a computer opened beside the list leaves the rail to the list: no Questions section until a link targets one', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    await screen.findByRole('tab', { name: strings['tab.overview'] }, { timeout: 20_000 });
    expect(screen.queryByRole('heading', { name: kitStrings['faq.title'] })).toBeNull();
  }, 60_000);

  it.each([
    ['the computers list', '/computers'],
    ['the projects view', '/computers/projects'],
    ['the servers view', '/computers/servers'],
  ])('%s has the nine questions behind the "?" of its head, under their headings, the first one open', async (_name, path) => {
    await renderPage(page, { path });
    await screen.findByRole('button', { name: kitStrings['faq.title'] }, { timeout: 20_000 });
    const panel = openQuestions();
    for (const g of ['faq.group.start', 'faq.group.access', 'faq.group.safety'] as const) expect(await within(panel).findByRole('heading', { name: strings[g] })).toBeInTheDocument();
    for (const id of IDS) expect(await within(panel).findByRole('button', { name: q(id) })).toBeInTheDocument();
    expect(openAnswer()).toBe(q(IDS[0]));
  }, 60_000);
});
