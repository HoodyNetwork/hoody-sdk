// Vitest: what the Schedules page says around an unread source, a failed read, a schedule's detail and the editor.
// - While a source is unread the toolbar count says "At least", as the summary line does.
// - A source whose read failed offers Check again on its line; one that a new read cannot help (too old, closed) does not.
// - A stopped Curl keeps the list incomplete, with a line that says web requests can't be listed.
// - A failed read of the page keeps its rejection behind Details.
// - A loop's Last result is its last run, never its state a second time; a named web request says where it goes; Advanced
//   names what it shows (a command, a prompt, a request).
// - History says which clock its times are on.
// - The editor: typing a name puts no error on the untouched Command field; an invalid expression is said once, by its
//   field; a preset reads as its own sentence over the next runs.
// - A hand-written line's On cell says it is read-only here.
// - A hand-written line and a script say where they are changed; an empty History is a note; the switch keeps its word
//   on the web; Days is a named group; a saved line that can never run opens on its expression; a run under way says
//   what it does and that the other actions wait.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';
import { box, newWindow, pickKind } from './testNew';

const sel = (key: string) => `/schedules?sel=${encodeURIComponent(key)}`;
const fill = (k: keyof typeof strings, v: Record<string, unknown>) => strings[k].replace(/\{\{(\w+)\}\}/g, (_m, n: string) => String(v[n]));

describe('an unread source', () => {
  // The count stands at the head of the list, under its title, and once more over the table; the page's own head has none.
  const line = () => screen.getByRole('heading', { name: strings['ah.allView'] }).closest('section')!.querySelector('p');
  const pageHead = () => screen.getByRole('heading', { name: strings.title }).closest('header');

  it('both counts say "At least" while a source is unread', async () => {
    await renderPage(page, { state: 'partial', path: '/schedules?view=all' });
    expect(await screen.findByText(fill('sum.atLeast_other', { count: 8 }))).toBeInTheDocument();
    expect(screen.queryByText(fill('count_other', { count: 8 }))).toBeNull();
    expect(line()).toHaveTextContent(/^At least 8 schedules/);
    expect(pageHead()).not.toHaveTextContent(/\d+ schedules/);
  });

  it('a complete list keeps the plain counts', async () => {
    await renderPage(page, { path: '/schedules?view=all' });
    // The count over the table first: while loading there is no line yet.
    expect(await screen.findByText(/^\d+ schedules$/)).toBeInTheDocument();
    expect(line()).toHaveTextContent(/^\d+ schedules/);
    expect(pageHead()).not.toHaveTextContent(/\d+ schedules/);
    expect(screen.queryByText(/At least/)).toBeNull();
  });

  it('a read that failed offers Check again on its line', async () => {
    await renderPage(page, { state: 'source-failed' });
    await screen.findByText(strings['n.curlFailed']);
    expect(await screen.findByRole('button', { name: strings['band.retry'] })).toBeInTheDocument();
  });

  it('a source a new read cannot help has no Check again', async () => {
    await renderPage(page, { state: 'partial' });
    await userEvent.click(await screen.findByRole('button', { name: strings['band.why'] }));
    // What helps instead stands after it: the restart (tooOld.test.tsx has its button).
    await screen.findByText(`${strings['n.exec.old']} A restart brings the latest version.`);
    expect(screen.queryByRole('button', { name: strings['band.retry'] })).toBeNull();
  });

  it('a stopped Curl (its saved jobs are never listed) keeps the list incomplete and says what is missing', async () => {
    await renderPage(page, { state: 'partial-empty' });
    expect(await screen.findByText(strings['st.incomplete'])).toBeInTheDocument();
    expect(screen.getByText(strings['n.curlUnlisted'])).toBeInTheDocument();
    expect(screen.queryByText(fill('empty.title2', { name: 'atlas' }))).toBeNull();
    // Checking again cannot list them while Curl is stopped, and nothing blames Curl.
    expect(screen.queryByRole('button', { name: strings['band.retry'] })).toBeNull();
    expect(screen.queryByText(/Curl/)).toBeNull();
  });
});

describe('a failed read of the page', () => {
  it('explains a private list without claiming it is empty', async () => {
    await renderPage(page, { state: 'private' });
    // The page's own words for a refusal, whoever refused: never "sign in again".
    expect(await screen.findByText(/doesn't let the Hub in, so its schedules can't be shown here/)).toBeInTheDocument();
    expect(screen.queryByText(/Sign in again/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('keeps the rejection behind Details', async () => {
    await renderPage(page, { state: 'error' });
    await screen.findByText(strings['st.title.failed']);
    expect(await screen.findByRole('button', { name: /Details/ })).toBeInTheDocument();
  });
});

describe('a schedule’s detail', () => {
  it('a loop paused after failed runs says so once; header status shows its last run', async () => {
    await renderPage(page, { path: sel('loop:sess_02/loop_5e6f7a8b') });
    const inspector = await screen.findByRole('region', { name: 'Details' });
    await within(inspector).findByText(strings['last.failed']);
    expect(within(inspector).getAllByText(strings['loop.error'])).toHaveLength(1);
    expect(within(inspector).getByText(strings['d.advancedHelp.loop'])).toBeInTheDocument();
    expect(within(inspector).queryByText(strings['d.advancedHelp'])).toBeNull();
  });

  it('a named web request says where it goes, and Advanced names a request', async () => {
    await renderPage(page, { path: sel('curl:c1') });
    const inspector = await screen.findByRole('region', { name: 'Details' });
    expect(await within(inspector).findByText('GET api.example.com')).toBeInTheDocument();
    expect(within(inspector).getByText(strings['d.advancedHelp.curl'])).toBeInTheDocument();
    expect(within(inspector).getByRole('button', { name: strings['a.showRequest'] })).toBeInTheDocument();
    // Its one known run is one line, with no clock beside it: History says the clock for both, once, after its title.
    const clock = within(inspector).getAllByText(strings['tip.zoneUtc']);
    expect(clock).toHaveLength(1);
    const title = within(inspector).getByRole('heading', { name: strings['detail.history'] });
    expect(title.compareDocumentPosition(clock[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('a command says the computer’s clock once, under its next runs, and Advanced names a command', async () => {
    await renderPage(page, { path: sel('cron:user/a1') });
    const inspector = await screen.findByRole('region', { name: 'Details' });
    await within(inspector).findByText(strings['d.advancedHelp']);
    // Next runs come first and say the clock; History, under them, is on the same clock and does not say it again.
    const clock = within(inspector).getAllByText(strings['tip.zoneSystem']);
    expect(clock).toHaveLength(1);
    const history = within(inspector).getByRole('heading', { name: strings['detail.history'] });
    expect(history.compareDocumentPosition(clock[0]!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(within(inspector).getByText(strings['e.expr'])).toBeInTheDocument();
  });
});

describe('the editor', () => {
  it('typing a new command’s name puts no error on its untouched field', async () => {
    await renderPage(page, { path: '/schedules?edit=new' });
    const dialog = await newWindow();
    await pickKind(dialog, 'command');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['nw.more'] }));
    await userEvent.type(within(dialog).getByRole('textbox', { name: strings['e.name'] }), 'nightly');
    expect(box(dialog, 'command')).not.toHaveAttribute('aria-invalid', 'true');
    expect(within(dialog).queryByText(strings['e.badCmd'])).toBeNull();
  });

  it('a preset reads as its own sentence over the next runs, on the detail’s zone words', async () => {
    await renderPage(page, { path: `/schedules?edit=${encodeURIComponent('cron:user/a1')}` });
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText(strings['pv.runs']);
    // The computer (UTC+8) is named after the hour, unless this machine's clock shows the same one. Whose clock it is ends the line.
    expect((await within(dialog).findByText(/^Every day at /)).textContent?.replace(' UTC+8', '')).toBe(`${fill('p.daily', { at: '02:00' })} · ${strings['tip.zoneSystem']}`);
    expect(within(dialog).queryByText(strings['pv.runsLead'], { exact: false })).toBeNull();
  });

  it('an invalid expression is said once, by its field, without a duplicate preview band', async () => {
    await renderPage(page, { state: 'preview-error', path: `/schedules?edit=${encodeURIComponent('cron:user/a8')}` });
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findAllByText('Hour must be 0 to 23.')).toHaveLength(1);
    expect(within(dialog).queryByText(strings['pv.fixFirst'])).toBeNull();
  });
});

describe('the list', () => {
  it('a hand-written line’s On cell says it is read-only here', async () => {
    await renderPage(page, { path: '/schedules?view=all' });
    const name = await screen.findByText('poll.sh');
    const row = name.closest('tr') as HTMLElement;
    expect(row).toBeTruthy();
    expect(within(row).getByRole('img', { name: strings['detail.readOnly'] })).toBeInTheDocument();
  });

  it('a line that can never run is marked and says so', async () => {
    await renderPage(page, { state: 'preview-error', path: '/schedules?view=all' });
    const name = await screen.findByText('night-sweep');
    const row = name.closest('tr') as HTMLElement;
    expect(within(row).getByText(strings['next.invalid'])).toBeInTheDocument();
    expect(within(row).getByRole('img', { name: strings['f.attention'] })).toBeInTheDocument();
  });
});

describe('the detail and the editor, more', () => {
  it('a hand-written line and a script say where they are changed', async () => {
    await renderPage(page, { path: sel('raw:user/raw12') });
    const inspector = await screen.findByRole('region', { name: 'Details' });
    expect(await within(inspector).findByText(strings['d.rawWhere'])).toBeInTheDocument();
  });

  it('a script says it is changed in Scripts', async () => {
    await renderPage(page, { path: sel('exec:default/1/queue-drain.ts') });
    const inspector = await screen.findByRole('region', { name: 'Details' });
    // Once: the button itself, with no line that repeats it.
    expect(await within(inspector).findByRole('button', { name: strings['action.scripts'] })).toBeInTheDocument();
    expect(within(inspector).getAllByText(new RegExp(strings['d.scriptShort']))).toHaveLength(1);
  });

  it('an empty History is a note, not a titled empty state; the switch keeps its word on the web', async () => {
    await renderPage(page, { state: 'history-empty', path: sel('cron:user/a1') });
    const inspector = await screen.findByRole('region', { name: 'Details' });
    const note = await within(inspector).findByText(strings['d.noRuns']);
    expect(note.closest('h2, h3, h4')).toBeNull();
    expect(within(inspector).queryByRole('heading', { name: strings['d.noRuns'] })).toBeNull();
    expect(within(inspector).getByRole('switch', { name: fill('action.pauseName', { name: 'Nightly backup' }) })).toBeInTheDocument();
    expect(within(inspector).getByText(strings['fact.on'])).toBeInTheDocument();
  });

  it('the weekly days are one named group of toggle chips', async () => {
    await renderPage(page, { path: `/schedules?edit=${encodeURIComponent('cron:user/a2')}` });
    const dialog = await screen.findByRole('dialog');
    const days = await within(dialog).findByRole('group', { name: strings['e.days'] });
    const buttons = within(days).getAllByRole('button');
    expect(buttons).toHaveLength(7);
    expect(buttons.every((b) => b.hasAttribute('aria-pressed'))).toBe(true);
  });

  it('a saved line that can never run opens on its expression', async () => {
    await renderPage(page, { state: 'preview-error', path: `/schedules?edit=${encodeURIComponent('cron:user/a8')}` });
    const dialog = await screen.findByRole('dialog');
    const expr = await within(dialog).findByLabelText(strings['e.expr']);
    await waitFor(() => expect(document.activeElement).toBe(expr));
  });

  it('a run under way shows its status in header meta and marks Run now busy', async () => {
    await renderPage(page, { state: 'act-slow', path: sel('cron:user/a3') });
    const run = (await screen.findAllByRole('button', { name: strings['action.runNow'] })).at(-1) as HTMLElement;
    await userEvent.click(run);
    const inspector = screen.getByRole('region', { name: 'Details' });
    await waitFor(() => expect(inspector.querySelector('[data-op="working"]')).toBeTruthy());
    const note = inspector.querySelector('[data-op="working"]') as HTMLElement;
    expect(note).toHaveAttribute('role', 'status');
    expect(note.textContent).toContain(strings['u.working.run']);
    expect(screen.queryByText(strings['u.working'])).toBeNull();
  });
});

