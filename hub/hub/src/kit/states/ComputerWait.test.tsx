// A computer somebody waits for: what is shown and said at each step, what counts as long, and that nothing is promised too early.
// drawn: what is read out once per step, and where the keyboard goes when a form or its button leaves, exist only in the drawn box
import { act, cleanup, render, screen } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SR_ONLY } from '../controls/SrOnly';
import { ComputerWait, type ComputerWaitProps } from './ComputerWait';
import { lineOf, waitingOf, waitLine, waitPassed, type Waiting } from './waiting.pure';

const at = (step: Waiting['step'], more: Partial<Waiting> = {}): Waiting => ({ step, since: null, sentAt: null, ...more });
const shown = (p: Partial<ComputerWaitProps> & { wait: Waiting }) => <ComputerWait form="block" name="atlas" {...p} />;
const facts = { since: 1, sentAt: 2, served: false, current: false };

describe('the steps, from what core knows', () => {
  const working = { at: 'working', op: 'restart', elsewhere: false } as const;
  it('is at the first step until it was sent, and only then says since when it was sent', () => {
    for (const doing of ['looking', 'waiting', 'busy'] as const) expect(waitingOf({ ...working, doing }, facts)).toMatchObject({ step: 'reach', sentAt: null });
    expect(waitingOf({ ...working, doing: 'restarting' }, facts)).toMatchObject({ step: 'restart', sentAt: 2 });
  });
  it('an agent that is down does not mean that the programs start: the server says it, or the agent answers again', () => {
    expect(waitingOf({ ...working, doing: 'starting' }, facts)?.step).toBe('restart');
    expect(waitingOf({ ...working, doing: 'starting' }, { ...facts, served: true })?.step).toBe('programs');
    // "Check again" asks at once, before anything is known.
    expect(waitingOf({ ...working, doing: 'checking' }, facts)?.step).toBe('restart');
  });
  it('one that has not left yet can still be taken back: it is at the first step, and nobody is sent elsewhere', () => {
    expect(waitingOf({ ...working, doing: 'restarting' }, { ...facts, sentAt: null })).toMatchObject({ step: 'reach', sentAt: null });
    // Sent elsewhere: nobody here knows when, and it did leave.
    expect(waitingOf({ ...working, elsewhere: true, doing: 'restarting' }, { ...facts, since: null, sentAt: null })?.step).toBe('restart');
  });
  it('only what happened gets its tick', () => {
    expect(waitPassed(waitingOf({ at: 'ready', op: 'restart', n: 1 }, { ...facts, served: true })!)).toBe(3);
    // It could do by then what it was to be restarted for, and nothing was sent.
    expect(waitPassed(waitingOf({ at: 'ready', op: 'restart', n: 1 }, facts)!)).toBe(1);
    expect(waitPassed(waitingOf({ at: 'ready', op: 'restart', n: 1, current: true }, facts)!)).toBe(1);
    expect(waitingOf({ at: 'ready', op: 'restart', n: 1, current: true }, facts)?.current).toBe(false);
    expect(waitPassed(waitingOf({ at: 'slow' }, facts)!)).toBe(1);
    expect(waitPassed(waitingOf({ at: 'slow' }, { ...facts, served: true })!)).toBe(2);
  });
  it('when somebody else was at it and it stays silent, nobody says that it was not restarted', () => {
    const wait = waitingOf({ at: 'notSent', other: true }, facts)!;
    expect(wait).toMatchObject({ step: 'slow', passed: 0 });
    expect(waitLine(wait, null, null)).toBe('notSent');
    expect(waitingOf({ at: 'notSent' }, facts)?.step).toBe('notSent');
  });
  it('one that answers and only waits for its turn is not called silent', () => {
    const say = (key: string) => key, queue = 'something else goes first';
    const wait = { ...waitingOf({ ...working, doing: 'restarting' }, { ...facts, sentAt: null })!, queue };
    expect(wait.queued).toBe(true);
    expect([3, 20, 60].map((s) => lineOf(wait, s, null, false, say))).toEqual(['line.reach', queue, queue]);
    expect(waitingOf({ ...working, doing: 'waiting' }, { ...facts, sentAt: null })?.queued).toBeUndefined();
  });
  it('"You can cancel" only where one can', () => {
    const say = (key: string) => key;
    expect(lineOf(at('reach'), 70, null, false, say)).toBe('line.reach20');
    expect(lineOf(at('reach'), 70, null, true, say)).toBe('line.reach60');
  });
  it('a start has no steps of a restart, and before a press there is nothing', () => {
    expect(waitingOf({ at: 'slow' }, { ...facts, starts: true })).toMatchObject({ step: 'slow', starts: true });
    expect(waitingOf({ ...working, op: 'start', doing: 'starting' }, facts)).toMatchObject({ step: 'restart', starts: true });
    expect(waitLine({ ...at('restart'), starts: true }, 3, 3)).toBe('switchedOn');
    expect(waitingOf({ at: 'idle' }, facts)).toBeNull();
    expect(waitingOf({ at: 'old' }, facts)).toBeNull();
  });
  it('a long wait before the send does not make the restart a long one', () => {
    expect(waitLine(at('restart'), 90, 3)).toBe('usual');
    expect(waitLine(at('restart'), 90, 20)).toBe('restart20');
    expect(waitLine(at('restart'), 90, 60)).toBe('restart60');
    expect(waitLine(at('programs'), 90, 60)).toBe('restart20');
    expect(waitLine(at('reach'), 19, null)).toBe('reach');
    expect(waitLine(at('reach'), 60, null)).toBe('reach60');
  });
});

describe('on the screen', () => {
  beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });
  const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  const note = () => screen.getByRole('group').querySelector('p')!.firstElementChild!.textContent;

  it('counts the seconds, says each step once, and never reads the seconds out', async () => {
    const since = Date.now();
    const { rerender, container } = render(shown({ wait: at('reach', { since }) }));
    const said = screen.getByRole('status');
    await later(10);
    expect(said).toHaveTextContent(/^Waiting for atlas$/);
    await later(21_000);
    expect(container.textContent).toContain('21 s');
    expect(note()).toMatch(/Keep this page open/);
    expect(said).toHaveTextContent(/^Waiting for atlas$/);
    rerender(shown({ wait: at('restart', { since, sentAt: Date.now() }) }));
    await later(1_000);
    expect(said).toHaveTextContent(/^Restarting atlas$/);
    expect(note()).toBe('Usually under 20 seconds');
    await later(45_000);
    expect(container.textContent).toMatch(/1 min \d s/);
    expect(note()).toMatch(/go on working elsewhere/);
    rerender(shown({ wait: at('slow', { passed: 1 }) }));
    await later(10);
    expect(said).toHaveTextContent(/isn't back yet\. The restart may still be running/);
  });

  it('a restart sent elsewhere has no seconds', () => {
    const { container } = render(shown({ wait: at('restart') }));
    expect(container.textContent).not.toMatch(/\d+ s\b/);
  });

  it('when Cancel goes with the send, the keyboard stays in the box', async () => {
    const { rerender } = render(shown({ wait: at('reach'), action: <button type="button">Cancel</button> }));
    screen.getByRole('button', { name: 'Cancel' }).focus();
    rerender(shown({ wait: at('restart') }));
    await later(10);
    expect(screen.getByRole('group', { name: 'Restarting atlas' })).toHaveFocus();
  });

  it('pressing Cancel leaves the keyboard on what stands there then', async () => {
    const { rerender } = render(<div>{shown({ wait: at('reach', { since: Date.now() - 9_000 }), action: <button type="button">Cancel</button> })}</div>);
    screen.getByRole('button', { name: 'Cancel' }).focus();
    rerender(<div><section><button type="button">Restart</button></section></div>);
    await later(100);
    expect(screen.getByRole('button', { name: 'Restart' })).toHaveFocus();
  });

  it('pressing Cancel in a list keeps the keyboard in its own line, not at another computer that is waited for', async () => {
    const wait = (of: string) => shown({ form: 'line', name: of, wait: at('reach', { of, since: Date.now() - 9_000 }), action: <button type="button">Cancel {of}</button> });
    const { rerender } = render(<ul><li key="a">{wait('atlas')}</li><li key="e">{wait('ember')}</li></ul>);
    screen.getByRole('button', { name: 'Cancel ember' }).focus();
    rerender(<ul><li key="a">{wait('atlas')}</li><li key="e2"><a href="/x">ember</a><span data-act=""><button type="button">Restart</button></span></li></ul>);
    await later(100);
    expect(screen.getByRole('button', { name: 'Restart' })).toHaveFocus();
  });

  it.each(['reach', 'slow'] as const)('what the card has said (%s) is not said again by the row that takes its place, and each computer speaks for itself', async (step) => {
    const wait = (of: string) => at(step, { of, since: step === 'reach' ? 5 : null });
    const { rerender } = render(<div key="card">{shown({ wait: wait('atlas') })}</div>);
    await later(10);
    expect(screen.getByRole('status')).toHaveTextContent('atlas');
    rerender(<div key="row">{shown({ form: 'row', wait: wait('atlas') })}{shown({ form: 'row', name: 'ember', wait: wait('ember') })}</div>);
    await later(10);
    const [first, second] = screen.getAllByRole('status');
    expect(first).toBeEmptyDOMElement();
    expect(second).toHaveTextContent('ember');
  });

  it('the one line of a phone shows its sentence only when it ended badly', () => {
    const { rerender } = render(shown({ form: 'short', wait: at('restart') }));
    const hidden = () => screen.getByRole('group').querySelector('p')!.classList.contains(SR_ONLY);
    expect(hidden()).toBe(true);
    for (const step of ['notSent', 'slow', 'refused'] as const) {
      rerender(shown({ form: 'short', wait: at(step, { passed: 0 }) }));
      expect(hidden()).toBe(false);
    }
    rerender(shown({ form: 'short', wait: at('done', { current: true }) }));
    expect(hidden()).toBe(true);
  });

  it.each([['only moved up', 'e'], ['is drawn anew in its place', 'e2']])('when the line goes with its Cancel, the keyboard does not land on the next computer, which %s', async (_, key) => {
    const { rerender } = render(<><h1 data-hub-title="" tabIndex={-1}>Home</h1><ul><li key="a">{shown({ form: 'line', wait: at('reach', { of: 'atlas', since: Date.now() - 9_000 }), action: <button type="button">Cancel</button> })}</li><li key="e"><button type="button">Later</button></li></ul></>);
    screen.getByRole('button', { name: 'Cancel' }).focus();
    rerender(<><h1 data-hub-title="" tabIndex={-1}>Home</h1><ul><li key={key}><button type="button">Later</button></li></ul></>);
    await later(100);
    expect(screen.getByRole('heading', { name: 'Home' })).toHaveFocus();
  });

  it('in the one line of a phone a long name is cut and what happens is not; the whole name is read', () => {
    const name = 'customer-analytics-nightly-build-runner-eu-west';
    render(shown({ form: 'short', name, wait: at('restart') }));
    expect(screen.getByRole('group', { name: `Restarting ${name}` }).textContent).toMatch(/Restarting customer-analytics-ni…/);
  });

  it('a computer that was off is started, not restarted', () => {
    render(shown({ wait: at('restart', { starts: true }) }));
    expect(screen.getByRole('group', { name: 'Starting atlas' })).toBeVisible();
  });

  it('two ways out stand in one place together, which lays them side by side', () => {
    render(shown({ form: 'row', wait: at('slow', { passed: 1 }), action: <><button type="button">Check again</button><button type="button">Open Computers</button></> }));
    const [one, two] = screen.getAllByRole('button');
    expect(one!.parentElement).toBe(two!.parentElement);
    expect(one!.parentElement).toHaveAttribute('data-act');
  });

  it('does not take the keyboard from somebody who types', async () => {
    const { rerender } = render(<><input aria-label="Message" /></>);
    screen.getByRole('textbox').focus();
    rerender(<><input aria-label="Message" />{shown({ wait: at('restart', { since: Date.now() }) })}</>);
    await later(200);
    expect(screen.getByRole('textbox')).toHaveFocus();
  });

  it('tells when it has gone', async () => {
    const onLeft = vi.fn();
    const { rerender } = render(shown({ wait: at('done', { current: true }), onLeft }));
    expect(screen.getByRole('group', { name: 'atlas is up to date' })).toBeVisible();
    expect(onLeft).not.toHaveBeenCalled();
    rerender(shown({ wait: at('done', { current: true }), onLeft, leaving: true }));
    await later(1_000);
    expect(onLeft).toHaveBeenCalledTimes(1);
  });
});
