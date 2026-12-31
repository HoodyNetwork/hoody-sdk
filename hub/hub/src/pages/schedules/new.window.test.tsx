// Vitest: the New schedule window from the first letter to the saved schedule. The page's reads, saves and the AI's answer about the
// time are the test's own here; the calls they stand for are live-act.new.test.ts, readTime.test.ts and newTime.test.ts.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import type * as Data from './data';
import defaultFixtures from './fixtures';
import type { RawSchedules } from './logic';
import page from './page';
import { opsStore } from './parts/ops';
import { interpolate } from '@kit';
import strings from './strings.en.json';
import { EVERY_15, box, chip, createIn, expectWhen, fillCommand, isOn, newWindow, pickKind, pickWhen, whenChip } from './testNew';

const raw = (defaultFixtures.states.many!.schedules as { data: RawSchedules }).data;
type Save = Parameters<ReturnType<typeof Data.useSave>>[0];

const w = vi.hoisted(() => ({
  data: null as unknown,
  ver: 0,
  listeners: new Set<() => void>(),
  saves: [] as unknown[],
  answer: { outcome: 'done' } as { outcome: string; code?: string; hold?: string; made?: string },
  saveGate: null as Promise<void> | null,
  /** What the list holds after the save. */
  after: null as unknown,
  asked: [] as string[],
  time: '{"repeat":"daily","time":"08:00"}' as string | null,
  timeGate: null as Promise<void> | null,
}));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  const { useSyncExternalStore } = await import('react');
  return {
    ...real,
    useSchedules: () => {
      useSyncExternalStore((l: () => void) => { w.listeners.add(l); return () => { w.listeners.delete(l); }; }, () => w.ver);
      const data = w.data as RawSchedules;
      return { data, isPending: false, error: null, refetch: async () => { w.ver += 1; for (const l of w.listeners) l(); return { data: w.data }; } };
    },
    useSave: () => async (a: Save) => {
      w.saves.push(a);
      if (w.saveGate) await w.saveGate;
      if (w.after) w.data = w.after;
      return w.answer;
    },
    useReadTime: () => async (_model: string, words: string) => {
      w.asked.push(words);
      if (w.timeGate) await w.timeGate;
      return w.time;
    },
    holdSave: async () => 'h-1',
    settleSave: async () => true,
    dismissSave: async () => true,
  };
});

/** The list once the command is in it, next at 04:30 UTC. */
const NEXT = Date.UTC(2026, 9, 24, 4, 30);
const withRow = (command: string): RawSchedules => ({ ...raw, cron: { ...raw.cron, items: [...raw.cron.items, { user: 'user', id: 'n1', name: 'df', command, schedule: '*/15 * * * *', enabled: true, next_runs: [new Date(NEXT).toISOString()] }] } });
const hour = (at: number) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(at);

beforeEach(() => {
  opsStore.reset();
  Object.assign(w, { data: raw, saves: [], answer: { outcome: 'done' }, saveGate: null, after: null, asked: [], time: '{"repeat":"daily","time":"08:00"}', timeGate: null });
});
const open = () => renderPage(page, { path: '/schedules?edit=new' });

describe('New schedule: a command', () => {
  it('nothing is chosen by itself: Create waits and says for what, one thing after the other', async () => {
    await open();
    const d = await newWindow();
    await pickKind(d, 'command');
    expect(isOn(d)).toBe(false);
    expect(createIn(d)).toHaveAccessibleDescription(strings['nw.need.command']);
    await waitFor(() => expect(box(d, 'command')).toHaveFocus());
    await userEvent.type(box(d, 'command'), 'df -h');
    expect(createIn(d)).toHaveAccessibleDescription(strings['nw.need.when']);
    expect(isOn(d)).toBe(false);
    await pickWhen(d, EVERY_15);
    expect(isOn(d)).toBe(true);
    expect(w.asked, 'a command is never read by an AI').toEqual([]);
  });

  it('created: the window says what was saved and the next run the list knows, and never the form again', async () => {
    w.after = withRow('df -h');
    w.answer = { outcome: 'done', made: 'cron:user/n1' };
    const { router } = await open();
    const d = await fillCommand('df -h');
    await userEvent.click(createIn(d));
    const done = await screen.findByRole('dialog', { name: strings['nw.saved'] });
    expect(w.saves).toHaveLength(1);
    expect(w.saves[0]).toMatchObject({ row: null, command: 'df -h', schedule: '*/15 * * * *', name: 'df', runAs: 'user' });
    expect(within(done).getByText('df -h')).toBeInTheDocument();
    expect(within(done).getByText(EVERY_15)).toBeInTheDocument();
    await waitFor(() => expect(within(done).getByText(hour(NEXT))).toBeInTheDocument());
    expect(within(done).queryByRole('textbox')).toBeNull();
    expect(within(done).queryByRole('button', { name: strings['ed.create'] })).toBeNull();
    // The list: the row, open beside it.
    await userEvent.click(within(done).getByRole('button', { name: strings['nw.saved.show'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sel: 'cron:user/n1' }));
    expect(router.state.location.search).not.toHaveProperty('edit');
  });

  it('Done closes it without a question, and New schedule starts empty', async () => {
    await open();
    await userEvent.click(createIn(await fillCommand('df -h')));
    const done = await screen.findByRole('dialog', { name: strings['nw.saved'] });
    await userEvent.click(within(done).getByRole('button', { name: strings['toast.done'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText(kitStrings['drawer.discardAsk'])).toBeNull();
    await userEvent.click(screen.getAllByRole('button', { name: strings['action.new'] })[0]!);
    const d = await newWindow();
    expect(box(d, 'ai').value).toBe('');
    expect(screen.queryByText(strings['nw.saved'])).toBeNull();
  });

  it('while it is saved everything stands still; a second press sends nothing', async () => {
    let release!: () => void;
    w.saveGate = new Promise((r) => { release = r; });
    await open();
    const d = await fillCommand('df -h');
    await userEvent.click(createIn(d));
    const saving = await within(d).findByRole('button', { name: new RegExp(strings['u.working.save']) });
    expect(box(d, 'command')).toHaveAttribute('readonly');
    expect(whenChip(d)).toBeDisabled();
    await userEvent.click(saving);
    await act(async () => { release(); await w.saveGate; });
    await screen.findByRole('dialog', { name: strings['nw.saved'] });
    expect(w.saves).toHaveLength(1);
  });

  it('a save that failed keeps every word and says why; it can be sent again', async () => {
    w.answer = { outcome: 'failed', code: 'invalid' };
    await open();
    const d = await fillCommand('df -h');
    await userEvent.click(createIn(d));
    expect(await within(d).findByText(strings['no.invalid'])).toBeInTheDocument();
    expect(box(d, 'command').value).toBe('df -h');
    w.answer = { outcome: 'done' };
    await userEvent.click(within(d).getByRole('button', { name: strings['ed.createAgain'] }));
    await screen.findByRole('dialog', { name: strings['nw.saved'] });
  });

  it('an answer that got lost is never sent again: Check again finds it in the list, then the window says it is saved', async () => {
    w.answer = { outcome: 'pending', hold: 'h-1' };
    await open();
    const d = await fillCommand('df -h');
    await userEvent.click(createIn(d));
    await within(d).findByText(new RegExp(strings['ed.pendingDetail'].slice(0, 30)));
    expect(within(d).queryByRole('button', { name: strings['ed.create'] })).toBeNull();
    w.data = withRow('df -h');
    const checks = within(d).getAllByRole('button', { name: /Check again/ });
    await userEvent.click(checks.at(-1)!);
    await screen.findByRole('dialog', { name: strings['nw.saved'] });
    expect(w.saves).toHaveLength(1);
  });

  it('an answer that got lost, the window closed and opened again: it still offers Check again, and once found it says what was saved, never an empty form', async () => {
    w.answer = { outcome: 'pending', hold: 'h-1' };
    const { router } = await open();
    const first = await fillCommand('df -h');
    await userEvent.click(createIn(first));
    await within(first).findByText(new RegExp(strings['ed.pendingDetail'].slice(0, 30)));
    await act(async () => { router.history.push('/schedules'); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(async () => { router.history.push('/schedules?edit=new'); });
    const d = await newWindow();
    expect(d).not.toBe(first);
    expect(await within(d).findByText(new RegExp(strings['ed.pendingDetail'].slice(0, 30)))).toBeInTheDocument();
    // What everything waits for.
    expect(within(d).getByText(`df -h: ${EVERY_15}`)).toBeInTheDocument();
    expect(box(d, 'ai')).toHaveAttribute('readonly');
    w.data = withRow('df -h');
    await userEvent.click(within(d).getAllByRole('button', { name: /Check again/ }).at(-1)!);
    const done = await screen.findByRole('dialog', { name: strings['nw.saved'] });
    expect(within(done).getByText('df -h')).toBeInTheDocument();
    expect(within(done).getAllByText(EVERY_15).length).toBeGreaterThan(0);
    expect(within(done).queryByRole('textbox')).toBeNull();
    expect(within(done).queryByRole('button', { name: strings['ed.create'] })).toBeNull();
    expect(w.saves).toHaveLength(1);
    // The next opening is a new schedule's again.
    await userEvent.click(within(done).getByRole('button', { name: strings['toast.done'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(async () => { router.history.push('/schedules?edit=new'); });
    expect(box(await newWindow(), 'ai').value).toBe('');
  });

  it('closed and opened again while it is still sent: nothing can be written there, and what a Check again found is named as what was sent', async () => {
    let release!: () => void;
    w.saveGate = new Promise((r) => { release = r; });
    w.answer = { outcome: 'pending', hold: 'h-1' };
    const { router } = await open();
    await userEvent.click(createIn(await fillCommand('df -h')));
    await waitFor(() => expect(w.saves).toHaveLength(1));
    // Another page can't be opened now (the kit's window holds it), but the address of this one can lose its window. Not a second
    // open(): that starts core anew, and a new start drops every held save.
    await act(async () => { router.history.push('/schedules'); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(async () => { router.history.push('/schedules?edit=new'); });
    const d = await newWindow();
    expect(box(d, 'ai')).toHaveAttribute('readonly');
    await act(async () => { release(); await w.saveGate; });
    await within(d).findByText(new RegExp(strings['ed.pendingDetail'].slice(0, 30)));
    w.data = withRow('df -h');
    await userEvent.click(within(d).getAllByRole('button', { name: /Check again/ }).at(-1)!);
    const done = await screen.findByRole('dialog', { name: strings['nw.saved'] });
    expect(within(done).getByText('df -h')).toBeInTheDocument();
    expect(w.saves).toHaveLength(1);
  });

  it('a press refused because an older save is held: the window opened again never names the refused command as the held one', async () => {
    w.answer = { outcome: 'not_sent', code: 'READ_BACK_FIRST', hold: 'h-0' };
    const { router } = await open();
    const first = await fillCommand('uptime');
    await userEvent.click(createIn(first));
    await within(first).findByText(strings['ed.earlierNew']);
    await act(async () => { router.history.push('/schedules'); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(async () => { router.history.push('/schedules?edit=new'); });
    const d = await newWindow();
    expect(await within(d).findByText(strings['ed.earlierNew'])).toBeInTheDocument();
    expect(within(d).queryByText(/uptime/)).toBeNull();
    expect(w.saves).toHaveLength(1);
  });

  it('a save that ends after its window closed never opens in the next one', async () => {
    let release!: () => void;
    w.saveGate = new Promise((r) => { release = r; });
    const { router } = await open();
    await userEvent.click(createIn(await fillCommand('df -h')));
    await waitFor(() => expect(w.saves).toHaveLength(1));
    await act(async () => { router.history.push('/schedules'); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(async () => { router.history.push('/schedules?edit=new'); });
    const d = await newWindow();
    await act(async () => { release(); await w.saveGate; });
    expect(await newWindow()).toBe(d);
    expect(screen.queryByText(strings['nw.saved'])).toBeNull();
  });

  it('a rule that can never run says which part is wrong, at its field, and Create stays off', async () => {
    await open();
    const d = await newWindow();
    await pickKind(d, 'command');
    await userEvent.type(box(d, 'command'), 'df -h');
    await pickWhen(d, strings['nw.k.custom']);
    const rule = await screen.findByRole('textbox', { name: new RegExp(`^${strings['e.expr']}`) });
    await userEvent.type(rule, '0 24 * * *');
    expect(await screen.findAllByText('Hour must be 0 to 23.')).not.toHaveLength(0);
    expect(rule).toHaveAttribute('aria-invalid', 'true');
    expect(isOn(d)).toBe(false);
  });

  it('its name and account are behind More options and go along with it', async () => {
    await open();
    const d = await fillCommand('df -h');
    await userEvent.click(within(d).getByRole('button', { name: strings['nw.more'] }));
    await userEvent.type(within(d).getByRole('textbox', { name: strings['e.name'] }), 'disk');
    await userEvent.click(within(d).getByRole('radio', { name: strings['ed.runAsRoot'] }));
    await userEvent.click(createIn(d));
    const done = await screen.findByRole('dialog', { name: strings['nw.saved'] });
    expect(w.saves[0]).toMatchObject({ name: 'disk', runAs: 'root' });
    expect(within(done).getByText('disk')).toBeInTheDocument();
  });
});

describe('New schedule: a web address', () => {
  it('is created here: its address, how it is sent, and a rule with seconds', async () => {
    await open();
    const d = await newWindow();
    await pickKind(d, 'web');
    await userEvent.type(box(d, 'web'), 'https://example.com/health');
    await pickWhen(d, EVERY_15);
    await userEvent.click(createIn(d));
    await screen.findByRole('dialog', { name: strings['nw.saved'] });
    expect(w.saves[0]).toMatchObject({ row: null, schedule: '0 */15 * * * *', web: { url: 'https://example.com/health', post: false, body: '' } });
  });

  it('one that is none says so at once at its field; one still being typed is only waited for', async () => {
    await open();
    const d = await newWindow();
    await pickKind(d, 'web');
    await userEvent.type(box(d, 'web'), 'http');
    expect(within(d).queryByText(strings['nw.bad.web'])).toBeNull();
    expect(createIn(d)).toHaveAccessibleDescription(strings['nw.need.web']);
    await userEvent.clear(box(d, 'web'));
    await userEvent.type(box(d, 'web'), 'example.com');
    expect(within(d).getAllByText(strings['nw.bad.web'])).toHaveLength(1);
    expect(box(d, 'web')).toHaveAttribute('aria-invalid', 'true');
    expect(isOn(d)).toBe(false);
  });
});

describe('New schedule: the time in the words of an AI task', () => {
  const TASK = 'Every morning at 8, check my backups';
  const type = async (d: HTMLElement, text: string) => { await userEvent.click(box(d, 'ai')); await userEvent.paste(text); };
  const read = (d: HTMLElement) => waitFor(() => expectWhen(d, 'Every day', '08:00'), { timeout: 5000 });

  it('the chosen AI reads it once, after a pause: the chip, the first run and the line under the box say it', async () => {
    let release!: () => void;
    w.timeGate = new Promise((r) => { release = r; });
    await open();
    const d = await newWindow();
    await type(d, TASK);
    // From the first letter on the window says that it reads, and Create waits.
    expect(whenChip(d)).toHaveTextContent(strings['nw.when.reading']);
    expect(isOn(d)).toBe(false);
    expect(createIn(d)).toHaveAccessibleDescription(strings['nw.need.reading']);
    await waitFor(() => expect(w.asked).toEqual([TASK]), { timeout: 5000 });
    await act(async () => { release(); await w.timeGate; });
    await read(d);
    // Where the time came from, or, where the person's clock and the computer's differ, what that does to it.
    expect(within(d).getByText(/^(Taken from your words\.|On the clock of atlas|Your clocks change on)/)).toBeInTheDocument();
    // The first run, beside the field that says the same.
    expect(d.querySelector('[aria-live="polite"]')).toHaveTextContent('08:00');
    expect(isOn(d)).toBe(true);
    expect(w.asked).toHaveLength(1);
  });

  it.each([['no time in the words', '{"repeat":"none"}', 'nw.when.nothing'], ['an answer of another shape', 'At eight, I guess', 'nw.when.bad'], ['no answer', null, 'nw.when.bad']] as const)('%s: nothing is guessed, the person chooses', async (_n, answer, line) => {
    w.time = answer;
    await open();
    const d = await newWindow();
    await type(d, TASK);
    expect(await within(d).findByText(strings[line], undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(whenChip(d)).toHaveTextContent(strings['nw.when.none']);
    expect(isOn(d)).toBe(false);
    await pickWhen(d, EVERY_15);
    expect(isOn(d)).toBe(true);
  });

  it('a letter typed and taken away again leaves the time that was read, asks nothing anew, and Create stays open', async () => {
    await open();
    const d = await newWindow();
    await type(d, TASK);
    await read(d);
    await userEvent.type(box(d, 'ai'), 'x');
    expect(whenChip(d)).toHaveTextContent(strings['nw.when.reading']);
    expect(isOn(d)).toBe(false);
    await userEvent.type(box(d, 'ai'), '{Backspace}');
    expect(box(d, 'ai').value).toBe(TASK);
    expectWhen(d, 'Every day', '08:00');
    expect(isOn(d)).toBe(true);
    expect(w.asked).toEqual([TASK]);
  });

  it('a time set by hand stays, whatever is written after it', async () => {
    await open();
    const d = await newWindow();
    await pickWhen(d, EVERY_15);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await type(d, TASK);
      // Longer than the pause before the words would be read.
      await act(async () => { await vi.advanceTimersByTimeAsync(1300); });
    } finally {
      vi.useRealTimers();
    }
    expect(w.asked).toEqual([]);
    expect(whenChip(d)).toHaveTextContent(EVERY_15);
  });

  it('the disk example names the computer that will run the schedule', async () => {
    await open();
    const d = await newWindow();
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(strings['nw.ex.disk']) }));
    expect(box(d, 'ai').value).toBe(interpolate(strings['nw.ex.disk.t'], { name: 'atlas' }));
  });

  it('an example fills the words and the time without asking, and the examples go', async () => {
    await open();
    const d = await newWindow();
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(strings['nw.ex.backups']) }));
    expect(box(d, 'ai').value).toBe(strings['nw.ex.backups.t']);
    expectWhen(d, 'Every day', '08:00');
    expect(within(d).queryByText(strings['nw.ex'])).toBeNull();
    expect(isOn(d)).toBe(true);
    expect(w.asked).toEqual([]);
  });

  it('an example whose words were changed and could not be read says so, and keeps the time it came with', async () => {
    w.time = null;
    await open();
    const d = await newWindow();
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(strings['nw.ex.backups']) }));
    await userEvent.type(box(d, 'ai'), ' and my logs');
    expect(await within(d).findByText(strings['nw.when.bad'], undefined, { timeout: 5000 })).toBeInTheDocument();
    expectWhen(d, 'Every day', '08:00');
    expect(isOn(d)).toBe(true);
  });

  it('the AI chip opens the AIs; Hoody Free is the one until another is taken', async () => {
    await open();
    const d = await newWindow();
    expect(chip(d, strings['nw.ai'])).toHaveTextContent('Hoody Free');
    await userEvent.click(chip(d, strings['nw.ai']));
    expect(await screen.findByRole('dialog', { name: strings['nw.ai'] })).toBeInTheDocument();
  });
});

describe('New schedule: another kind is looked at', () => {
  it('the words of an AI task stay, and are never dropped without a question while an empty command is in front', async () => {
    await open();
    const d = await newWindow();
    await userEvent.click(box(d, 'ai'));
    await userEvent.paste('Check my backups');
    await pickKind(d, 'command');
    expect(box(d, 'command').value).toBe('');
    await pickKind(d, 'ai');
    expect(box(d, 'ai').value).toBe('Check my backups');
    await pickKind(d, 'command');
    await waitFor(() => expect(box(d, 'command')).toHaveFocus());
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByText(kitStrings['drawer.discardAsk'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: kitStrings['drawer.keepEditing'] }));
    await waitFor(() => expect(screen.queryByText(kitStrings['drawer.discardAsk'])).toBeNull());
    await pickKind(await newWindow(), 'ai');
    expect(box(await newWindow(), 'ai').value).toBe('Check my backups');
    expect(w.saves).toEqual([]);
  });
});

describe('New schedule: a script', () => {
  it('says plainly that its time is inside the script, and goes to Scripts', async () => {
    const { router } = await open();
    const d = await newWindow();
    await pickKind(d, 'script');
    expect(within(d).getByText(strings['nw.scr'])).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: strings['ed.create'] })).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: strings['nw.scr.go'] }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/scripts'));
  });
});
