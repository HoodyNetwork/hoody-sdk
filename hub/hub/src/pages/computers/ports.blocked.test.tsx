// A free address whose port the computer's own firewall keeps everyone out of says so. It said "Live" while its links
// opened for nobody. (The port's own row: ports.tab.test.tsx.)
import { expect, it } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { firewallRoutes } from './firewall.data';
import page from './page';
import strings from './strings.en.json';

it('a free address says its port is blocked instead of "Live"', async () => {
  const rule = { action: 'drop', protocol: 'tcp', description: 'Closed', destination_port: '3000', state: 'enabled' };
  await renderPage(page, { state: 'addresses', path: '/computers?sel=atlas.00a1&tab=ports', rules: [reply(firewallRoutes.rules, answers.ok({ statusCode: 200, data: { ingress: [rule], egress: [] } }))] });
  const free = (await screen.findByRole('heading', { name: 'Free addresses' }, { timeout: 10000 })).closest('section')!;
  await waitFor(() => expect(free).toHaveTextContent(strings['ports.blocked']), { timeout: 10000 });
});
