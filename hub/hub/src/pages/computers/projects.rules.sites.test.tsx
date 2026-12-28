// A project's access rules with a website open to everyone beside the choice, and rules in another form replaced after a
// before and after, then put back (without hooks: a project's never run and the API takes none).
// drawn: the way from the project's rules through before and after and back again is several drawn steps, one after the other
import { fixtureWorld } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { findDialog } from '@app/testing.either';
import { projectRulesSends, resetAccess } from './fixtures';
import page from './page';
import { resetKeptRules } from './parts/access.kept';
import accStrings from './parts/AccessDrawer.strings.en.json';
import strings from './strings.en.json';

const first = fixtureWorld.projects[0]!;
const SLOW = { timeout: 8000 };
const COLD = { timeout: 30000 };
const LONG = 120000;
const fill = (s: string, v: Record<string, string>) => Object.entries(v).reduce((x, [n, y]) => x.split(`{{${n}}}`).join(y), s);
const named = (s: string) => fill(s, { name: first.name });

async function openRules(state: string) {
  await renderPage(page, { path: '/computers/projects', state });
  const row = (await screen.findByText(first.name, { selector: 'strong' }, COLD)).closest('[data-row-id]') as HTMLElement;
  await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
  await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: new RegExp(strings['pp.open']) }));
  const d = await screen.findByRole('dialog', { name: named(strings['pp.title']) }, SLOW);
  await userEvent.click(within(d).getByRole('tab', { name: strings['pp.tab.rules'] }));
  return d;
}

beforeEach(() => {
  resetAccess();
  resetKeptRules();
});

describe('Projects: websites open beside the rules, and rules in another form', () => {
  it('a port is opened to everyone beside Only my IP, asked about and sent once', async () => {
    const d = await openRules('rulesChange');
    await within(d).findByRole('radiogroup', { name: strings['pp.rules.choice'] }, SLOW);
    await userEvent.click(within(d).getByRole('button', { name: accStrings['acc.sites.add'] }));
    const add = await screen.findByRole('dialog', { name: accStrings['acc.sites.add'] }, SLOW);
    await userEvent.type(within(add).getByLabelText(accStrings['acc.sites.field']), '8080');
    await userEvent.click(within(add).getByRole('button', { name: accStrings['acc.p.confirmGo'] }));
    await userEvent.click(await within(d).findByRole('button', { name: strings['pp.rules.save'] }, SLOW));
    const c = await findDialog({ name: named(strings['pp.rules.confirm.title']) }, SLOW);
    expect(c).toHaveTextContent(/Everyone will be able to open, without signing in: port 8080/);
    await userEvent.click(within(c).getByRole('button', { name: strings['pp.rules.go'] }));
    await waitFor(() => expect(projectRulesSends).toHaveLength(1), SLOW);
    const sent = projectRulesSends[0]!;
    expect(sent.ifMatch).toBe('file:v3');
    expect(JSON.stringify(sent.body)).toContain('0.0.0.0/0');
    expect(sent.body).toMatchObject({ groups: { 'hub-my-ip': { range: '203.0.113.7/32' } }, permissions: { 'hub-my-ip': { '*': true, logs: true } }, default: 'deny' });
    await waitFor(() => expect(within(d).getByRole('list', { name: accStrings['acc.sites.title'] })).toHaveTextContent('8080'), SLOW);
  }, LONG);

  it('another form is replaced after before and after, and put back with its password but without its hook', async () => {
    const d = await openRules('rulesChangeSecret');
    await userEvent.click(await within(d).findByRole('button', { name: accStrings['acc.rep.go'] }, SLOW));
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['pp.rules.c.private']) }));
    await userEvent.click(within(d).getByRole('button', { name: strings['pp.rules.save'] }));
    const c = await findDialog({ name: named(accStrings['acc.rep.confirm']) }, SLOW);
    expect(within(c).getByRole('list', { name: accStrings['acc.rep.before'] })).toHaveTextContent('port 8080');
    expect(c).toHaveTextContent(fill(accStrings['acc.rep.lost'], { names: 'team, bots' }));
    // A project's hook is not put back, so nothing in these rules is one the API may refuse.
    expect(c).not.toHaveTextContent(accStrings['acc.rep.mayRefuse']);
    await userEvent.click(within(c).getByRole('button', { name: accStrings['acc.rep.yes'] }));
    await waitFor(() => expect(projectRulesSends).toHaveLength(1), SLOW);
    expect(projectRulesSends[0]).toMatchObject({ method: 'PUT', ifMatch: 'file:v7', body: { groups: {}, permissions: {}, default: 'deny' } });
    await userEvent.click(await within(d).findByRole('button', { name: accStrings['acc.rep.back'] }, SLOW));
    const back = await findDialog({ name: named(accStrings['acc.rep.backTitle']) }, SLOW);
    await userEvent.click(within(back).getByRole('button', { name: accStrings['acc.rep.back'] }));
    await waitFor(() => expect(projectRulesSends).toHaveLength(2), SLOW);
    expect(projectRulesSends[1]).toMatchObject({ method: 'PUT', ifMatch: 'file:v8', body: { groups: { team: { username: 'ops', password: 'fixture-project-password-not-shown' } }, permissions: { bots: { http: 8080 } } } });
    expect(projectRulesSends[1]!.body).not.toHaveProperty('hooks');
    await waitFor(() => expect(within(d).queryByText(accStrings['acc.rep.kept'])).toBeNull(), SLOW);
    expect(document.body.textContent).not.toContain('fixture-project-password-not-shown');
  }, LONG);
});
