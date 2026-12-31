// Structure of the Tunnels page: the empty page offers its two ways (the header draws no
// Connect a device beside them), and the Setup drawer names its first choice once, in the step's heading.
import { describe, expect, it } from 'vitest';
import { interpolate } from '@kit';
import { renderPage, screen, userEvent, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

describe('tunnels: nothing connected', () => {
  it('the page offers the two ways, each with its own button, then Refresh; no Connect a device beside them', async () => {
    await renderPage(page, { state: 'idle' });
    const area = (await screen.findByRole('heading', { name: strings['ways.title'] })).closest('section') as HTMLElement;
    expect(within(area).getByRole('button', { name: strings['way.expose.go'] })).toBeInTheDocument();
    expect(within(area).getByRole('button', { name: strings['way.pull.go'] })).toBeInTheDocument();
    expect(within(area).getByRole('button', { name: strings.refresh })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['setup.open'] })).toBeNull();
  });

  it('with tunnels listed the header keeps Connect a device', async () => {
    await renderPage(page);
    await screen.findByRole('group', { name: strings.title });
    expect(screen.getAllByRole('button', { name: strings['setup.open'] })).toHaveLength(1);
  });
});

describe('tunnels setup: the first step', () => {
  it('draws "What to connect" once (the step heading) and still names the choice group with it', async () => {
    await renderPage(page);
    await userEvent.click(await screen.findByRole('button', { name: strings['setup.open'] }));
    const dlg = await screen.findByRole('dialog', { name: interpolate(strings['setup.title'], { name: 'atlas' }) });
    expect(within(dlg).getByRole('radiogroup', { name: strings['setup.what'] })).toBeInTheDocument();
    expect(within(dlg).getAllByText(strings['setup.what'])).toHaveLength(1);
  });
});
