// Words that must stay true to what a computer can do, and the two ways on that go with them: an empty Ports & addresses
// says how to begin (with the agent only where the computer has one and the AI page is served), Permissions opens the
// computer's own project, no text offers to move a computer to another project (there is no such change: only a copy
// can go to another project), and a snapshot without an end is kept until somebody deletes it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as kitModule from '@kit';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as dataModule from './data';
import { computers, projects } from './fixtures';
import { handleOf } from './logic';
import page from './page';
import accessStrings from './parts/AccessDrawer.strings.en.json';
import { permissionsTesting, SLOW } from './permissions.testing';
import snapStrings from './snapshots/strings.en.json';
import strings from './strings.en.json';

const { openPermissions } = permissionsTesting({ renderPage, screen, userEvent, waitFor });

const hidden = new Set<string>();
vi.mock('@kit', async (importOriginal) => {
  const orig = await importOriginal<typeof kitModule>();
  return { ...orig, usePageLink: (id: string) => (hidden.has(id) ? null : orig.usePageLink(id)) };
});
// The Hoody Kit as this test sets it on every computer of the page's own read.
let kit = true;
vi.mock('./data', async (importOriginal) => {
  const orig = await importOriginal<typeof dataModule>();
  return {
    ...orig,
    useComputers: () => {
      const q = orig.useComputers();
      return q.data && !kit ? { ...q, data: q.data.map((c) => ({ ...c, hoody_kit: false })) } : q;
    },
  };
});
afterEach(() => { hidden.clear(); kit = true; });

const ATLAS = computers.find((c) => c.name === 'atlas')!;
const PORTS = '/computers?sel=atlas.00a1&tab=ports';

describe('computers: an empty Ports & addresses says how to begin', () => {
  it('with the Hoody Kit and the AI page: ask the agent, or start a web server', async () => {
    await renderPage(page, { path: PORTS, state: 'portsEmpty' });
    expect(await screen.findByText(strings['ports.emptyBodyAgent'], undefined, SLOW)).toBeInTheDocument();
    expect(strings['ports.emptyBodyAgent']).toMatch(/Ask the agent.*web server/);
  }, 40000);

  it('without the Hoody Kit there is no agent to ask', async () => {
    kit = false;
    await renderPage(page, { path: PORTS, state: 'portsEmpty' });
    expect(await screen.findByText(strings['ports.emptyBody'], undefined, SLOW)).toBeInTheDocument();
    expect(strings['ports.emptyBody']).not.toMatch(/agent/i);
  }, 40000);

  it('where the AI page is not served the agent is not named', async () => {
    hidden.add('ai');
    await renderPage(page, { path: PORTS, state: 'portsEmpty' });
    expect(await screen.findByText(strings['ports.emptyBody'], undefined, SLOW)).toBeInTheDocument();
  }, 40000);
});

describe('computers: the command line offers a shell only where one can open', () => {
  it.each([[true, 3], [false, 2]] as const)('Hoody Kit %s: %i steps, and no word of a shell without the kit', async (on, count) => {
    kit = on;
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=connect' });
    const cli = await screen.findByRole('group', { name: strings['ssh.cli.title'] }, SLOW);
    expect(within(cli).getAllByRole('listitem')).toHaveLength(count);
    expect(within(cli).queryAllByRole('button', { name: strings['ssh.cli.shellCopy'] })).toHaveLength(on ? 1 : 0);
    expect(screen.queryAllByText(strings['ssh.cli.body'].replace('{{name}}', ATLAS.name))).toHaveLength(on ? 1 : 0);
  }, 40000);
});

describe('computers: Permissions leads to the computer\'s own project', () => {
  it('Open project goes to the Projects view with this project named in the address', async () => {
    const project = projects.find((p) => p.id === ATLAS.project_id)!;
    const panel = await openPermissions(ATLAS);
    const sec = within(panel).getByRole('heading', { name: accessStrings['perm.project.title'] }).closest('section') as HTMLElement;
    const seen: string[] = [];
    const stop = panel.rendered.router.subscribe('onBeforeNavigate', (e) => { seen.push(e.toLocation.href); });
    await userEvent.click(await within(sec).findByRole('button', { name: accessStrings['perm.project.open'] }, SLOW));
    await waitFor(() => expect(seen).not.toHaveLength(0), SLOW);
    const to = new URL(seen[0]!, 'https://hub.test');
    expect(to.pathname).toBe('/computers/projects');
    expect(Object.fromEntries(to.searchParams)).toEqual({ psel: handleOf(project) });
    stop();
  }, 40000);
});

describe('computers: no text promises what cannot be done', () => {
  it('no text of the project delete offers to move a computer', () => {
    for (const k of ['proj.deleteHas_one', 'proj.deleteHas_other', 'projx.has_one', 'projx.has_other', 'projx.refused', 'projx.hidden', 'pp.del.memberHas', 'pp.levels.ownerOnly'] as const) {
      expect(strings[k]).not.toMatch(/\bmov(e|es|ed)\b/i);
      expect(strings[k]).toMatch(/delete/);
    }
  });

  it('a snapshot without an end says that it stays, and the section says what deleting the computer does', () => {
    expect(snapStrings['take.expiryHelp']).toMatch(/keep it until you delete it/);
    expect(snapStrings['take.expiryHelp']).not.toMatch(/default/);
    expect(snapStrings['snap.lede']).toMatch(/Deleting the computer deletes its snapshots too/);
  });
});
