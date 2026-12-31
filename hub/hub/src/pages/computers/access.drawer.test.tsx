// Who can open a computer's programs, in its Permissions tab. Each option is a card with a quiet cue; the picked
// card holds its own details. "Only my IP" shows the caller's address with its place and network, the IPv4-only rule
// and a short lock-out line (the longer one behind its info tip); rules set elsewhere are shown read-only with no
// credential on the page. Save and Discard show only while there is a change.
import { describe, expect, it } from 'vitest';
import { fixtureWorld, queryClient } from '@core';
import { maskId } from '@kit';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers, myIpServer } from './fixtures';
import { nowSays, permissionsTesting } from './permissions.testing';
import strings from './parts/AccessDrawer.strings.en.json';
import pageStrings from './strings.en.json';
import kitStates from '@kit/states/strings.en.json';
import kitForms from '@kit/forms/forms.strings.en.json';

const { leaveAndReturn, openPermissions } = permissionsTesting({ renderPage, screen, userEvent, waitFor });

const [ATLAS, SECOND, THIRD] = computers;
if (!ATLAS || !SECOND || !THIRD) throw new Error('fixture computers');

const openDrawer = openPermissions;
const radio = (d: HTMLElement, k: 'acc.anyone' | 'acc.myIp' | 'acc.ips' | 'acc.people' | 'acc.private') => within(d).getByRole('radio', { name: new RegExp(strings[k]) });
// The picked card's own details: a group named after the option.
const detail = (d: HTMLElement, k: 'acc.myIp' | 'acc.ips' | 'acc.people') => within(d).findByRole('group', { name: strings[k] });
const saveOf = (d: HTMLElement) => within(d).queryByRole('button', { name: strings['acc.save'] });
const discardOf = (d: HTMLElement) => within(d).queryByRole('button', { name: kitForms['form.discard'] });

describe('computers: who can open (Permissions tab)', () => {
  it('the drawer’s own rule reads as Only my IP: the address, its place and network, IPv4 only, the lock-out note, all inside its card', async () => {
    const d = await openDrawer(ATLAS);
    await within(d).findByText(nowSays('myIp', ATLAS, '203.0.113.7'));
    expect(within(d).getByRole('radio', { name: new RegExp(strings['acc.myIp']) })).toBeChecked();
    expect(within(d).getByRole('radio', { name: new RegExp(strings['acc.people']) })).toBeEnabled();
    // Every choice says what it means for someone who holds a program's address.
    for (const k of ['acc.anyoneBrief', 'acc.myIpBrief', 'acc.ipsBrief', 'acc.peopleBrief', 'acc.privateBrief'] as const) expect(d).toHaveTextContent(strings[k]);
    const card = await detail(d, 'acc.myIp');
    await waitFor(() => expect(card).toHaveTextContent('Singapore'));
    expect(card).toHaveTextContent('203.0.113.7');
    expect(card).toHaveTextContent(strings['acc.ipBrief']);
    // Copy and the one details button share the address. Its popover says the rest: who else gets in, IPv4 only, the longer warning.
    expect(document.body).not.toHaveTextContent(strings['acc.lockout']);
    const ip = '203.0.113.7';
    const label = `Details for ${ip}`;
    expect(within(card).getAllByRole('button')).toHaveLength(2);
    expect(within(card).getByRole('button', { name: `Copy ${ip}` })).toBeEnabled();
    await userEvent.click(within(card).getByRole('button', { name: label }));
    const popover = await screen.findByRole('dialog', { name: label });
    for (const k of ['acc.myIpHelp', 'acc.ipNote', 'acc.lockout'] as const) expect(popover).toHaveTextContent(strings[k]);
    expect(popover).toHaveTextContent('Singapore');
    // Nothing is changed yet: no Save and no Discard, not a greyed button.
    expect(saveOf(d)).toBeNull();
    expect(discardOf(d)).toBeNull();
  });

  it('five choices from closed to open, each with its own line, what they cover behind the "?"; Save and Discard show with a change, and Discard puts the stored choice back', async () => {
    const d = await openDrawer(THIRD);
    await within(d).findByText(nowSays('anyone', THIRD));
    const group = within(d).getByRole('radiogroup', { name: strings['acc.choice'] });
    expect(within(group).getAllByRole('radio')).toHaveLength(5);
    // From closed to open. No choice carries a cue: the sentence over them says that the programs are open. Each says its own line.
    expect([...group.querySelectorAll('[data-choice]')].map((x) => x.getAttribute('data-choice'))).toEqual(['private', 'people', 'ips', 'myIp', 'anyone']);
    for (const k of ['anyone', 'myIp', 'ips', 'people', 'private'] as const) expect(group.querySelector(`[data-choice="${k}"]`)).not.toHaveTextContent(strings[`acc.cue.${k}`]);
    for (const [k, line] of [['anyone', 'acc.anyoneBrief'], ['myIp', 'acc.myIpBrief'], ['ips', 'acc.ipsBrief'], ['people', 'acc.peopleBrief'], ['private', 'acc.privateBrief']] as const) expect(group.querySelector(`[data-choice="${k}"]`)).toHaveTextContent(strings[line]);
    // What they cover stands behind the "?" of the heading.
    expect(d).not.toHaveTextContent(strings['acc.lede']);
    expect(group.querySelectorAll('[data-selected]')).toHaveLength(1);
    expect(group.querySelector('[data-selected]')).toHaveAttribute('data-choice', 'anyone');
    expect(saveOf(d)).toBeNull();
    expect(discardOf(d)).toBeNull();
    expect(group).not.toHaveTextContent(strings['acc.current']);

    await userEvent.click(radio(d, 'acc.private'));
    expect(group.querySelector('[data-selected]')).toHaveAttribute('data-choice', 'private');
    expect(d).toHaveTextContent(kitForms['form.unsaved']);
    expect(saveOf(d)).toBeEnabled();
    // The choice the rules hold is marked while another one is picked.
    expect(group.querySelector('[data-choice="anyone"]')).toHaveTextContent(strings['acc.current']);
    expect(group.querySelector('[data-choice="private"]')).not.toHaveTextContent(strings['acc.current']);

    await userEvent.click(discardOf(d)!);
    expect(radio(d, 'acc.anyone')).toBeChecked();
    expect(saveOf(d)).toBeNull();
    expect(discardOf(d)).toBeNull();
    expect(d).not.toHaveTextContent(kitForms['form.unsaved']);
    expect(group).not.toHaveTextContent(strings['acc.current']);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(d).toHaveTextContent(nowSays('anyone', THIRD));
  });

  it('Only these IPs keeps its list in its card; an entry that is not IPv4 says why nothing can be saved, and Discard drops the edit', async () => {
    const d = await openDrawer(ATLAS);
    await within(d).findByText(nowSays('myIp', ATLAS, '203.0.113.7'));
    await userEvent.click(radio(d, 'acc.ips'));
    const card = await detail(d, 'acc.ips');
    const box = (await within(card).findByLabelText(strings['acc.ips.label'])) as HTMLTextAreaElement;
    expect(card).toHaveTextContent(strings['acc.ips.note']);
    // The list opens on the one address the rules hold: the same rules, so nothing to save yet.
    expect(box.value).toContain('203.0.113.7');
    expect(saveOf(d)).toBeNull();
    await userEvent.type(box, '{enter}hello');
    await waitFor(() => expect(saveOf(d)).toBeDisabled());
    expect(d).toHaveTextContent(strings['acc.fix.ips']);
    await userEvent.click(discardOf(d)!);
    expect(radio(d, 'acc.myIp')).toBeChecked();
    expect(saveOf(d)).toBeNull();
    expect(within(d).queryByLabelText(strings['acc.ips.label'])).toBeNull();
    // Picked again, the list is the stored one: the edit is gone.
    await userEvent.click(radio(d, 'acc.ips'));
    const again = (await within(await detail(d, 'acc.ips')).findByLabelText(strings['acc.ips.label'])) as HTMLTextAreaElement;
    expect(again.value).not.toContain('hello');
  });

  it('the open default reads as Anyone; picking Only my IP reads the address only then', async () => {
    const d = await openDrawer(THIRD);
    await within(d).findByText(nowSays('anyone', THIRD));
    expect(within(d).getByRole('radio', { name: new RegExp(strings['acc.anyone']) })).toBeChecked();
    expect(d).not.toHaveTextContent(strings['acc.ipBrief']);
    expect(within(d).queryByRole('group', { name: strings['acc.myIp'] })).toBeNull();
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['acc.myIp']) }));
    await waitFor(() => expect(d).toHaveTextContent(strings['acc.ipBrief']));
    expect(await detail(d, 'acc.myIp')).toHaveTextContent('203.0.113.7');
    await waitFor(() => expect(saveOf(d)).toBeEnabled());
  });

  it('the shut document reads as Private: nobody gets in by address, the link stops working', async () => {
    const d = await openDrawer(THIRD, 'accessShut');
    await within(d).findByText(nowSays('private', THIRD));
    expect(within(d).getByRole('radio', { name: new RegExp(strings['acc.private']) })).toBeChecked();
    expect(d).not.toHaveTextContent(strings['acc.now.advanced']);
  });

  it('over IPv6, Only my IP says it cannot let you in and shows no lock-out warning', async () => {
    const d = await openDrawer(THIRD, 'accessV6');
    await within(d).findByText(nowSays('anyone', THIRD));
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['acc.myIp']) }));
    await waitFor(() => expect(d).toHaveTextContent(strings['acc.ipv6'].replace('{{ip}}', '2001:db8::7')));
    expect(d).not.toHaveTextContent(strings['acc.ipBrief']);
    expect(document.body).not.toHaveTextContent(strings['acc.lockout']);
    // The row says why there is nothing to save; Save is off, Discard goes back.
    await waitFor(() => expect(saveOf(d)).toBeDisabled());
    expect(d).toHaveTextContent(strings['acc.fix.myIp']);
    await userEvent.click(discardOf(d)!);
    expect(radio(d, 'acc.anyone')).toBeChecked();
    expect(saveOf(d)).toBeNull();
  });

  it('rules set elsewhere are shown read-only, with no choice offered and no credential on the page', async () => {
    const d = await openDrawer(SECOND);
    await within(d).findByText(strings['acc.now.advanced']);
    expect(within(d).queryByRole('radio')).toBeNull();
    // The project's rules were read too: they are in the list by name and range, and the answer is a certain one.
    await waitFor(() => expect(d).toHaveTextContent(strings['acc.who.ip'].replace('{{range}}', '198.51.100.0/24')));
    expect(d).toHaveTextContent(strings['acc.who.password'].replace('{{name}}', 'testers'));
    expect(d).toHaveTextContent(strings['acc.adv.projectIn']);
    expect(within(d).getByRole('list', { name: strings['acc.adv.groups'] })).not.toHaveTextContent(strings['acc.who.cantTell']);
    expect(within(d).getByRole('group', { name: strings['acc.verdict'] })).toHaveTextContent(strings['acc.say.rules'].replace('{{name}}', SECOND.name));
    expect(document.body.textContent).not.toContain('fixture-testers-password-not-shown');
    // The group reads as who it is, and what it can open names every port.
    expect(d).toHaveTextContent(strings['acc.who.password'].replace('{{name}}', 'team'));
    expect(d).toHaveTextContent(strings['acc.adv.hooks.title_one'].replace('{{count}}', '1'));
    expect(document.body.textContent).not.toContain('fixture-password-not-shown');
    expect(document.body.textContent).not.toContain('hooks.example');
    // A Hoody program is named in its words, as the people list names it.
    expect(d).toHaveTextContent('Terminal (1), Files');
    expect(d).toHaveTextContent('port 8080');
    expect(d.textContent).not.toMatch(/\(some\)/);
    // Nobody is said to be kept out by rules this page doesn't make, and there is nothing to replace here.
    const rest = within(within(d).getByRole('list', { name: strings['acc.adv.groups'] })).getAllByRole('listitem').at(-1);
    expect(rest).toHaveTextContent(strings['acc.who.else']);
    expect(rest).toHaveTextContent(strings['acc.who.raw.shut']);
    expect(within(d).queryByRole('button', { name: strings['acc.rep.go'] })).toBeNull();
  });

  it('a sign-in that may not read the project\'s rules: what applies is said, and that its addresses are not told', async () => {
    const d = await openDrawer(SECOND, 'accessProjectHidden');
    await within(d).findByText(strings['acc.who.project.ip'], undefined, { timeout: 30000 });
    expect(within(d).getByRole('group', { name: strings['acc.verdict'] })).toHaveTextContent(strings['acc.say.hidden']);
    expect(d).toHaveTextContent(strings['acc.who.project.password']);
    expect(within(d).getByRole('list', { name: strings['acc.adv.groups'] })).not.toHaveTextContent(/198\.51\.100\.0|testers/);
    expect(within(d).getByRole('list', { name: strings['acc.adv.groups'] })).not.toHaveTextContent(strings['acc.who.cantTell']);
  }, 60000);

  it('the project\'s rules changed and are not in force yet: said beside the answer and over the table, never as if they held', async () => {
    const d = await openDrawer(SECOND, 'accessProjectWay');
    await within(d).findByText(strings['acc.who.head.soon'], undefined, { timeout: 30000 });
    expect(within(d).getByRole('group', { name: strings['acc.verdict'] })).toHaveTextContent(strings['acc.say.way']);
  }, 60000);

  it('neither can be read: the answer says what its own rules do and that others may get in, never "only"', async () => {
    const d = await openDrawer(SECOND, 'accessProjectUnread');
    await within(d).findByText(strings['sum.projectToo'], undefined, { timeout: 30000 });
    const answer = within(d).getByRole('group', { name: strings['acc.verdict'] });
    expect(answer).toHaveTextContent(strings['acc.say.rules'].replace('{{name}}', SECOND.name));
    expect(answer).toHaveTextContent(strings['acc.say.projectToo']);
    expect(answer).not.toHaveTextContent(/\bonly\b/i);
    expect(within(within(d).getByRole('list', { name: strings['acc.adv.groups'] })).getAllByRole('listitem').at(-1)).toHaveTextContent(strings['acc.who.cantTell']);
  }, 60000);

  it('a group named after an id shows masked, never whole', async () => {
    const id = fixtureWorld.projects[1]!.id;
    const d = await openDrawer(SECOND, 'accessIdGroup');
    await within(d).findByText(strings['acc.now.advanced']);
    expect(document.body.textContent).not.toContain(id);
    expect(d).toHaveTextContent(maskId(id));
  });

  it('a project rule the list does not show yet: the fresh read makes the choice read-only', async () => {
    const d = await openDrawer(ATLAS, 'accessScopeMoved');
    await within(d).findByText(strings['acc.adv.ours.title']);
    expect(within(d).queryByRole('radio')).toBeNull();
    // Its own IP rule stays shown, with the project's beside it.
    await waitFor(() => expect(d).toHaveTextContent(strings['acc.adv.projectIn']));
    // They are one of the page's own choices: the line says why it can't be changed here, not that it came from outside.
    expect(d).toHaveTextContent(strings['acc.adv.ours']);
    await waitFor(() => expect(d).toHaveTextContent(strings['acc.who.you'].replace('{{ip}}', '203.0.113.7')));
  });

  it('reopening: a re-read that fails shows the error, never the earlier answer as current', async () => {
    const d = await openDrawer(THIRD, 'accessOnce');
    await within(d).findByText(nowSays('anyone', THIRD));
    // Leaving the tab and coming back is a new opening: it reads again.
    const again = await leaveAndReturn(pageStrings);
    await within(again).findByText(strings['acc.error']);
    expect(again).not.toHaveTextContent(nowSays('anyone', THIRD));
  });

  it('no rules of its own under a project with rules: the project\'s are the answer, never "anyone"', async () => {
    const d = await openDrawer(THIRD, 'accessScopeMoved');
    await within(d).findByText(strings['acc.adv.projectIn'], undefined, { timeout: 30000 });
    expect(d).toHaveTextContent(strings['acc.say.rules'].replace('{{name}}', THIRD.name));
    expect(d).toHaveTextContent(strings['acc.who.password'].replace('{{name}}', 'testers'));
    expect(within(within(d).getByRole('list', { name: strings['acc.adv.groups'] })).getAllByRole('listitem').at(-1)).toHaveTextContent(strings['acc.who.raw.shut']);
    expect(d).not.toHaveTextContent(strings['acc.now.anyone']);
  });

  it('opens with the answer and who can open what; the choices come on a press, by keyboard too, and Back returns to the button', async () => {
    const d = await openPermissions(ATLAS, undefined, { table: true });
    const list = await within(d).findByRole('list', { name: strings['acc.adv.groups'] });
    await waitFor(() => expect(within(list).getAllByRole('listitem').map((x) => x.textContent)).toEqual([
      expect.stringContaining(strings['acc.who.everything']),
      `${strings['acc.who.else']} ${strings['acc.who.can']} ${strings['acc.adv.nothing']}`,
    ]));
    expect(within(d).queryByRole('radio')).toBeNull();
    const go = within(d).getByRole('button', { name: strings['acc.pick'] });
    go.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(within(d).getByRole('radio', { name: new RegExp(strings['acc.myIp']) })).toHaveFocus());
    await userEvent.click(within(d).getByRole('button', { name: strings['acc.pick.back'] }));
    await waitFor(() => expect(within(d).getByRole('button', { name: strings['acc.pick'] })).toHaveFocus());
    expect(within(d).queryByRole('radio')).toBeNull();
  });

  it('what else decides stands under one closed line that names it, and open where it changes the answer', async () => {
    const more = (d: HTMLElement) => within(d).findByRole('button', { name: new RegExp(strings['acc.adv.more_other'].replace('{{count}}', '3')) }, { timeout: 30000 });
    const d = await openPermissions(SECOND, undefined, { table: true });
    // Both documents are read: the table holds the project's rules too, and the line is closed.
    await waitFor(async () => expect(await more(d)).toHaveAttribute('aria-expanded', 'false'), { timeout: 30000 });
    expect(await more(d)).toHaveTextContent([strings['acc.adv.short.project'], strings['acc.adv.short.hooks_one'], strings['acc.adv.short.why']].join(', '));
    expect(within(d).queryByRole('button', { name: strings['acc.proj.open'] })).toBeNull();
    await userEvent.click(await more(d));
    expect(within(d).getByRole('button', { name: strings['acc.proj.open'] })).toBeVisible();
  }, 60000);

  it('the project\'s rules can\'t be read: the line stands open', async () => {
    const d = await openPermissions(SECOND, 'accessProjectUnread', { table: true });
    expect(await within(d).findByRole('button', { name: strings['acc.proj.open'] }, { timeout: 30000 })).toBeVisible();
  }, 60000);

  it('an edited choice stays open: no way back to the table without Save or Discard', async () => {
    const d = await openPermissions(ATLAS, undefined, { table: true });
    await userEvent.click(await within(d).findByRole('button', { name: strings['acc.pick'] }));
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['acc.private']) }));
    expect(within(d).queryByRole('button', { name: strings['acc.pick.back'] })).toBeNull();
    expect(saveOf(d)).toBeEnabled();
    await userEvent.click(discardOf(d)!);
    expect(within(d).getByRole('button', { name: strings['acc.pick.back'] })).toBeInTheDocument();
  });

  it('rules that cannot be read say so, with a way to try again', async () => {
    const d = await openDrawer(ATLAS, 'accessError');
    await within(d).findByText(strings['acc.error']);
    // The refused read's facts are one press away.
    await userEvent.click(within(d).getByRole('button', { name: kitStates['err.details'] }));
    expect(await screen.findByRole('dialog', { name: kitStates['err.detailsTitle'] })).toHaveTextContent('GET /computers/{id}/proxy/permissions');
  });

  it('Only my IP with an address that cannot be read says so, with its Details', async () => {
    const d = await openDrawer(THIRD);
    await within(d).findByText(nowSays('anyone', THIRD));
    myIpServer.fail = true;
    try {
      await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['acc.myIp']) }));
      await within(d).findByText(strings['acc.ipError']);
      await userEvent.click(within(d).getByRole('button', { name: kitStates['err.details'] }));
      expect(await screen.findByRole('dialog', { name: kitStates['err.detailsTitle'] })).toHaveTextContent('GET /ip');
    } finally {
      myIpServer.fail = false;
    }
  });

  it('Only my IP after a re-read of the address fails: the earlier address is not saved; it says so and Save is off', async () => {
    const d = await openDrawer(THIRD);
    await within(d).findByText(nowSays('anyone', THIRD));
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['acc.myIp']) }));
    await within(d).findByText(/Singapore/);
    const save = () => within(d).getByRole('button', { name: strings['acc.save'] });
    await waitFor(() => expect(save()).toBeEnabled());
    // The address is read again and the read fails: the cache keeps the earlier answer.
    myIpServer.fail = true;
    try {
      await act(async () => { await queryClient.refetchQueries(); });
      expect(await within(d).findByText(strings['acc.ipError'])).toBeInTheDocument();
      expect(d).not.toHaveTextContent('203.0.113.7');
      await waitFor(() => expect(save()).toBeDisabled());
      await userEvent.click(save());
      expect(screen.queryByRole('alertdialog')).toBeNull();
    } finally {
      myIpServer.fail = false;
    }
  });

  it('a credential that may not manage access rules is told so: no choice, and the rules are never asked for', async () => {
    const d = await openDrawer(ATLAS, 'limited');
    await within(d).findByText(strings['perm.cant'], undefined, { timeout: 8000 });
    expect(within(d).queryByRole('radio')).toBeNull();
    expect(within(d).queryByRole('button', { name: strings['acc.save'] })).toBeNull();
  });
});
