// What the old tab Network held stands in the place Access: the row Internet opens internet access, the exit and the proxy, the
// row Firewall the rules. The old address opens Access; both rows start closed.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers } from './fixtures';
import { handleOf } from './logic';
import { findOpenedPlace } from './opened.testing';
import page from './page';
import strings from './strings.en.json';
import exit from './parts/ExitIp.strings.en.json';
import proxy from './parts/ConnectProxy.strings.en.json';
import fw from './parts/Firewall.strings.en.json';
import { partOf } from './parts/inside/access/Facts';
import own from './parts/inside/access/strings.en.json';

const running = () => computers.find((x) => x.status === 'running') ?? computers[0];
const COLD = { timeout: 30000 };
const starts = (label: string) => (name: string) => name.startsWith(label);

describe('computers: what the Network tab held, in Access', () => {
  it('Internet opens internet access, then the proxy and the exit with its change; Firewall opens the rules after them', async () => {
    const c = running()!;
    await renderPage(page, { path: `/computers?sel=${encodeURIComponent(handleOf(c))}&tab=network`, state: 'netDirect' });
    const place = await findOpenedPlace(COLD);
    expect(place).toHaveAttribute('aria-label', strings['place.access']);
    const internet = await within(place).findByRole('button', { name: /^Internet\b/ }, COLD);
    const firewall = within(place).getByRole('button', { name: /^Firewall\b/ });
    for (const row of [internet, firewall]) expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(within(place).queryByRole('heading', { name: exit['exit.title'] })).toBeNull();
    expect(within(place).queryByRole('heading', { name: fw['fw.title'] })).toBeNull();

    await userEvent.click(internet);
    const out = document.getElementById(partOf('out'))!;
    expect(out).toBeVisible();
    // One choice: internet access first, the proxy and its exit behind the other.
    const access = within(out).getByRole('heading', { name: fw['ni.title'] });
    expect(within(out).queryByRole('heading', { name: exit['exit.title'] })).toBeNull();
    await userEvent.click(within(out).getByRole('radio', { name: own['out.proxy'] }));
    expect(within(out).queryByRole('heading', { name: fw['ni.title'] })).toBeNull();
    expect(await within(out).findByRole('button', { name: starts(exit['exit.form.title']) }, COLD)).toBeInTheDocument();
    // One stays open while the other opens.
    await userEvent.click(firewall);
    await waitFor(() => expect(document.getElementById(partOf('fw'))).toBeVisible());
    expect(out).toBeVisible();
    const order = [
      internet,
      access,
      within(out).getByRole('heading', { name: starts(proxy['proxy.title'].replace('{{name}}', c.name)) }),
      within(out).getByRole('heading', { name: exit['exit.title'] }),
      firewall,
      within(document.getElementById(partOf('fw'))!).getByRole('heading', { name: fw['fw.title'] }),
    ];
    for (const [i, x] of order.entries()) if (i > 0) expect(order[i - 1]!.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING, `${i}`).toBeTruthy();
  }, 60000);
});
