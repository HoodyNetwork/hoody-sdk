// What Access says of a computer that is on no server any more and of logins that could stand in two groups, and the padlock
// of the list, on the screens and in the rows.
import { beforeEach, describe, expect, it } from 'vitest';
import { isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers, resetAccess } from './fixtures';
import { links } from './links';
import { access, handleOf } from './logic';
import page from './page';
import accStrings from './parts/AccessDrawer.strings.en.json';
import { mayStandTwice, rulesFrom } from './parts/access.logic';
import strings from './strings.en.json';

const COLD = { timeout: 30000 };
const ATLAS = computers.find((c) => c.name === 'atlas')!;

const rules = (groups: Record<string, unknown>, permissions: Record<string, unknown>) =>
  rulesFrom({ data: { file_version: 3, default: 'deny', enable_proxy: true, groups, permissions } })!;

describe('Access: what it says beside its answer', () => {
  beforeEach(() => resetAccess());

  it('a script in its own rules is said in sight, also when only the answer joined with the project\'s rules is there', async () => {
    await renderPage(page, { path: links.permissions(handleOf(ATLAS)), state: 'accessScriptJoined' });
    const says = accStrings['acc.say.scripts_one'].replace('{{count}}', '1');
    await waitFor(() => expect(document.body.textContent).toContain(says), COLD);
  }, 60000);

  it('a computer that is on no server any more: says so for its firewall and offers no rule', async () => {
    await renderPage(page, { path: links.permissions(handleOf(ATLAS)), state: 'detailExpired' });
    const says = accStrings['perm.fw.gone'].replace('{{name}}', ATLAS.name);
    await waitFor(() => expect(document.body.textContent).toContain(says), COLD);
    expect(screen.queryByRole('switch')).toBeNull();
  }, 60000);
});

describe('logins that could stand in two groups', () => {
  const team = { type: 'password', username: 'team' };
  const guest = { type: 'password', username: 'guest' };
  it('two groups that open different things: it could be one login', () => {
    expect(mayStandTwice(rules({ team, guest }, { team: { files: true }, guest: { terminal: true } }))).toBe(true);
  });
  it('the same things, one group, or addresses only: nothing to say', () => {
    expect(mayStandTwice(rules({ team, guest }, { team: { files: true, terminal: true }, guest: { terminal: true, files: true } }))).toBe(false);
    expect(mayStandTwice(rules({ team }, { team: { files: true } }))).toBe(false);
    expect(mayStandTwice(rules({ a: { type: 'ip', range: '203.0.113.7/32' }, b: { type: 'ip', range: '198.51.100.0/24' } }, { a: { files: true }, b: { terminal: true } }))).toBe(false);
  });
});

describe('the padlock of all computers', () => {
  const open = computers.find((c) => access(c).state === 'open')!;
  const name = strings['access.aria'].replace('{{name}}', open.name).replace('{{state}}', strings['access.open']);
  it.each(['Cards', 'List'])('%s: a computer without rules is marked, and the press leads on to its rules', async (form) => {
    await renderPage(page, { path: '/computers' });
    await screen.findByRole('button', { name }, COLD);
    await userEvent.click(screen.getByRole('radio', { name: form }));
    const lock = await screen.findByRole('button', { name }, COLD);
    expect(isOff(lock)).toBe(false);
    await userEvent.click(lock);
    const pop = await screen.findByRole('dialog', { name: strings['access.title'] }, COLD);
    expect(within(pop).getByRole('button', { name: strings['access.setRules'] })).toBeInTheDocument();
  }, 60000);
});
