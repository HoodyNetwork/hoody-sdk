// A copy takes over the source's firewall rules and network setting unless the person says no. The API leaves both behind
// when it is not asked: what the source's firewall blocks is then open on the copy. Both forms that copy a computer
// (Copy's own window, Get a computer's "A copy of one of yours") show ticked boxes and send what they show; a login without
// the right for one gets that box off, with the reason, and never sends it as true (the API would refuse the whole copy).
// The network box is there only for a source that has a network setting, or when the Hub can't find out: asking for one
// turns the copy's Autostart off. A computer made from a snapshot: snapshots/tab.test.tsx.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import type * as coreModule from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { networkSettingRoute } from './firewall.data';
import { computers, copySends } from './fixtures';
import { handleOf } from './logic';
import page from './page';
import rules from './parts/CopyRules.strings.en.json';
import strings from './strings.en.json';

const gate = vi.hoisted(() => ({ denied: [] as string[] }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof coreModule>();
  return { ...core, useCan: (right: string) => core.useCan(right) && !gate.denied.includes(right) };
});

const c = computers[0]!;
const setting = {
  proxy: reply(networkSettingRoute, answers.ok({ statusCode: 200, data: { configured: true, type: 'socks5', status: 'stopped' } })),
  none: reply(networkSettingRoute, answers.ok({ statusCode: 200, data: { configured: false } })),
  late: reply(networkSettingRoute, answers.slow({ statusCode: 200, data: { configured: true, type: 'block', status: 'running' } }, 2500)),
  unread: reply(networkSettingRoute, answers.refused(403, 'INSUFFICIENT_PERMISSIONS')),
};
const says = (k: keyof typeof rules) => rules[k].replaceAll('{{name}}', c.name);
/** The row's one line joins what it says of each box. */
const line = (d: HTMLElement, k: keyof typeof rules) => within(d).queryByText(says(k), { exact: false });
const box = (d: HTMLElement, k: 'firewall' | 'network') => within(d).getByRole('checkbox', { name: rules[k] });
const boxSoon = (d: HTMLElement, k: 'firewall' | 'network') => within(d).findByRole('checkbox', { name: rules[k] }, { timeout: 8000 });

async function openCopy(network: keyof typeof setting) {
  await renderPage(page, { path: `/computers?sel=${encodeURIComponent(handleOf(c))}&tab=ports`, rules: [setting[network]] });
  await userEvent.click(await screen.findByRole('button', { name: strings['menu.actions'].replace('{{name}}', c.name) }, { timeout: 30000 }));
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.copy'] }));
  return screen.findByRole('dialog');
}
async function send(d: HTMLElement) {
  const go = within(d).getByRole('button', { name: strings['copyd.go'] });
  await waitFor(() => expect(go).toBeEnabled(), { timeout: 8000 });
  await userEvent.click(go);
  await waitFor(() => expect(copySends).toHaveLength(1), { timeout: 8000 });
  return copySends[0];
}

beforeEach(() => {
  copySends.length = 0;
  gate.denied = [];
});

describe('computers: what a copy takes over', () => {
  it('a source with a network setting: both boxes are ticked, each says what can go wrong, and both are sent', async () => {
    const d = await openCopy('proxy');
    expect(await boxSoon(d, 'network')).toBeChecked();
    expect(box(d, 'firewall')).toBeChecked();
    expect(line(d, 'firewall.on')).toBeInTheDocument();
    expect(line(d, 'network.on')).toBeInTheDocument();
    expect(await send(d)).toMatchObject({ copy_firewall_rules: true, copy_network_rules: true });
  }, 90000);

  it('a source without one: no network box, and the copy never asks for it, so it keeps its Autostart', async () => {
    const d = await openCopy('none');
    expect(box(d, 'firewall')).toBeChecked();
    expect(line(d, 'network.on')).toBeNull();
    // The setting is read by the time the form can be sent (copy.rules.wait.test.tsx).
    await waitFor(() => expect(within(d).getByRole('button', { name: strings['copyd.go'] })).toBeEnabled(), { timeout: 8000 });
    expect(within(d).queryByRole('checkbox', { name: rules.network })).toBeNull();
    expect(await send(d)).toMatchObject({ copy_firewall_rules: true, copy_network_rules: false });
  }, 90000);

  it('a setting the Hub cannot read: the box is there and ticked', async () => {
    const d = await openCopy('unread');
    expect(await boxSoon(d, 'network')).toBeChecked();
    expect(await send(d)).toMatchObject({ copy_firewall_rules: true, copy_network_rules: true });
  }, 90000);

  it('a cleared box says what the copy is missing and is sent as false; the other stays', async () => {
    const d = await openCopy('proxy');
    await boxSoon(d, 'network');
    await userEvent.click(box(d, 'firewall'));
    expect(box(d, 'firewall')).not.toBeChecked();
    expect(line(d, 'firewall.off')).toBeInTheDocument();
    expect(line(d, 'firewall.on')).toBeNull();
    expect(await send(d)).toMatchObject({ copy_firewall_rules: false, copy_network_rules: true });
  }, 90000);

  it.each([
    ['firewall', 'resources.firewalls', { copy_firewall_rules: false, copy_network_rules: true }],
    ['network', 'computers.features.networking', { copy_firewall_rules: true, copy_network_rules: false }],
  ] as const)('a login without the right for the %s box: off, with the reason, never sent as true', async (k, right, body) => {
    gate.denied = [right];
    const d = await openCopy('proxy');
    await boxSoon(d, 'network');
    expect(box(d, k)).toBeDisabled();
    expect(box(d, k)).not.toBeChecked();
    expect(line(d, `${k}.cannot`)).toBeInTheDocument();
    expect(await send(d)).toMatchObject(body);
  }, 90000);

  it('a login without the right for the network box, the setting still being read: by the time it can be sent, the form says what the copy goes without', async () => {
    gate.denied = ['computers.features.networking'];
    const d = await openCopy('late');
    await waitFor(() => expect(within(d).getByRole('button', { name: strings['copyd.go'] })).toBeEnabled(), { timeout: 8000 });
    expect(line(d, 'network.cannot')).toBeInTheDocument();
    expect(box(d, 'network')).toBeDisabled();
  }, 90000);

  it('Get a computer, "A copy of one of yours": the same boxes, sent as shown', async () => {
    await renderPage(page, { path: '/computers', rules: [setting.proxy] });
    await userEvent.click((await screen.findAllByRole('button', { name: strings['action.get'] }, { timeout: 30000 }))[0]!);
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 8000 });
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(`^${strings['create.fromCopy']}`) }));
    await userEvent.click(within(within(d).getByRole('radiogroup', { name: strings['create.copyFrom'] })).getByRole('radio', { name: new RegExp(`^${c.name}`) }));
    await waitFor(() => expect(box(d, 'firewall')).toBeChecked());
    await userEvent.click(await boxSoon(d, 'network'));
    expect(line(d, 'network.off')).toBeInTheDocument();
    expect(await send(d)).toMatchObject({ copy_firewall_rules: true, copy_network_rules: false });
  }, 90000);
});
