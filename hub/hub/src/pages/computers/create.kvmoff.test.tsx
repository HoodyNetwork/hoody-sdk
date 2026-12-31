// Get a computer with "Virtual machine" on, answered "created" with virtual machines off: the drawer closes on the new
// computer and a warning says so, with where to turn them on. Asked for and on, or never asked for: no word of it.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Runner from './parts/runner';
import type * as Core from '@core';
import { toPlace } from './create.testkit';
import page from './page';
import inAccess from './parts/inside/access/strings.en.json';
import inSettings from './parts/inside/settings/strings.en.json';
import strings from './strings.en.json';

const st = vi.hoisted(() => ({
  browser: true,
  kvm: false,
  bodies: [] as Record<string, unknown>[],
  toasts: [] as { title: string; body?: unknown; tone?: string }[],
}));
// The browser, or the terminal (the drawer asks hostEnv().browserPage which of the two it is in).
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, hostEnv: () => { const h = core.hostEnv(); return st.browser ? h : { ...h, browserPage: false }; } };
});
vi.mock('@kit', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  showToast: (c: { title: string; body?: unknown; tone?: string }) => { st.toasts.push(c); return 'toast'; },
}));
vi.mock('./firstPick', () => ({ markPress: () => undefined, afterProof: () => Promise.resolve('chosen') }));
vi.mock('./parts/runner', async (orig) => {
  const real = await orig<typeof Runner>();
  const useRunner: typeof real.useRunner = (m, held) => {
    const r = real.useRunner(m, held);
    if (held?.lock !== 'computer.create') return r;
    return {
      ...r,
      held: undefined,
      hold: undefined,
      busy: false,
      outcome: undefined,
      run: (v: { body: Record<string, unknown> }) => { st.bodies.push(v.body); return Promise.resolve({ outcome: 'done', data: { key: undefined, kvm: st.kvm } }); },
    } as unknown as ReturnType<typeof real.useRunner>;
  };
  return { ...real, useRunner };
});

async function create(asked: boolean) {
  await renderPage(page, { path: '/computers' });
  await userEvent.click((await screen.findAllByRole('button', { name: strings['action.get'] }, { timeout: 8000 }))[0] as HTMLElement);
  const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 8000 });
  if (asked) {
    // The browser opens the choices with a button of their own, the terminal under More options.
    await userEvent.click(within(d).getByRole('button', { name: st.browser ? strings['create.changeAll'] : new RegExp(`^${strings['create.more']}`) }));
    await toPlace(d, strings['create.two.start']);
    await userEvent.click(await within(d).findByRole('switch', { name: strings['create.kvm'] }));
  }
  await userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
  await waitFor(() => expect(d).not.toBeInTheDocument());
}
const said = () => st.toasts.filter((x) => x.title === strings['create.kvmLeftOff']);

describe('Get a computer with virtual machines', () => {
  beforeEach(() => { st.browser = true; st.kvm = false; st.bodies = []; st.toasts = []; });

  it('asked for and off on the new computer: one warning, with where to turn them on', async () => {
    await create(true);
    expect(st.bodies[0]).toMatchObject({ kvm: true });
    expect(said()).toEqual([expect.objectContaining({ tone: 'warn', body: strings['create.kvmLeftOffBody'] })]);
    // The way it names is the page's own.
    for (const word of [strings['place.settings'], strings['feat.kvm'], inSettings.has]) expect(strings['create.kvmLeftOffBody']).toContain(word);
  }, 40000);

  it('the same in the terminal: its own way there, Overview and Features', async () => {
    st.browser = false;
    await create(true);
    expect(said()).toEqual([expect.objectContaining({ tone: 'warn', body: strings['create.kvmLeftOffBodyTerm'] })]);
    for (const k of ['tab.overview', 'feat.kvm', 'feat.title'] as const) expect(strings['create.kvmLeftOffBodyTerm']).toContain(strings[k]);
  }, 40000);

  it('the key that was not installed names its place too: Access, SSH in the browser, SSH access in the terminal', () => {
    for (const word of [strings['place.access'], inAccess['row.ssh']]) expect(strings['create.sshNotInstalledBody']).toContain(word);
    expect(strings['create.sshNotInstalledBodyTerm']).toContain(strings['ssh.title']);
  });

  it('asked for and on: nothing is said (control)', async () => {
    st.kvm = true;
    await create(true);
    expect(said()).toEqual([]);
  }, 40000);

  it('never asked for: nothing is said (control)', async () => {
    await create(false);
    expect(st.bodies[0]?.kvm).not.toBe(true);
    expect(said()).toEqual([]);
  }, 40000);
});
