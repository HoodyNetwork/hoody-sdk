// The facts of an opened computer (its place Settings): the project shows its name with a copy-only id; the server its name, and its
// id on a line of its own beside the computer's; every realm shows its masked id with a copy button (the same chip as the computer's own id).
import { describe, expect, it } from 'vitest';
import { fixtureWorld } from '@core';
import { maskId } from '@kit';
import { renderPage, screen, within } from '@app/testing';
import { findOpenedPlace } from './opened.testing';
import page from './page';
import strings from './strings.en.json';

const COPY = 'Copy full reference';
const copyOf = (what: string) => strings['copy.what'].replace('{{what}}', what);

describe('computers: the facts carry ids', () => {
  it('project: the name and a copy of the id; server: its name, its id on a line of its own; realms: each id with a copy button', async () => {
    const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas');
    expect(atlas).toBeDefined();
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=settings' });
    const place = await findOpenedPlace({ timeout: 30000 });

    const project = (await within(place).findByRole('button', { name: copyOf(strings['fact.projectId']) }, { timeout: 30000 })).parentElement!;
    const name = fixtureWorld.projects.find((x) => x.id === atlas!.project_id)?.name;
    expect(name).toBeTruthy();
    expect(project).toHaveTextContent(name!);
    expect(project).not.toHaveTextContent(maskId(atlas!.project_id));
    const projectId = within(place).getByText(strings['fact.projectIdLine'], { selector: 'li span' }).nextElementSibling as HTMLElement;
    expect(projectId).toHaveTextContent(maskId(atlas!.project_id));
    expect(within(projectId).getByRole('button', { name: COPY })).toBeInTheDocument();

    const server = (await within(place).findByText(strings['fact.server'], { selector: 'li span' })).nextElementSibling as HTMLElement;
    expect(server).toHaveTextContent(atlas!.server_display_name);
    expect(server).not.toHaveTextContent(atlas!.server_name);
    expect(server).not.toHaveTextContent(maskId(atlas!.server_id));
    expect(within(server).queryByRole('button', { name: COPY })).toBeNull();
    const serverId = within(place).getByText(strings['fact.serverIdLine'], { selector: 'li span' }).nextElementSibling as HTMLElement;
    expect(serverId).toHaveTextContent(maskId(atlas!.server_id));
    expect(within(serverId).getByRole('button', { name: COPY })).toBeInTheDocument();

    const realms = screen.getByText(strings['fact.realms']).parentElement!;
    expect(within(realms).getAllByRole('button', { name: COPY })).toHaveLength(atlas!.realm_ids.length);
    for (const id of atlas!.realm_ids) expect(realms).toHaveTextContent(maskId(id));
  }, 60000);
});
