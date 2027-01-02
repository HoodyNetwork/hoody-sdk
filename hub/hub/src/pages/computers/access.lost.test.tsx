// What a change of who can open a computer takes away or leaves open is said in the question before it: the people and keys
// that go with "Anyone with the address" and "Private", and the ports that stay open to everyone when somebody is added.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { accessSends, computers, resetAccess } from './fixtures';
import { nowSays, permissionsTesting, SLOW } from './permissions.testing';
import strings from './parts/AccessDrawer.strings.en.json';

const { openPermissions } = permissionsTesting({ renderPage, screen, userEvent, waitFor });
const COLD = { timeout: 30000 };
const LONG = 120000;
const [ATLAS, , THIRD] = computers;
if (!ATLAS || !THIRD) throw new Error('fixture computers');

async function pickAndSave(d: HTMLElement, choice: string) {
  await userEvent.click(within(d).getByRole('radio', { name: new RegExp(choice) }));
  await userEvent.click(within(d).getByRole('button', { name: strings['acc.save'] }));
  return screen.findByRole('alertdialog', undefined, SLOW);
}
async function withPeople() {
  const d = await openPermissions(ATLAS!, 'accessPeopleSite');
  await within(d).findByText(strings['acc.now.rest.people'], { exact: false }, COLD);
  return d;
}
async function addKey(d: HTMLElement) {
  await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['acc.people']) }));
  await userEvent.click(await within(document.body).findByRole('button', { name: strings['acc.p.addKey'] }, SLOW));
  const f = await screen.findByRole('dialog', undefined, SLOW);
  await userEvent.type(within(f).getByRole('textbox', { name: strings['acc.p.name'] }), 'ci');
  await userEvent.click(within(f).getByRole('checkbox', { name: strings['acc.p.prog.files'] }));
  await userEvent.click(within(f).getByRole('button', { name: strings['acc.p.continue'] }));
  return screen.findByRole('alertdialog', undefined, SLOW);
}

describe('computers: what a change of access takes away is said before it', () => {
  beforeEach(() => resetAccess());

  it('from people or keys to Private: the people and keys are removed', async () => {
    const c = await pickAndSave(await withPeople(), strings['acc.private']);
    expect(c).toHaveTextContent('The people and keys set here (1) are removed and can no longer open the programs.');
    expect(accessSends).toHaveLength(0);
  }, LONG);

  it('from people or keys to Anyone with the address: they are removed for good, and nothing says that they are shut out', async () => {
    const c = await pickAndSave(await withPeople(), strings['acc.anyone']);
    expect(c).toHaveTextContent('The people and keys set here (1) are removed for good.');
    expect(c).not.toHaveTextContent('can no longer open');
    expect(accessSends).toHaveLength(0);
  }, LONG);

  it('with nobody added there is nothing to lose, and no such line', async () => {
    const d = await openPermissions(THIRD);
    await within(d).findByText(nowSays('anyone', THIRD), undefined, COLD);
    expect(await pickAndSave(d, strings['acc.private'])).not.toHaveTextContent('The people and keys set here');
  }, LONG);

  it('adding somebody names the port that stays open to everyone', async () => {
    const c = await addKey(await withPeople());
    expect(c).toHaveTextContent('Still open to everyone, without signing in: caddy (port 8080).');
    expect(accessSends).toHaveLength(0);
  }, LONG);

  it('adding somebody where no port is open to everyone says nothing of it', async () => {
    const d = await openPermissions(THIRD);
    await within(d).findByText(nowSays('anyone', THIRD), undefined, COLD);
    expect(await addKey(d)).not.toHaveTextContent('Still open to everyone');
  }, LONG);
});
