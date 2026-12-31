// Vitest: the Guide's first screen and its reference, one part at a time: aims and their ticks, answers while typing, no
// link into a page this load does not serve, and what stands beside while the computer loads or cannot be read.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { setupFixtures } from '@core';
import page from './page';
import { interpolate } from '@kit';
import strings from './strings.en.json';

const hidden = vi.hoisted(() => new Set<string>());
const classic = vi.hoisted(() => new Set<string>());
// Where it is defined and where the pages import it: the kit's PageLinkTo takes it from the first.
const link = vi.hoisted(() => (id: string) => (hidden.has(id) ? null : classic.has(id) ? { kind: 'classic', href: `/auth/${id}` } : { kind: 'hub', href: `/${id}` }));
vi.mock('@shell/pageLinks', async (orig) => ({ ...(await orig<Record<string, unknown>>()), usePageLink: link }));
vi.mock('@kit', async (orig) => ({ ...(await orig<Record<string, unknown>>()), usePageLink: link, usePageVisible: (id: string) => !hidden.has(id) && !classic.has(id) }));
afterEach(() => {
  hidden.clear();
  classic.clear();
});

const SLOW = { timeout: 30_000 };
const area = (name: string) => screen.findByRole('region', { name }, SLOW);
const links = (...paths: string[]) =>
  [...document.querySelectorAll('a')].map((a) => (a.getAttribute('href') ?? '').replace(/^#/, '')).filter((h) => paths.some((p) => h.startsWith(p)));

describe('guide first screen', () => {
  it('shows all ten aims, each with its address', async () => {
    await renderPage(page);
    const aims = await area(strings['aims.title']);
    expect(within(aims).getAllByRole('link')).toHaveLength(10);
    expect(within(aims).getByRole('link', { name: strings['aim.around'] })).toHaveAttribute('href', expect.stringContaining('/guide?do=around'));
  }, 45_000);

  it('?do= opens its aim alone, with the way back to all', async () => {
    await renderPage(page, { path: '/guide?do=team' });
    const aim = await area(strings['aim.team']);
    expect(within(aim).getByRole('link', { name: strings['aims.back'] })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: strings['aims.title'] })).toBeNull();
  });

  it('ticks the computer only when it runs', async () => {
    await renderPage(page, { state: 'stopped', computer: false, path: '/guide?do=site' });
    const aims = await area(strings['aim.site']);
    expect(await within(aims).findByRole('link', { name: strings['aim.computer.open'] })).toBeInTheDocument();
    expect(within(aims).queryByText(`(${strings['aim.done']})`)).toBeNull();
  });

  it('draws no link into a page that is not served', async () => {
    for (const id of ['keys', 'computers', 'bots', 'programs', 'domains', 'schedules', 'home', 'ai', 'realms', 'board', 'files', 'support']) hidden.add(id);
    for (const aim of ['site', 'telegram', 'claude', 'coding', 'schedule', 'browser', 'team', 'openai', 'around'] as const) {
      document.body.innerHTML = '';
      await renderPage(page, { path: `/guide?do=${aim}` });
      await area(strings[`aim.${aim}`]);
      expect(links('/').filter((h) => !h.startsWith('/guide')), aim).toEqual([]);
    }
  }, 60_000);

  it('offers "What is Hoody?" only where this Hub has the Welcome', async () => {
    await renderPage(page);
    await area(strings['aims.title']);
    expect(links('/overview?intro=1')).toHaveLength(1);
    classic.add('home');
    document.body.innerHTML = '';
    await renderPage(page, { path: '/guide?do=around' });
    await area(strings['aim.around']);
    expect(links('/overview?intro=1')).toHaveLength(0);
  });
});

describe('guide without a server', () => {
  it.each([['a paid server or a code', []], ['a free one to claim at once', setupFixtures('empty', { full: true })]] as const)('%s: offers no agent to ask, since none can answer; what is written here stays', async (_name, rules) => {
    await renderPage(page, { state: 'eligible', rules: [...rules], realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
    await area(strings['aims.title']);
    await waitFor(() => expect(screen.queryByText(strings['ask.title'])).toBeNull(), SLOW);
    expect(screen.queryByText(strings['start.why'])).toBeNull();
    expect(links('/guide#lookup')).toHaveLength(1);
  });

  it('with a computer the agent can be asked (control)', async () => {
    await renderPage(page);
    await area(strings['aims.title']);
    expect(await screen.findByText(strings['ask.title'], undefined, SLOW)).toBeInTheDocument();
  });
});

describe('guide: the computer the commands are for', () => {
  it('is a placeholder while it loads', async () => {
    await renderPage(page, { state: 'loading', path: '/guide#lookup' });
    const here = await area(interpolate(strings['rail.title'], { name: strings['computer.this'] }));
    expect(here.querySelector('[class*="skeleton" i], [aria-busy="true"], [role="status"]')).not.toBeNull();
  });

  it('says a failed read on the first screen, with its details and Try again, never "no computer"', async () => {
    await renderPage(page, { state: 'badBody', computer: false });
    const here = await area(interpolate(strings['rail.title'], { name: strings['computer.this'] }));
    expect(await within(here).findByText(strings['rail.listUnread'], undefined, SLOW)).toBeInTheDocument();
    expect(within(here).getByRole('button', { name: 'Details' })).toBeInTheDocument();
    expect(within(here).queryByText(strings['state.noComputer'])).toBeNull();
  }, 45_000);

  it('names its server as the way to Servers', async () => {
    await renderPage(page, { path: '/guide#lookup' });
    const here = await area(interpolate(strings['rail.title'], { name: 'atlas' }));
    await within(here).findByRole('link', { name: 'atlas' }, SLOW);
    expect(within(here).getAllByRole('link').map((a) => (a.getAttribute('href') ?? '').replace(/^#/, ''))).toContain('/computers/servers');
  }, 45_000);

  it('keeps the computer it has read when a later read fails', async () => {
    const r = await renderPage(page, { state: 'oneThenFail', computer: false, path: '/guide#lookup' });
    const here = await area(interpolate(strings['rail.title'], { name: 'atlas' }));
    expect(await within(here).findByText('atlas')).toBeInTheDocument();
    await act(async () => {
      await r.queryClient.refetchQueries();
    });
    expect(within(here).getByText('atlas')).toBeInTheDocument();
    expect(within(here).queryByText(strings['rail.listUnread'])).toBeNull();
  });
});

describe('guide reference', () => {
  it('"Look it up" lists every part, and its search finds one', async () => {
    await renderPage(page, { path: '/guide#lookup' });
    const all = await area(strings['sections.label']);
    expect(within(all).getByRole('link', { name: strings['ix.keys'] })).toHaveAttribute('href', expect.stringContaining('/guide#keys'));
    await userEvent.type(screen.getByRole('searchbox', { name: strings['parts.search'] }), 'connect claude');
    const answers = await area(strings['answers.title']);
    expect(within(answers).getByText(strings['ix.connect'])).toBeInTheDocument();
    expect(within(answers).getByText(strings['aim.claude'])).toBeInTheDocument();
    await userEvent.click(within(answers).getByRole('button', { name: strings['parts.all'] }));
    expect(await area(strings['sections.label'])).toBeInTheDocument();
  });

  it('an old address opens its part, and J goes to the next', async () => {
    await renderPage(page, { path: '/guide#connect' });
    expect(await area(strings['connect.title'])).toBeInTheDocument();
    await userEvent.keyboard('j');
    expect(await area(strings['skills.title'])).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: strings['connect.title'] })).toBeNull();
  });
});
