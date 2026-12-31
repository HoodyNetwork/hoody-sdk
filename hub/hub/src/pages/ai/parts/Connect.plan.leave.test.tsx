// Leaving an account's sign-in in the middle: the sequence is core's one job, not the drawer's. Back and the key leave it
// running, the drawer opened again stands where it is, and choosing the account a second time starts nothing twice. (The
// account's own rows on the Models page close the terminal they were opening: Claude.signin.test.tsx.)
import { render, screen, userEvent, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plan, type providers } from '@core';
import { resetAttempts } from '@core/attempts';
import { boot } from '@core/test/env';
import type { Api } from '../api';
import { claudeOf, COMMANDS } from '../logic';
import strings from '../strings.en.json';
import { ConnectDrawer } from './Connect';
import { AiProvider, type AiCtx } from './ctx';

type Settled = providers.Settled<unknown>;
const ok = (body: unknown = {}): Settled => ({ ok: true, body });
const err = (): Settled => ({ ok: false, err: { kind: 'failed', code: 'unexpected', status: 500, retryAfter: null, details: {} } });
const CAT = { byId: { anthropic: { id: 'anthropic', label: 'Anthropic', custom: false } } };
const ON = { computer: { id: 'c1', name: 'atlas' }, target: { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } } };
const SIGNED_OUT = claudeOf(
  ok({ status: 'ok', report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: 'logged_out', enabled: true, startable: false, setup_user: 'ada', install_hint: COMMANDS.install, login_hint: COMMANDS.login }] } }),
  null,
);
const s = (k: keyof typeof strings) => strings[k];
const job = () => plan.planJob({ target: ON.target as never, realm: 'global' }, 'claude');

function drawer() {
  const api = new Proxy({} as Api, { get: () => () => Promise.resolve(err()) });
  const env = { sleep: () => Promise.resolve(), now: () => 0, hidden: () => false, visible: () => Promise.resolve(), newKey: () => 'idem-1', digest: () => Promise.resolve('fp-1'), alive: () => true };
  const m = { cat: CAT, caps: {}, accounts: [], ...ON, realm: 'global', realmIds: [], acpDefaultCap: true, bundle: { snap: null, at: 0, err: null }, loads: { catalogue: 'ok', claude: 'ok' }, claude: SIGNED_OUT };
  return render(
    <AiProvider value={{ m, api, env, reload: () => undefined, connect: () => undefined, goto: vi.fn() } as unknown as AiCtx}>
      <ConnectDrawer target={{ providerId: 'anthropic' }} onClose={vi.fn()} />
    </AiProvider>,
  );
}
const keyRadio = (d: HTMLElement) => within(d).getByRole('radio', { name: new RegExp(`^${s('connect.apikey')}`) });
const planRadio = (d: HTMLElement) => within(d).getByRole('radio', { name: new RegExp(`^${s('connect.plan')}`) });
const back = (d: HTMLElement) => userEvent.click(within(d).getByRole('button', { name: s('connect.back') }));

/** The job as core made it: only core can end it (endPlanJobs), a view's PlanJob does not name `end`. */
type Made = ReturnType<typeof plan.createPlanJob>;
/** The job stands at the page to open; its own calls are core's tests' matter. */
function waiting() {
  const view: plan.PlanView = { at: 'link', doing: null, url: 'https://claude.com/made-up', code: 'open', note: null, why: null, term: null, doneAt: 0 };
  vi.spyOn(job(), 'view').mockReturnValue(view);
  return { start: vi.spyOn(job(), 'start').mockImplementation(() => undefined), end: vi.spyOn(job() as Made, 'end') };
}

beforeEach(() => boot());
afterEach(() => { vi.restoreAllMocks(); resetAttempts(); plan.endPlanJobs(); });

describe('an account\'s sign-in left in the middle', () => {
  it('the drawer opened again stands at the step, without the question', async () => {
    const { start } = waiting();
    drawer();
    const d = await screen.findByRole('dialog');
    expect(within(d).queryByRole('radiogroup')).toBeNull();
    expect(within(d).getByRole('link', { name: /Claude/ })).toHaveAttribute('href', 'https://claude.com/made-up');
    expect(start).not.toHaveBeenCalled();
  });

  it('Back and "Use an API key" leave it running', async () => {
    const { end } = waiting();
    drawer();
    const d = await screen.findByRole('dialog');
    await back(d);
    await userEvent.click(keyRadio(d));
    expect(await within(d).findByLabelText(/Anthropic API key/)).toBeInTheDocument();
    expect(end).not.toHaveBeenCalled();
    await back(d);
    await userEvent.click(planRadio(d));
    expect(within(d).getByRole('link', { name: /Claude/ })).toHaveAttribute('href', 'https://claude.com/made-up');
  });

  it('the drawer closed leaves it running', async () => {
    const { end } = waiting();
    const r = drawer();
    await screen.findByRole('dialog');
    r.unmount();
    expect(end).not.toHaveBeenCalled();
  });

  it('chosen twice before anything answered: one sequence', async () => {
    const start = vi.spyOn(job(), 'start');
    drawer();
    const d = await screen.findByRole('dialog');
    await userEvent.click(planRadio(d));
    expect(start).toHaveBeenCalledTimes(1);
    const at = job().view();
    expect(at.at).not.toBe('idle');
    await back(d);
    await userEvent.click(planRadio(d));
    expect(job()).toBe(plan.planJob({ target: ON.target as never, realm: 'global' }, 'claude'));
    expect(job().view().at).not.toBe('idle');
  });
});
