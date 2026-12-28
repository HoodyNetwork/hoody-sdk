// Vitest: Home says only what it read. A computer still being made is "Starting" (never "Stopped", never one that
// "needs a look"), each state has its own word on the context line, the setup age line claims no start time, and the
// two bare empty states say what to do next.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import { rowOf } from './data';
import { contextState, homeState, startShownFor, welcomeOpenAction } from './logic';
import page from './page';
import strings from './strings.en.json';
import './testWaits';
import { tourOpened } from './view';

vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, usePageLink: (id: string) => ({ kind: 'hub', href: `/${id}` }) };
});

describe('home: the shown computer\'s state', () => {
  it('a computer being made is starting, as the Computers page says; other statuses keep their bucket', () => {
    for (const s of ['creating', 'claiming', 'copying', 'provisioning', 'pending', 'starting', 'restarting']) expect(homeState(s), s).toBe('starting');
    expect(homeState('running')).toBe('running');
    expect(homeState('stopped')).toBe('stopped');
    expect(homeState('failed')).toBe('attention');
    expect(homeState(undefined)).toBe('attention');
  });

  it('each state has its own word and dot; only a stopped computer is called stopped', () => {
    expect(contextState('running')).toEqual({ key: 'context.running', tone: 'ok' });
    expect(contextState('stopped')).toEqual({ key: 'context.stopped', tone: 'neutral' });
    expect(contextState('starting')).toEqual({ key: 'context.starting', tone: 'info' });
    expect(contextState('attention')).toEqual({ key: 'context.attention', tone: 'warn' });
    expect(strings['context.starting']).toBe('Starting');
    expect(strings['context.attention']).toBe('Needs a look');
  });

  it('paused, failed, gone and reinstalled keep the Computers page\'s own word and tone (the card shows the real state)', () => {
    expect(contextState('paused')).toEqual({ key: 'context.paused', tone: 'neutral' });
    expect(contextState('failed')).toEqual({ key: 'context.failed', tone: 'danger' });
    expect(contextState('gone')).toEqual({ key: 'context.gone', tone: 'neutral' });
    expect(contextState('reinstalled')).toEqual({ key: 'context.reinstalled', tone: 'neutral' });
    expect([strings['context.paused'], strings['context.failed'], strings['context.gone'], strings['context.reinstalled']]).toEqual(['Paused', 'Failed', 'Gone', 'Server reinstalled']);
  });

  it('the Welcome\'s Open is the primary unless Start or Resume or Customize holds it', () => {
    const running = { displayState: 'running' as const };
    const base = { mode: 'ready' as const, emptyDashboard: false, startShown: false };
    expect(welcomeOpenAction({ ...base, computer: running })).toBe('primary');
    // Every card hidden: Customize is the way back, Open steps down.
    expect(welcomeOpenAction({ ...base, computer: running, emptyDashboard: true })).toBe('secondary');
    // The Your computer card shows its primary Start or Resume: Open steps down.
    expect(welcomeOpenAction({ ...base, computer: { displayState: 'stopped' }, startShown: true })).toBe('secondary');
    // No Start or Resume on the screen (failed, starting, gone, reinstalled, attention, or the card hidden): Open leads.
    for (const st of ['stopped', 'paused', 'failed', 'starting', 'gone', 'reinstalled', 'attention'] as const)
      expect(welcomeOpenAction({ ...base, computer: { displayState: st } }), st).toBe('primary');
    // No shown computer, or a state whose own panel holds the action.
    expect(welcomeOpenAction(base)).toBe('none');
    for (const mode of ['pick-one', 'empty-realm', 'setup', 'shared-empty'] as const) expect(welcomeOpenAction({ ...base, mode, computer: running }), mode).toBe('none');
  });

  it('Start or Resume shows only on a shown Your computer card for a stopped or paused computer', () => {
    for (const st of ['stopped', 'paused'] as const) {
      expect(startShownFor({ widgetShown: true, computer: { displayState: st } }), st).toBe(true);
      expect(startShownFor({ widgetShown: false, computer: { displayState: st } }), `${st} hidden`).toBe(false);
    }
    for (const st of ['running', 'failed', 'starting', 'gone', 'reinstalled', 'attention'] as const) expect(startShownFor({ widgetShown: true, computer: { displayState: st } }), st).toBe(false);
    expect(startShownFor({ widgetShown: true })).toBe(false);
  });

  it('a computer being made asks for no look', () => {
    const row = (status: string) => rowOf({ id: 'a'.repeat(24), name: 'atlas', status });
    for (const s of ['claiming', 'creating', 'starting', 'running', 'stopped', 'paused']) expect(row(s)?.needsLook, s).toBe(false);
    for (const s of ['failed', 'deleting', 'host_reinstalled', 'mystery']) expect(row(s)?.needsLook, s).toBe(true);
  });

  it('the context line of a computer being made says Starting, and Needs you does not name it', async () => {
    // The first visit hands over to the tour (tour.test.tsx), which this router does not have: this is Home after it.
    tourOpened.now = true;
    await renderPage(page, { state: 'firstMaking', realm: 'all' });
    await waitFor(() => expect(screen.getAllByText(strings['context.starting']).length).toBeGreaterThan(0));
    expect(screen.queryByText(strings['context.stopped'])).toBeNull();
    expect(screen.queryByText(strings['needs.computer'].replace('{{name}}', 'atlas'))).toBeNull();
  });
});

describe('home: words that claim only what was read', () => {
  it('the setup age line says how long this page has been checking, never when setup started', () => {
    expect(strings['setup.provisioning.elapsed']).toBe('Checking for {{time}}');
    expect(strings['setup.provisioning.justNow']).not.toMatch(/Started/);
  });

  it('the empty states say what to do next', () => {
    expect(strings['shared.emptyBody']).toMatch(/owner/);
    expect(strings['widget.empty']).toBe('Every card is hidden');
    expect(strings['widget.emptyBody']).toMatch(/Customize/);
  });
});
