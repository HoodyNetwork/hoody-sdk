// Words that must stay true to what a computer can do, and the way on that goes with them: an empty Ports & addresses
// names the agent only for a computer that has one, one whose programs cannot be read is never called empty, Access opens the
// computer's own project, no text offers to move a computer to another project (there is no such change: only a copy
// can go to another project), and a snapshot without an end is kept until somebody deletes it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { interpolate } from '@kit';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as dataModule from './data';
import { computers, projects } from './fixtures';
import { handleOf } from './logic';
import page from './page';
import accessStrings from './parts/AccessDrawer.strings.en.json';
import accessPlace from './parts/inside/access/strings.en.json';
import { permissionsTesting, SLOW } from './permissions.testing';
import { PLACE, SLOW as COLD, words } from './place.testing';
import snapStrings from './snapshots/strings.en.json';
import { openSshSection, openSshWay } from './ssh.testing';
import strings from './strings.en.json';

const { openPermissions } = permissionsTesting({ renderPage, screen, userEvent, waitFor });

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
afterEach(() => { kit = true; });

const ATLAS = computers.find((c) => c.name === 'atlas')!;

describe('computers: an empty Ports & addresses says how to begin', () => {
  // The terminal's words (parts/Ports.tsx). The browser's empty place is in programs.actions.test.tsx.
  it('the agent is named only in the sentence for a computer that has one', () => {
    expect(strings['ports.emptyBodyAgent']).toMatch(/Ask the agent.*web server/);
    expect(strings['ports.emptyBody']).not.toMatch(/agent/i);
  });

  it('without the Hoody Kit the browser says that nothing can be read, never that nothing runs', async () => {
    kit = false;
    await renderPage(page, { path: PLACE, state: 'portsEmpty' });
    expect(await screen.findByText(interpolate(words.noKit, { name: ATLAS.name }), undefined, COLD)).toBeInTheDocument();
    expect(screen.queryByText(words.empty)).toBeNull();
  }, 40000);
});

describe('computers: the command line offers a shell only where one can open', () => {
  it.each([[true, 3], [false, 2]] as const)('Hoody Kit %s: %i steps, and no word of a shell without the kit', async (on, count) => {
    kit = on;
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=connect' });
    const cli = await openSshWay(await openSshSection(SLOW), 'cli');
    expect(within(cli).getAllByRole('listitem')).toHaveLength(count);
    expect(within(cli).queryAllByRole('button', { name: strings['ssh.cli.shellCopy'] })).toHaveLength(on ? 1 : 0);
    expect(screen.queryAllByText(strings['ssh.cli.body'].replace('{{name}}', ATLAS.name))).toHaveLength(on ? 1 : 0);
  }, 40000);
});

describe('computers: Permissions leads to the computer\'s own project', () => {
  it('Open project goes to the Projects view with this project named in the address', async () => {
    const project = projects.find((p) => p.id === ATLAS.project_id)!;
    const panel = await openPermissions(ATLAS);
    // Its row says which project it is; a press opens the part with the way there.
    const row = await within(panel).findByRole('button', { name: (n) => n.startsWith(accessPlace['row.project']) }, SLOW);
    await waitFor(() => expect(row).toHaveTextContent(project.name), SLOW);
    if (row.getAttribute('aria-expanded') !== 'true') await userEvent.click(row);
    const seen: string[] = [];
    const stop = panel.rendered.router.subscribe('onBeforeNavigate', (e) => { seen.push(e.toLocation.href); });
    await userEvent.click(await within(panel).findByRole('button', { name: accessStrings['perm.project.open'] }, SLOW));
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
