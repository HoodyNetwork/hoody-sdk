// Vitest: a port the computer's own firewall keeps everyone out of says so on Ports & addresses, beside the port, its
// aliases and its free addresses, with the way to Network. The free address said "Live" while its links opened for nobody.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureRule } from '@core';
import { firewallRoutes } from './firewall.data';
import page from './page';
import networkStrings from './parts/Network.strings.en.json';
import strings from './strings.en.json';

const PATH = '/computers?sel=atlas.00a1&tab=ports';
const block = (over: Record<string, unknown> = {}) => ({ action: 'drop', protocol: 'tcp', description: 'Closed', destination_port: '3000', state: 'enabled', ...over });
const rules = (...ingress: unknown[]): FixtureRule[] => [reply(firewallRoutes.rules, answers.ok({ statusCode: 200, data: { ingress, egress: [] } }))];
const section = async (title: string) => (await screen.findByRole('heading', { name: title }, { timeout: 10000 })).closest('section')!;
const rowWith = (el: HTMLElement, text: string) => within(el).getAllByText(text)[0]!.closest<HTMLElement>('[data-row-id], tr')!;

describe('Ports & addresses: a port the firewall blocks for everyone', () => {
  it('is marked beside the port and its alias, named above with the way to Network', async () => {
    const r = await renderPage(page, { path: PATH, rules: rules(block()) });
    const ports = await section(strings['ports.title']);
    await waitFor(() => expect(rowWith(ports, '3000')).toHaveTextContent(strings['ports.blocked']), { timeout: 10000 });
    expect(rowWith(ports, '8080')).not.toHaveTextContent(strings['ports.blocked']);
    expect(ports).toHaveTextContent(strings['ports.blockedLine'].replace('{{ports}}', '3000'));
    expect(rowWith(await section(strings['alias.title']), 'shop')).toHaveTextContent(strings['ports.blocked']);
    await userEvent.click(within(ports).getByRole('button', { name: networkStrings['network.tab'] }));
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ sel: expect.stringMatching(/^atlas/), tab: 'network' }));
  });

  it('its free address says so instead of "Live"', async () => {
    await renderPage(page, { state: 'addresses', path: PATH, rules: rules(block()) });
    const free = await section('Free addresses');
    await waitFor(() => expect(free).toHaveTextContent(strings['ports.blocked']), { timeout: 10000 });
  });

  it.each([['a rule for one sender only', block({ source: '203.0.113.5' })], ['a rule that is off', block({ state: 'disabled' })]])('%s marks nothing', async (_n, rule) => {
    await renderPage(page, { path: PATH, rules: rules(rule) });
    const ports = await section(strings['ports.title']);
    await waitFor(() => expect(within(ports).getAllByText('3000').length).toBeGreaterThan(0), { timeout: 10000 });
    await new Promise((r) => setTimeout(r, 500));
    expect(document.body).not.toHaveTextContent(strings['ports.blocked']);
  });

  it('rules that can\'t be read mark nothing', async () => {
    await renderPage(page, { path: PATH, rules: [reply(firewallRoutes.rules, answers.refused(403, 'FORBIDDEN'))] });
    const ports = await section(strings['ports.title']);
    await waitFor(() => expect(within(ports).getAllByText('3000').length).toBeGreaterThan(0), { timeout: 10000 });
    expect(document.body).not.toHaveTextContent(strings['ports.blocked']);
  });
});
