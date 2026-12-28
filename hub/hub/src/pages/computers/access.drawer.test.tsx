// Who can open a computer's programs, in its Permissions tab. Each option is a card with a quiet cue; the picked
// card holds its own details. "Only my IP" shows the caller's address with its place and network, the IPv4-only rule
// and a short lock-out line (the longer one behind its info tip); rules set elsewhere are shown read-only with no
// credential on the page. Save and Discard show only while there is a change.
import { describe, expect, it } from 'vitest';
import { fixtureWorld, queryClient } from '@core';
import { maskId } from '@kit';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers, myIpServer } from './fixtures';
import { permissionsTesting } from './permissions.testing';
import strings from './parts/AccessDrawer.strings.en.json';
import pageStrings from './strings.en.json';
import kitStates from '@kit/states/strings.en.json';
import kitForms from '@kit/forms/forms.strings.en.json';

const { openPermissions } = permissionsTesting({ renderPage, screen, userEvent, waitFor });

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
    await within(d).findByText(strings['acc.now.myIp'].replace('{{ip}}', '203.0.113.7'));
    expect(within(d).getByRole('radio', { name: new RegExp(strings['acc.myIp']) })).toBeChecked();
    expect(within(d).getByRole('radio', { name: new RegExp(strings['acc.people']) })).toBeEnabled();
    // Every choice says what it means for someone who holds a program's address.
    for (const k of ['acc.anyoneHelp', 'acc.myIpHelp', 'acc.ipsHelp', 'acc.peopleHelp', 'acc.privateHelp'] as const) expect(d).toHaveTextContent(strings[k]);
    const card = await detail(d, 'acc.myIp');
    await waitFor(() => expect(card).toHaveTextContent('Singapore'));
    expect(card).toHaveTextContent('203.0.113.7');
    expect(card).toHaveTextContent(strings['acc.ipNote']);
    expect(card).toHaveTextContent(strings['acc.ipShort']);
    // Copy and the one details button share the address. Its popover includes the longer warning.
    expect(document.body).not.toHaveTextContent(strings['acc.lockout']);
    const ip = '203.0.113.7';
    const label = `Details for ${ip}`;
    expect(within(card).getAllByRole('button')).toHaveLength(2);
    expect(within(card).getByRole('button', { name: `Copy ${ip}` })).toBeEnabled();
    await userEvent.click(within(card).getByRole('button', { name: label }));
    const popover = await screen.findByRole('dialog', { name: label });
    expect(popover).toHaveTextContent(strings['acc.lockout']);
    expect(popover).toHaveTextContent('Singapore');
    // Nothing is changed yet: no Save and no Discard, not a greyed button.
    expect(saveOf(d)).toBeNull();
    expect(discardOf(d)).toBeNull();
  });

  it('five choices, the open one with its warning cue, what they cover said once; Save and Discard show with a change, and Discard puts the stored choice back', async () => {
    const d = await openDrawer(THIRD);
    await within(d).findByText(strings['acc.now.anyone']);
    const group = within(d).getByRole('radiogroup', { name: strings['acc.choice'] });
    expect(within(group).getAllByRole('radio')).toHaveLength(5);
    // Only the choice that opens the programs to everybody carries a cue, as a warning; every choice keeps its whole line.
    expect(group.querySelector('[data-choice="anyone"]')).toHaveTextContent(strings['acc.cue.anyone']);
    for (const k of ['myIp', 'ips', 'people', 'private'] as const) expect(group.querySelector(`[data-choice="${k}"]`)).not.toHaveTextContent(strings[`acc.cue.${k}`]);
    for (const k of ['anyone', 'myIp', 'ips', 'people', 'private'] as const) expect(group.querySelector(`[data-choice="${k}"]`)).toHaveTextContent(strings[`acc.${k}Help`]);
    expect(within(d).getAllByText(strings['acc.lede'])).toHaveLength(1);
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
    expect(d).toHaveTextContent(strings['acc.now.anyone']);
  });

  it('Only these IPs keeps its list in its card; an entry that is not IPv4 says why nothing can be saved, and Discard drops the edit', async () => {
    const d = await openDrawer(ATLAS);
    await within(d).findByText(strings['acc.now.myIp'].replace('{{ip}}', '203.0.113.7'));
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
    await within(d).findByText(strings['acc.now.anyone']);
    expect(within(d).getByRole('radio', { name: new RegExp(strings['acc.anyone']) })).toBeChecked();
    expect(d).not.toHaveTextContent(strings['acc.ipShort']);
    expect(within(d).queryByRole('group', { name: strings['acc.myIp'] })).toBeNull();
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['acc.myIp']) }));
    await waitFor(() => expect(d).toHaveTextContent(strings['acc.ipShort']));
    expect(await detail(d, 'acc.myIp')).toHaveTextContent('203.0.113.7');
    await waitFor(() => expect(saveOf(d)).toBeEnabled());
  });

  it('the shut document reads as Private: nobody gets in by address, the link stops working', async () => {
    const d = await openDrawer(THIRD, 'accessShut');
    await within(d).findByText(strings['acc.now.private']);
    expect(within(d).getByRole('radio', { name: new RegExp(strings['acc.private']) })).toBeChecked();
    expect(d).not.toHaveTextContent(strings['acc.now.advanced']);
  });

  it('over IPv6, Only my IP says it cannot let you in and shows no lock-out warning', async () => {
    const d = await openDrawer(THIRD, 'accessV6');
    await within(d).findByText(strings['acc.now.anyone']);
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(strings['acc.myIp']) }));
    await waitFor(() => expect(d).toHaveTextContent(strings['acc.ipv6'].replace('{{ip}}', '2001:db8::7')));
    expect(d).not.toHaveTextContent(strings['acc.ipShort']);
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
    expect(d).toHaveTextContent(strings['sum.projectToo']);
    // The plain summary, read from the rules: only the password group gets in, everyone else is kept out.
    expect(d).toHaveTextContent(strings['sum.only_one'].replace('{{groups}}', 'team'));
    // The group reads as who it is, and what it can open names every port.
    expect(d).toHaveTextContent(strings['acc.who.password'].replace('{{name}}', 'team'));
    expect(d).toHaveTextContent(strings['sum.hooks_one'].replace('{{count}}', '1'));
    expect(document.body.textContent).not.toContain('fixture-password-not-shown');
    expect(document.body.textContent).not.toContain('hooks.example');
    // A Hoody program is named in its words, as the people list names it.
    expect(d).toHaveTextContent(strings['acc.who.opens'].replace('{{what}}', 'Terminal (1), Files, port 8080'));
    expect(d.textContent).not.toMatch(/\(some\)/);
    // The project's rules decide too: nothing here says what holds for the rest, and there is nothing to replace.
    expect(d).not.toHaveTextContent(strings['acc.who.restDeny']);
    expect(within(d).queryByRole('button', { name: strings['acc.rep.go'] })).toBeNull();
  });

  it('a group named after an id shows masked, never whole', async () => {
    const id = fixtureWorld.projects[1]!.id;
    const d = await openDrawer(SECOND, 'accessIdGroup');
    await within(d).findByText(strings['acc.now.advanced']);
    expect(document.body.textContent).not.toContain(id);
    expect(d).toHaveTextContent(maskId(id));
  });

  it('a project rule the list does not show yet: the fresh read makes the choice read-only', async () => {
    const d = await openDrawer(ATLAS, 'accessScopeMoved');
    await within(d).findByText(strings['acc.now.advanced']);
    expect(within(d).queryByRole('radio')).toBeNull();
    expect(d).toHaveTextContent(strings['sum.projectToo']);
    // Its own IP rule stays shown, as what its own rules say.
    expect(d).toHaveTextContent(strings['sum.ownLead']);
    await waitFor(() => expect(d).toHaveTextContent(strings['acc.who.you'].replace('{{ip}}', '203.0.113.7')));
  });

  it('reopening: a re-read that fails shows the error, never the earlier answer as current', async () => {
    const d = await openDrawer(THIRD, 'accessOnce');
    await within(d).findByText(strings['acc.now.anyone']);
    // Leaving the tab and coming back is a new opening: it reads again.
    await userEvent.click(screen.getByRole('tab', { name: pageStrings['tab.overview'] }));
    await waitFor(() => expect(screen.getByRole('tab', { name: pageStrings['tab.overview'] })).toHaveAttribute('aria-selected', 'true'));
    await userEvent.click(screen.getByRole('tab', { name: pageStrings['tab.permissions'] }));
    const again = await screen.findByRole('tabpanel');
    await within(again).findByText(strings['acc.error']);
    expect(again).not.toHaveTextContent(strings['acc.now.anyone']);
  });

  it('the open default under a project with rules: says what its own rules say and that the project can change who gets in, never "anyone"', async () => {
    const d = await openDrawer(THIRD, 'accessScopeMoved');
    await within(d).findByText(strings['sum.projectToo']);
    expect(d).toHaveTextContent(strings['sum.ownLead']);
    // A computer with no document of its own sets no default: its own rules do not say, the project decides.
    expect(d).toHaveTextContent(strings['sum.noDefault']);
    expect(d).not.toHaveTextContent(strings['sum.anyone']);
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
    await within(d).findByText(strings['acc.now.anyone']);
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
    await within(d).findByText(strings['acc.now.anyone']);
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
