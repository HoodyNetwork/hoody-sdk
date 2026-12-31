// Vitest: the other pages in "On <name>" show a row only for a page this load serves; the tabs of this page (programs,
// addresses) are always there, so the section never stands empty.
import type { ReactElement } from 'react';
import type * as Core from '@core';
import { definePage, interpolate } from '@kit';
import { renderPage } from '@app/testing';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { computers } from './fixtures';
import { OnThis } from './parts/Elsewhere';
import strings from './strings.en.json';

const served = vi.hoisted(() => ({ pages: new Set<string>() }));
vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, useGo: () => () => undefined, usePageLink: (id: string) => (served.pages.has(id) ? { kind: 'hub', href: `/${id}` } : null) };
});
// These links are the terminal's: in the browser the left menu lists the pages.
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, hostEnv: () => ({ ...core.hostEnv(), browserPage: false }) };
});

// OnThis reads the Programs tab's query (only while running), so it renders inside the page harness (query client,
// router), as a one-part page.
async function render(ui: ReactElement, realmId?: string) {
  const Harness = () => ui;
  const p = definePage({ id: 'computers', path: '/computers', title: 'title', description: 'harness', nav: { group: 'main', order: 20, icon: 'computer', label: 'nav' }, layout: 'list-detail', load: async () => ({ default: Harness }), status: 'preview', sensitive: false, strings });
  await renderPage(p, { path: '/computers', ...(realmId ? { shell: { realms: [], realmId, computers: [] } } : {}) });
}
const c = computers[0]!;
const title = strings['goto.title'].replace('{{name}}', c.name);

describe('computers: the other pages in On <name> follow the served pages', () => {
  it('three rows: programs, addresses, and one line with a link for each served page and none for the others', async () => {
    served.pages = new Set(['schedules', 'logs']);
    await render(<OnThis c={c} current />);
    const nav = screen.getByRole('navigation', { name: title });
    expect(nav.querySelectorAll('dt')).toHaveLength(3);
    const links = nav.querySelector('dl > div:last-child') as HTMLElement;
    expect(within(links).getByText(title, { selector: 'dt' })).toBeInTheDocument();
    expect(within(links).getAllByRole('link').map((l) => l.textContent)).toEqual([strings['goto.schedules'], strings['goto.logs']]);
    expect(within(nav).queryByText(strings['goto.bots'])).toBeNull();
  });

  it('outside the chosen realm: a page of the current computer is off and says why, Logs stays a link, and no change is announced', async () => {
    served.pages = new Set(['schedules', 'logs']);
    await render(<OnThis c={c} current={false} />, 'another-realm');
    const nav = screen.getByRole('navigation', { name: title });
    const off = within(nav).getByRole('button', { name: strings['goto.schedules'] });
    expect(off).toHaveAttribute('aria-disabled', 'true');
    expect(off).toHaveAccessibleDescription(interpolate(strings['goto.elsewhere'], { name: c.name }));
    expect(within(nav).getByRole('link', { name: strings['goto.logs'] })).toBeInTheDocument();
    expect(screen.queryByText(/your current computer\.$/)).toBeNull();
  });

  it('with no page served, the rows of this page\'s own tabs stay', async () => {
    served.pages = new Set();
    await render(<OnThis c={c} current={false} />);
    const nav = screen.getByRole('navigation', { name: title });
    expect(within(nav).getByText(strings['tab.programs'], { selector: 'dt' })).toBeInTheDocument();
    expect(within(nav).getByText(strings['on.addresses'], { selector: 'dt' })).toBeInTheDocument();
    expect(nav.querySelectorAll('dt')).toHaveLength(2);
    expect(within(nav).queryByText(strings['goto.files'])).toBeNull();
    // Nothing that makes the computer current is served, so the section says nothing about it.
    expect(screen.queryByText(/your current computer\.$/)).toBeNull();
  });
});
