// Vitest: Connect a device is one Track of three steps with one open at a time: What to connect, On your laptop, Run on your
// laptop. A finished step is one row with its answer. Under the command one line waits and turns to Connected. Warnings about a
// field sit under that field (Band attach), never free-standing; the FAQ links sit only inside a Why or a Band's actions.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { interpolate } from '@kit';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import { stepNow, toStep } from './setup.testing';
import strings from './strings.en.json';

const TITLE = 'Connect a device to atlas';
const named = (key: keyof typeof strings) => interpolate(strings[key], { name: 'atlas' });
const open = async () => {
  await userEvent.click(await screen.findByRole('button', { name: strings['setup.open'] }));
  return screen.findByRole('dialog', { name: TITLE });
};
const track = (dlg: HTMLElement) => within(dlg).getByRole('list', { name: strings['setup.track'] });
const step = (dlg: HTMLElement, id: string) => {
  const li = track(dlg).querySelector<HTMLElement>(`[data-step="${id}"]`);
  if (!li) throw new Error(`no step ${id}`);
  return li;
};
const advanced = (dlg: HTMLElement) => within(dlg).getByRole('button', { name: new RegExp(`^${strings['setup.advanced']}`) });

describe('tunnels setup: three steps', () => {
  it('puts the intro sentence in the drawer subtitle naming the computer (no redundant verdict card)', async () => {
    await renderPage(page);
    const dlg = await open();
    expect(within(dlg).getByText(named('setup.introWeb'))).toBeInTheDocument();
    expect(within(dlg).queryByRole('group', { name: strings['setup.verdict'] })).toBeNull();
  });

  it('has three steps in order and opens on the first one; only one is open', async () => {
    await renderPage(page);
    const dlg = await open();
    expect([...track(dlg).querySelectorAll('[data-step]')].map((x) => x.getAttribute('data-step'))).toEqual(['what', 'laptop', 'run']);
    expect(stepNow(dlg)).toBe('what');
    expect(within(dlg).getAllByRole('region')).toHaveLength(1);
    expect(step(dlg, 'laptop')).toHaveAttribute('data-state', 'later');
    expect(dlg.textContent).not.toMatch(/tunnel expose/);
  });

  it('Next goes on, a finished step is a row with its answer, and a press opens it again', async () => {
    await renderPage(page);
    const dlg = await open();
    await toStep(dlg, 'laptop');
    expect(step(dlg, 'what')).toHaveTextContent(strings['setup.expose']);
    await toStep(dlg, 'run');
    expect(step(dlg, 'laptop')).toHaveTextContent('Port 3000');
    expect(within(dlg).getAllByRole('region')).toHaveLength(1);
    expect(step(dlg, 'run').textContent).toMatch(/hoody --computer \S+ tunnel expose 3000/);
    expect(within(dlg).getByText(strings['setup.waiting'])).toBeInTheDocument();
    await userEvent.click(within(step(dlg, 'what')).getByRole('button'));
    expect(stepNow(dlg)).toBe('what');
  });

  it('one of the page\'s two ways answers the first step', async () => {
    await renderPage(page, { state: 'idle' });
    await userEvent.click(await screen.findByRole('button', { name: strings['way.pull.go'] }));
    const dlg = await screen.findByRole('dialog', { name: TITLE });
    expect(stepNow(dlg)).toBe('laptop');
    expect(step(dlg, 'what')).toHaveTextContent(strings['setup.pull']);
  });

  it('the place is said before it connects: the web address, or the port inside the computer', async () => {
    await renderPage(page);
    const dlg = await open();
    await toStep(dlg, 'laptop');
    await userEvent.click(advanced(dlg));
    await userEvent.type(await within(dlg).findByRole('textbox', { name: named('setup.computerPort') }), '8090');
    await toStep(dlg, 'run');
    expect(step(dlg, 'run').textContent).toMatch(/tunnel expose 3000 --port 8090/);
    expect(within(dlg).queryByText(strings['setup.address.later'])).toBeNull();
    await toStep(dlg, 'what');
    await userEvent.click(within(dlg).getByRole('radio', { name: new RegExp(strings['setup.pull']) }));
    await toStep(dlg, 'run');
    expect(await within(step(dlg, 'run')).findByText('127.0.0.1:8090')).toBeInTheDocument();
  });

  it('with a field to fix, the way to the command is off and says why', async () => {
    await renderPage(page);
    const dlg = await open();
    await toStep(dlg, 'laptop');
    const port = within(dlg).getByRole('textbox', { name: strings['setup.port'] });
    await userEvent.clear(port);
    await userEvent.type(port, '0');
    expect((await within(dlg).findAllByText(strings['setup.fixFirst'])).length).toBeGreaterThan(0);
    await userEvent.click(within(dlg).getByRole('button', { name: strings['setup.goRun'] }));
    expect(stepNow(dlg)).toBe('laptop');
    expect(step(dlg, 'run')).toHaveAttribute('data-state', 'later');
  });

  it('a database port warns under the Port field, which names the warning; no band stands alone', async () => {
    await renderPage(page);
    const dlg = await open();
    await toStep(dlg, 'laptop');
    const port = within(dlg).getByRole('textbox', { name: strings['setup.port'] });
    await userEvent.clear(port);
    await userEvent.type(port, '5432');
    const band = (await within(dlg).findByText(strings['setup.warn.risky'])).closest<HTMLElement>('[id]');
    expect(band).not.toBeNull();
    expect(port.getAttribute('aria-describedby') ?? '').toContain(band!.id);
    expect(band!.closest('[data-band-attach]')).not.toBeNull();
  });

  it('a risky port on the computer warns under the computer Port field, not the laptop one; both risky warn under both', async () => {
    await renderPage(page);
    const dlg = await open();
    await toStep(dlg, 'laptop');
    await userEvent.click(advanced(dlg));
    const computer = await within(dlg).findByRole('textbox', { name: named('setup.computerPort') });
    const laptop = within(dlg).getByRole('textbox', { name: strings['setup.port'] });
    await userEvent.type(computer, '8080');
    const describedBy = (field: HTMLElement) => (field.getAttribute('aria-describedby') ?? '').split(' ').map((id) => dlg.querySelector(`[id="${id}"]`)?.textContent ?? '').join(' ');
    await waitFor(() => expect(describedBy(computer)).toContain(strings['setup.warn.risky']));
    expect(describedBy(laptop)).not.toContain(strings['setup.warn.risky']);
    await userEvent.clear(laptop);
    await userEvent.type(laptop, '5432');
    await waitFor(() => expect(describedBy(laptop)).toContain(strings['setup.warn.risky']));
    expect(describedBy(computer)).toContain(strings['setup.warn.risky']);
  });

  it('the run step says where each tool runs: a command in a terminal, the SDK example saved as a program and run', async () => {
    await renderPage(page);
    const dlg = await open();
    await toStep(dlg, 'run');
    expect(step(dlg, 'run')).toHaveTextContent(strings['setup.run.why']);
    await userEvent.click(within(dlg).getByRole('radio', { name: strings['setup.tool.sdk'] }));
    await waitFor(() => expect(step(dlg, 'run')).not.toHaveTextContent(strings['setup.run.why']));
    expect(step(dlg, 'run').textContent).toMatch(/tunnel\.mjs and run it with node or bun/);
  });

  it('installing and "If it fails" are one closed line each inside the run step; the second ends with its FAQ link', async () => {
    await renderPage(page);
    const dlg = await open();
    await toStep(dlg, 'run');
    expect(within(step(dlg, 'run')).getByRole('button', { name: /^First time/ })).toHaveAttribute('aria-expanded', 'false');
    const why = within(step(dlg, 'run')).getByRole('button', { name: strings['setup.fails'] });
    expect(why).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(why);
    expect(await within(step(dlg, 'run')).findByRole('link', { name: strings['setup.fails.more'] })).toBeInTheDocument();
  });

  it('no step holds an FAQ link outside a Why or a band: the old loose links are gone', async () => {
    await renderPage(page);
    const dlg = await open();
    // The old loose links' words (their keys left with them): the page's own questions still hold the answers.
    const gone = [strings['setup.intro.more'], 'About the port on the computer', 'About the password box'];
    for (const id of ['what', 'laptop', 'run'] as const) {
      await toStep(dlg, id);
      if (id === 'laptop') await userEvent.click(advanced(dlg));
      for (const name of gone) expect(within(dlg).queryByRole('link', { name })).toBeNull();
    }
  });
});

describe('tunnels setup: the line under the command', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('turns to Connected by itself once the computer lists the tunnel; then who can open it can be changed', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await renderPage(page, { state: 'starts' });
    await userEvent.click(await screen.findByRole('button', { name: strings['way.expose.go'] }));
    const dlg = await screen.findByRole('dialog', { name: TITLE });
    await toStep(dlg, 'run');
    expect(within(dlg).getByText(strings['setup.waiting'])).toBeInTheDocument();
    expect(within(dlg).queryByRole('button', { name: strings['access.settings'] })).toBeNull();
    await act(async () => { vi.advanceTimersByTime(4_000); });
    expect(await within(dlg).findByText(strings['setup.connected'])).toBeInTheDocument();
    expect(within(dlg).getByRole('button', { name: strings['access.settings'] })).toBeInTheDocument();
    await userEvent.click(within(dlg).getByRole('button', { name: strings['setup.done'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('a tunnel that was there before never counts as this one', async () => {
    await renderPage(page);
    await screen.findByText('127.0.0.2:5432');
    const dlg = await open();
    await toStep(dlg, 'run');
    expect(within(dlg).getByText(strings['setup.waiting'])).toBeInTheDocument();
    expect(within(dlg).queryByText(strings['setup.connected'])).toBeNull();
  });
});
