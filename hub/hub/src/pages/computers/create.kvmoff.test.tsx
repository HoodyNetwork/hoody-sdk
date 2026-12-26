// Get a computer with "Virtual machine" on, answered "created" with virtual machines off: the drawer closes on the new
// computer and a warning says so, with where to turn them on. Asked for and on, or never asked for: no word of it.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Runner from './parts/runner';
import page from './page';
import strings from './strings.en.json';

const st = vi.hoisted(() => ({
  kvm: false,
  bodies: [] as Record<string, unknown>[],
  toasts: [] as { title: string; body?: unknown; tone?: string }[],
}));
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

const dialog = () => screen.queryByRole('dialog', { name: strings['create.title'] });
async function create(asked: boolean) {
  await renderPage(page, { path: '/computers' });
  await userEvent.click((await screen.findAllByRole('button', { name: strings['action.get'] }, { timeout: 8000 }))[0] as HTMLElement);
  const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 8000 });
  if (asked) {
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(`^${strings['create.more']}`) }));
    await userEvent.click(await within(d).findByRole('switch', { name: strings['create.kvm'] }));
  }
  await userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
  await waitFor(() => expect(dialog()).toBeNull());
}
const said = () => st.toasts.filter((x) => x.title === strings['create.kvmLeftOff']);

describe('Get a computer with virtual machines', () => {
  beforeEach(() => { st.kvm = false; st.bodies = []; st.toasts = []; });

  it('asked for and off on the new computer: one warning, with where to turn them on', async () => {
    await create(true);
    expect(st.bodies[0]).toMatchObject({ kvm: true });
    expect(said()).toEqual([expect.objectContaining({ tone: 'warn', body: strings['create.kvmLeftOffBody'] })]);
    // The way it names is the page's own.
    for (const k of ['tab.overview', 'feat.kvm', 'feat.title'] as const) expect(strings['create.kvmLeftOffBody']).toContain(strings[k]);
  }, 40000);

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
