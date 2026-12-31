// "Replace these rules" on a computer's Permissions tab: rules the choices can't hold are listed in plain words with every
// port, replaced only after a before and after, and can be put back whole. A password or key is named as going, never shown.
// drawn: that no password is ever on the page, and what is sent after which press, only shows on the drawn page
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { refreshAccess } from './data';
import { accessAddElsewhere, accessPutRefused, accessReadFailLeft, accessSends, computers, resetAccess } from './fixtures';
import { nowSays, permissionsTesting, SLOW } from './permissions.testing';
import { resetKeptRules } from './parts/access.kept';
import strings from './parts/AccessDrawer.strings.en.json';
import page from './strings.en.json';

const { openPermissions, leaveAndReturn, tabPanel } = permissionsTesting({ renderPage, screen, userEvent, waitFor });
const COLD = { timeout: 30000 };
const LONG = 120000;
const ATLAS = computers[0]!;
const SECRET = 'fixture-partners-password-not-shown';
const fill = (k: keyof typeof strings, v: Record<string, string | number> = {}) => Object.entries(v).reduce<string>((s, [n, x]) => s.split(`{{${n}}}`).join(String(x)), strings[k]);

/** The tab over the foreign rules, "Replace these rules" pressed and Private picked, up to the question. */
async function askPrivate() {
  const d = await openPermissions(ATLAS, 'accessForeign');
  await userEvent.click(await within(d).findByRole('button', { name: strings['acc.rep.go'] }, COLD));
  await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['acc.private']) }));
  await userEvent.click(within(d).getByRole('button', { name: strings['acc.save'] }));
  return screen.findByRole('alertdialog', { name: fill('acc.rep.confirm', { name: ATLAS.name }) }, SLOW);
}
const replace = (c: HTMLElement) => userEvent.click(within(c).getByRole('button', { name: strings['acc.rep.yes'] }));
/** "Put the old rules back", up to its question; `sure` answers it. */
const askBack = async () => {
  await userEvent.click(within(tabPanel()).getByRole('button', { name: strings['acc.rep.back'] }));
  return screen.findByRole('alertdialog', { name: fill('acc.rep.backTitle', { name: ATLAS.name }) }, SLOW);
};
const sure = (back: HTMLElement) => userEvent.click(within(back).getByRole('button', { name: strings['acc.rep.back'] }));
/** The red lines that say that the old rules are not back. */
const notBack = () => within(tabPanel()).queryAllByRole('alert').filter((x) => x.textContent?.includes(strings['acc.rep.notBack']));

beforeEach(() => {
  resetAccess();
  resetKeptRules();
});

describe('computers: rules the page can\'t show as a choice', () => {
  it('are listed with who each group is and its ports, and nothing is changed until the person asks', async () => {
    const d = await openPermissions(ATLAS, 'accessForeign');
    const list = await within(d).findByRole('list', { name: strings['acc.adv.groups'] }, COLD);
    expect(list).toHaveTextContent(strings['acc.who.everyone']);
    expect(list).toHaveTextContent('port 8080');
    expect(list).toHaveTextContent(fill('acc.who.password', { name: 'partners' }));
    expect(list).toHaveTextContent('port 3000');
    expect(list).toHaveTextContent('port 9000');
    // Everybody has a row of their own, last: no second one says "nothing" of them.
    const rows = within(list).getAllByRole('listitem');
    expect(rows.at(-1)).toHaveTextContent(strings['acc.who.everyone']);
    expect(list).not.toHaveTextContent(strings['acc.who.else']);
    expect(d).not.toHaveTextContent('(some)');
    expect(within(d).queryAllByRole('radio')).toEqual([]);
    expect(document.body.textContent).not.toContain(SECRET);
    expect(accessSends).toEqual([]);
  }, LONG);

  it('the question shows before and after and what is lost; the old rules go back whole, hook and password included', async () => {
    const c = await askPrivate();
    expect(within(c).getByRole('list', { name: strings['acc.rep.before'] })).toHaveTextContent('port 3000');
    expect(within(c).getByRole('list', { name: strings['acc.rep.after'] })).toHaveTextContent(`${strings['acc.who.nobody']} ${strings['acc.who.can']} ${strings['acc.adv.nothing']}`);
    expect(c).toHaveTextContent(fill('acc.rep.lost', { names: 'partners' }));
    expect(c).toHaveTextContent(strings['acc.rep.hooks']);
    // A hook: the API may refuse it later, and that is said before the replacement.
    expect(c).toHaveTextContent(strings['acc.rep.mayRefuse']);
    expect(document.body.textContent).not.toContain(SECRET);
    await replace(c);
    await waitFor(() => expect(accessSends).toHaveLength(1), SLOW);
    expect(accessSends[0]).toMatchObject({ ifMatch: 'file:v3', body: { groups: {}, permissions: {}, default: 'deny' } });
    await waitFor(() => expect(tabPanel()).toHaveTextContent(strings['acc.rep.kept']), SLOW);
    expect(tabPanel()).toHaveTextContent(nowSays('private', ATLAS));

    const back = await askBack();
    expect(back).toHaveTextContent(strings['acc.rep.mayRefuse']);
    expect(back).not.toHaveTextContent(strings['acc.rep.backBody']);
    await sure(back);
    await waitFor(() => expect(accessSends).toHaveLength(2), SLOW);
    expect(accessSends[1]).toMatchObject({
      ifMatch: 'file:v4',
      body: { groups: { partners: { type: 'password', username: 'partners', password: SECRET, salt: 'fixture-salt-not-shown' } }, permissions: { partners: { files: true, http: [3000, 9000] } }, default: 'deny', hooks: { files: [{ id: 'hook-1' }] } },
    });
    await waitFor(() => expect(within(tabPanel()).getByRole('list', { name: strings['acc.adv.groups'] })).toHaveTextContent('port 3000'), SLOW);
    expect(tabPanel()).not.toHaveTextContent(strings['acc.rep.kept']);
    expect(document.body.textContent).not.toContain(SECRET);
  }, LONG);

  it('"Put the old rules back" refused is said loudly where it was pressed and stays, over the rules that really hold; the next press can still do it', async () => {
    await replace(await askPrivate());
    await waitFor(() => expect(tabPanel()).toHaveTextContent(strings['acc.rep.kept']), SLOW);
    accessPutRefused.n = 1;
    await sure(await askBack());
    await waitFor(() => expect(notBack()).toHaveLength(1), SLOW);
    expect(accessSends).toHaveLength(2);
    expect(within(notBack()[0]!).getByRole('button', { name: strings['acc.rep.back'] })).toBeEnabled();
    expect(tabPanel()).toHaveTextContent(nowSays('private', ATLAS));
    expect(tabPanel()).not.toHaveTextContent('port 3000');
    expect(tabPanel()).not.toHaveTextContent(strings['acc.rep.kept']);

    // Picking something else and letting it go again does not take the line away.
    await userEvent.click(within(tabPanel()).getByRole('radio', { name: new RegExp(strings['acc.anyone']) }));
    await userEvent.click(within(tabPanel()).getByRole('button', { name: /Discard/ }));
    expect(notBack()).toHaveLength(1);
    expect(document.body.textContent).not.toContain(SECRET);

    // Neither does leaving the tab: who comes back must not believe that the old lock is on.
    await leaveAndReturn(page);
    await waitFor(() => expect(notBack()).toHaveLength(1), SLOW);
    expect(tabPanel()).toHaveTextContent(nowSays('private', ATLAS));

    await sure(await askBack());
    await waitFor(() => expect(within(tabPanel()).getByRole('list', { name: strings['acc.adv.groups'] })).toHaveTextContent('port 3000'), SLOW);
    expect(accessSends).toHaveLength(3);
    expect(tabPanel()).not.toHaveTextContent(strings['acc.rep.notBack']);
  }, LONG);

  it('"Put the old rules back" that did not go through is said also while the rules can\'t be read; its buttons wait for a read', async () => {
    await replace(await askPrivate());
    await waitFor(() => expect(tabPanel()).toHaveTextContent(strings['acc.rep.kept']), SLOW);
    const back = await askBack();
    accessPutRefused.n = 1;
    accessReadFailLeft.n = 50;
    await sure(back);
    await waitFor(() => expect(tabPanel()).toHaveTextContent(strings['acc.error']), COLD);
    expect(notBack()).toHaveLength(1);
    expect(within(notBack()[0]!).getByRole('button', { name: strings['acc.rep.back'] })).toBeDisabled();

    accessReadFailLeft.n = 0;
    await act(async () => { await refreshAccess(); });
    await waitFor(() => expect(within(notBack()[0]!).getByRole('button', { name: strings['acc.rep.back'] })).toBeEnabled(), SLOW);
    expect(tabPanel()).toHaveTextContent(nowSays('private', ATLAS));
  }, LONG);

  it('"Put the old rules back" comes into view once;"The new rules work" forgets the old ones', async () => {
    const c = await askPrivate();
    const into = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => undefined);
    await replace(c);
    await waitFor(() => expect(tabPanel()).toHaveTextContent(strings['acc.rep.kept']), SLOW);
    const onBack = into.mock.contexts.filter((x) => (x as Element).textContent?.includes(strings['acc.rep.back']));
    into.mockRestore();
    expect(onBack).toHaveLength(1);
    await userEvent.click(within(tabPanel()).getByRole('button', { name: strings['acc.rep.works'] }));
    await waitFor(() => expect(tabPanel()).not.toHaveTextContent(strings['acc.rep.kept']));
    expect(accessSends).toHaveLength(1);
  }, LONG);

  it('old rules that can\'t be read again are not replaced: nothing is sent', async () => {
    const c = await askPrivate();
    accessReadFailLeft.n = 50;
    await replace(c);
    await waitFor(() => expect(tabPanel()).toHaveTextContent(strings['acc.rep.unread']), COLD);
    expect(accessSends).toEqual([]);
  }, LONG);

  it('rules somebody changed after the question are not replaced: nothing is sent', async () => {
    const c = await askPrivate();
    accessAddElsewhere(ATLAS.id, 'robots');
    await replace(c);
    await waitFor(() => expect(tabPanel()).toHaveTextContent(strings['acc.stale']), SLOW);
    expect(accessSends).toEqual([]);
  }, LONG);

  it('Discard goes back to the rules as they are', async () => {
    const d = await openPermissions(ATLAS, 'accessForeign');
    await userEvent.click(await within(d).findByRole('button', { name: strings['acc.rep.go'] }, COLD));
    expect(within(d).getAllByRole('radio')).toHaveLength(4);
    await userEvent.click(within(d).getByRole('button', { name: /Discard/ }));
    await waitFor(() => expect(within(d).queryAllByRole('radio')).toEqual([]));
    expect(within(d).getByRole('button', { name: strings['acc.rep.go'] })).toBeInTheDocument();
  }, LONG);
});
