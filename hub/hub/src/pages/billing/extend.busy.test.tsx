// Vitest: Extend rental while another extension of the same rental is being sent (core answers BUSY before anything
// leaves). The press sent nothing, so the dialog says so: no "may have gone through", no held quarter beside it, and
// no request.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetChanges } from '@core/changes';
import type * as ToastModule from '@kit/states/Toast';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as DataModule from './extend.data';
import { EXT_N12, extendSent, resetExtendFixture } from './fixtures';
import page from './page';
import ext from './parts/ExtendDialog.strings.en.json';

const ctl = vi.hoisted(() => ({ busy: false, runs: 0, gate: undefined as Promise<void> | undefined }));
vi.mock('./extend.data', async (orig) => {
  const m = await orig<typeof DataModule>();
  return {
    ...m,
    useExtendRental: () => {
      const r = m.useExtendRental();
      return { ...r, run: async (v: Parameters<typeof r.run>[0]) => {
        ctl.runs++;
        await ctl.gate;
        return ctl.busy ? { outcome: 'not_sent' as const, code: 'BUSY' } : r.run(v);
      } };
    },
  };
});
vi.mock('@kit/states/Toast', async (orig) => ({ ...(await orig<typeof ToastModule>()), showToast: () => 't' }));

const T = { timeout: 20000 };
const PATH = `/billing?view=wallet&extend=${EXT_N12}`;
const NAME = ext['ext.titleOf'].replace('{{server}}', 'Swift Otter');
beforeEach(() => {
  resetChanges();
  resetExtendFixture();
  Object.assign(ctl, { busy: false, runs: 0, gate: undefined });
});
afterEach(() => resetExtendFixture());

describe('Extend rental: another send of the rental is running', { timeout: 60_000 }, () => {
  it('a press refused as busy says nothing was sent, offers no Check again, and sends no request', async () => {
    await renderPage(page, { state: 'extend-funded', path: PATH });
    const d = await screen.findByRole('dialog', { name: NAME }, T);
    const g = await within(d).findByRole('radiogroup', undefined, T);
    await userEvent.click(within(g).getByRole('radio', { name: /^90 days/ }));
    ctl.busy = true;
    const b = await within(d).findByRole('button', { name: ext['ext.confirm'] }, T);
    await waitFor(() => expect(b.getAttribute('aria-disabled')).not.toBe('true'), T);
    await userEvent.click(b);
    await within(d).findByText(ext['ext.busy'], undefined, T);
    expect(within(d).queryByText(ext['ext.unknown'])).toBeNull();
    expect(within(d).queryByRole('button', { name: /Check again/ })).toBeNull();
    expect(extendSent).toHaveLength(0);
  });

  it('another view asked for while it is sending: the dialog stays until its answer', async () => {
    const { router } = await renderPage(page, { state: 'extend-funded', path: PATH });
    const d = await screen.findByRole('dialog', { name: NAME }, T);
    const b = await within(d).findByRole('button', { name: ext['ext.confirm'] }, T);
    await waitFor(() => expect(b.getAttribute('aria-disabled')).not.toBe('true'), T);
    let answer = () => {};
    ctl.gate = new Promise<void>((done) => { answer = done; });
    ctl.busy = true;
    await userEvent.click(b);
    await waitFor(() => expect(ctl.runs).toBe(1), T);
    await act(async () => { void router.navigate({ href: '/billing?view=documents' } as never); await new Promise((done) => setTimeout(done, 200)); });
    expect(screen.getByRole('dialog', { name: NAME })).toBeInTheDocument();
    await act(async () => { answer(); });
    // The answer is said in the dialog that asked, and from then on it can be left.
    await within(screen.getByRole('dialog', { name: NAME })).findByText(ext['ext.busy'], undefined, T);
    await act(async () => { await router.navigate({ href: '/billing?view=documents' } as never); });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: NAME })).toBeNull(), T);
  });
});
