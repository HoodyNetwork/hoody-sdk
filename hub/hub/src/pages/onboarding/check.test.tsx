// Vitest: the onboarding page for an account in the free-server check (core setup kinds checkWaiting … checkRefused).
// The status line is the state's own line (the words Home uses), the way out is Home, and a step is never claimed as
// done or under way while the check waits on the person (invited, the phone step, refused): the server step is stuck.
// Not invited, a pass and a review ask nothing of the person: the server step is still to come.
import { renderPage, screen } from '@app/testing';
import { describe, expect, it } from 'vitest';
import type { SetupState } from '@core';
import { stageOf, stepsOf, stoppedStep, waits, type Reads } from './logic';
import page from './page';
import strings from './strings.en.json';

const reads = (over: Partial<Reads>): Reads => ({ rows: [], whole: true, setup: undefined, ...over });
const setup = (s: Record<string, unknown>) => s as unknown as SetupState;

describe('onboarding: the free-server check', () => {
  it.each([
    [{ kind: 'checkWaiting' }, 'checkWaiting', ['done', 'next', 'next', 'next']],
    [{ kind: 'checkRequired', ahead: false }, 'checkRequired', ['done', 'stuck', 'next', 'next']],
    [{ kind: 'checkRequired', ahead: true }, 'checkAhead', ['done', 'stuck', 'next', 'next']],
    [{ kind: 'checkPhone' }, 'checkPhone', ['done', 'stuck', 'next', 'next']],
    [{ kind: 'checkPassed' }, 'checkPassed', ['done', 'next', 'next', 'next']],
    [{ kind: 'checkReview' }, 'checkReview', ['done', 'next', 'next', 'next']],
    [{ kind: 'checkRefused', refusedMessage: 'x' }, 'checkRefused', ['done', 'stuck', 'next', 'next']],
  ] as const)('%o: blocked on %s, its line, its steps, a cross only when refused, no polling', (s, why, steps) => {
    const stage = stageOf(reads({ setup: setup(s) }));
    expect(stage).toEqual({ kind: 'blocked', why });
    expect(strings[`now.blocked.${why}`]).toBeTruthy();
    expect(stepsOf(stage).map((x) => x.state)).toEqual(steps);
    expect(stoppedStep(stage)).toBe(why === 'checkRefused' ? 'server' : undefined);
    expect(waits(stage)).toBe(false);
  });

  it('the lines are the states\' own words', () => {
    expect(strings['now.blocked.checkRequired']).toBe('Free servers are available. Complete a short check to join the list for one.');
    expect(strings['now.blocked.checkPassed']).toBe('You’re on the list for a free server. There’s nothing else to do.');
    expect(strings['now.blocked.checkReview']).toBe('The team will post the result here in the Hub. You can close this tab.');
  });

  it.each([
    ['checkRequired', 'go.check'],
    ['checkPassed', 'plans.go'],
  ] as const)('rendered, %s: its line, and Plans as the way out', async (state, actionKey) => {
    await renderPage(page, { state, realm: 'all' });
    expect(await screen.findByText(strings[`now.blocked.${state}`], undefined, { timeout: 15000 })).toBeInTheDocument();
    const out = screen.getAllByRole('link', { name: strings[actionKey] });
    expect(out.length).toBeGreaterThan(0);
    expect(out[0]!.getAttribute('href')).toBe('#/plans');
  }, 30000);
});
