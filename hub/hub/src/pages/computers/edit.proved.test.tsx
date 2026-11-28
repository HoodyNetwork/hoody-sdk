// A rename or a project edit whose answer was lost, reopened while held: once a fresh read proves it went through,
// the form closes. Left open, its field (set from the row before the change) would become a live edit back to the
// old values once the proved row arrives.
import { answers, containersRoute, fixtureWorld, reply, type FixtureRule } from '@core';
import { interpolate } from '@kit';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const api = { landed: false, name: '', project: '' };
beforeEach(() => { api.landed = false; api.name = ''; api.project = ''; });

const renameRules: FixtureRule[] = [
  reply(routes.rename, (r) => { api.name = String((r.body as { name?: string } | undefined)?.name ?? ''); return answers.pending5xx(502); }),
  reply(containersRoute, () => answers.ok({ data: { computers: computers.map((c) => (api.landed && c.name === 'atlas' ? { ...c, name: api.name } : c)) } }), { when: (r) => r.query.include_expired !== 'true' }),
];
const ACME = fixtureWorld.projects[1]!;
const projectRules: FixtureRule[] = [
  reply(routes.projectUpdate, (r) => { api.project = String((r.body as { alias?: string } | undefined)?.alias ?? ''); return answers.pending5xx(502); }),
  reply(routes.projects, () => {
    return answers.ok({ data: { projects: fixtureWorld.projects.map((p) => ({ id: p.id, alias: api.landed && p.id === ACME.id ? api.project : p.name, color: '#3B82F6', realm_ids: [p.realm], is_default: p.is_default === true, user_id: fixtureWorld.account.id })) } });
  }),
];

describe('computers: a held edit proved while its form is open closes the form', () => {
  it('rename', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=ports', rules: renameRules });
    await userEvent.click(await screen.findByRole('button', { name: interpolate(strings['menu.actions'], { name: 'atlas' }) }, { timeout: 8000 }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.rename'] }));
    const d = await screen.findByRole('alertdialog');
    const field = within(d).getByRole('textbox', { name: strings['rename.label'] });
    await userEvent.clear(field);
    await userEvent.type(field, 'atlas-two');
    await userEvent.click(within(d).getByRole('button', { name: strings['rename.go'] }));
    const held = interpolate(strings['held.rename'], { name: 'atlas-two' });
    await waitFor(() => expect(d).toHaveTextContent(held), { timeout: 8000 });
    api.landed = true;
    const check = within(d).getAllByRole('button', { name: strings['held.check'] })[0]!;
    await userEvent.click(check);
    await waitFor(() => expect(d.isConnected).toBe(false), { timeout: 8000 });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  }, 40000);

  it('project edit', async () => {
    await renderPage(page, { path: '/computers/projects', rules: projectRules });
    const row = (await screen.findByText(ACME.name, { selector: 'strong' }, { timeout: 8000 })).closest('[data-row-id]') as HTMLElement;
    await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
    await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: new RegExp(strings['proj.rename']) }));
    const d = await screen.findByRole('dialog', { name: interpolate(strings['projd.editTitle'], { name: ACME.name }) });
    const field = within(d).getByLabelText(strings['projd.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'Acme shop');
    await userEvent.click(within(d).getByRole('button', { name: strings['projd.save'] }));
    await waitFor(() => expect(d).toHaveTextContent(interpolate(strings['held.projectUpdate'], { name: 'Acme shop' })), { timeout: 8000 });
    api.landed = true;
    await waitFor(async () => {
      const b = within(d).queryAllByRole('button', { name: strings['held.check'] })[0];
      if (b && d.isConnected) await userEvent.click(b);
      expect(d.isConnected).toBe(false);
    }, { timeout: 10000, interval: 500 });
    expect(screen.queryByLabelText(strings['projd.name'])).toBeNull();
  }, 40000);
});
