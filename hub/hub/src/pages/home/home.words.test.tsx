// Vitest: Home claims no progress it did not read. The setup panel lists what setup does without marking any stage
// done or in progress, and the strings file holds no word that nothing draws.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

// The setup panel's 'provisioning', forced as home.states.test does (no fixture read answers it today).
const forced = vi.hoisted(() => ({ provisioning: false, startHidden: false }));
vi.mock('./parts/start', async (orig) => {
  const start = await orig<Record<string, unknown>>();
  const real = start.startHidden as (prefs: unknown) => boolean;
  return { ...start, startHidden: (prefs: unknown) => forced.startHidden || real(prefs) };
});
vi.mock('@core', async (orig) => {
  const core = await orig<Record<string, unknown>>();
  const real = core.useSetupState as (o?: { enabled?: boolean }) => { data?: unknown };
  return { ...core, useSetupState: (o?: { enabled?: boolean }) => { const r = real(o); return forced.provisioning && r.data ? { ...r, data: { kind: 'provisioning' } } : r; } };
});
vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, usePageLink: (id: string) => ({ kind: 'hub', href: `/${id}` }) };
});
afterEach(() => {
  forced.provisioning = false;
  forced.startHidden = false;
});

describe('home: the setup panel', () => {
  // With the Start here card over it the panel draws no steps of its own (setup-waiting.test.tsx).
  it('shows the arrival milestones without claiming progress it did not read', async () => {
    forced.provisioning = true;
    forced.startHidden = true;
    await renderPage(page, { state: 'provisioning', realm: 'all' });
    await screen.findByText(strings['setup.provisioning.title']);
    const list = screen.getByRole('list', { name: /setup steps/i });
    const items = within(list).getAllByRole('listitem');
    expect(items.map((li) => li.getAttribute('data-state'))).toEqual(['done', 'now', 'next', 'next']);
    expect(screen.queryByRole('progressbar')).toBeNull();
    const words = strings as Record<string, string>;
    for (const gone of ['setup.step.done', 'setup.step.now', 'setup.step.next', 'setup.step.stuck']) expect(words[gone], gone).toBeUndefined();
  });
});

describe('home: strings', () => {
  it('holds no key that nothing draws', () => {
    const words = strings as Record<string, string>;
    const gone = ['context.label', 'context.none', 'action.retryNow', 'action.openLastAgent', 'action.viewAll', 'action.viewAllOf', 'pick.state.running', 'pick.state.stopped', 'widget.loading', 'context.realm', 'context.computer', 'context.server', 'widget.refreshing', 'widget.count', 'steps.allDone', 'steps.title', 'steps.key', 'steps.try', 'steps.hide'];
    for (const key of gone) expect(words[key], key).toBeUndefined();
  });
});
