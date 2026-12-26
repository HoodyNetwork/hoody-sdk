// Vitest: a task's report in the Bot's thread (parts/TaskReport.tsx) is drawn as the Bot's answers are, opens where it stands
// and in the task's own conversation, and copies whole. The report is outside text: no HTML, no picture, no key.
import { render, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LogPage, LogRow } from './data';
import { ActivityLog, LogItem, type RowPlaceView } from './parts/ActivityTab';
import strings from './strings.en.json';
import words from './parts/TaskReport.strings.en.json';

const ID = '3f2a9c14-7b0e-4d58-9a61-c27e5b8f4d10';
const KEY = 'sk-live0123456789abcdef';
const TITLE = 'Check the deploy token';
const BEGIN = `[report] ${ID} "${TITLE}" (self, default) completed: `;
// A report as a Bot writes it, with invented names.
const PICTURE = `${BEGIN}Both checks succeeded. The token works.

**Request 1: \`GET https://api.example.com/user\`**
- HTTP status: **200**
- Signed in as: \`acme-deploy\`

**Request 2: \`GET https://api.example.com/repos/acme/shop\`**
- HTTP status: **200**
- Permissions: \`push\` is **true**

Nothing was changed on the computer.`;

let seq = 0;
const row = (text: string, over: Partial<LogRow> = {}): LogRow =>
  ({ seq: ++seq, kind: 'report', text, at: `2026-11-06T10:00:${String(seq % 60).padStart(2, '0')}Z`, raw: null, delegateTitle: TITLE, sessionId: 'sess-a1', sender: null, ...over });
const PLACE: RowPlaceView = { sid: 'sess-a1', title: TITLE, session: 'atlas', runs: null, href: '/ai?chat=sess-a1' };
const draw = (r: LogRow, place: RowPlaceView | null = null) => render(<ol><LogItem row={r} place={place} reading /></ol>).container;
const card = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-task-report]')!;
const folded = (c: HTMLElement) => c.querySelector('[data-folded]') !== null;

describe('a task\'s report reads like an answer', () => {
  it('the report of the picture: bold, a list and code, with neither signs nor the machine\'s beginning', () => {
    const c = draw(row(PICTURE), PLACE);
    expect(c.textContent).not.toMatch(/\*\*|`|\[report\]|\(self, default\)|completed:/);
    expect(c.textContent).not.toContain(ID);
    expect(within(card(c)).getAllByRole('listitem').map((li) => li.textContent)).toContain('HTTP status: 200');
    expect([...c.querySelectorAll('strong')].map((b) => b.textContent)).toContain('200');
    expect([...c.querySelectorAll('code')].map((b) => b.textContent)).toContain('acme-deploy');
    expect(c.querySelector('.runtimeHead')).toHaveTextContent(`${TITLE} · on atlas · ${words['report.done']}`);
  });

  it('a table is a table, and a long code block is the kit\'s: its own Copy, its own fold', async () => {
    const code = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`).join('\n');
    const c = draw(row(`${BEGIN}Result:\n\n| Check | Result |\n|---|---|\n| Valid | yes |\n\n\`\`\`\n${code}\n\`\`\``));
    expect(within(card(c)).getByRole('table')).toHaveTextContent('Valid');
    expect(within(card(c)).getAllByRole('button', { name: /copy/i }).length, 'the block\'s Copy and the report\'s').toBeGreaterThan(1);
    await userEvent.click(within(card(c)).getByRole('button', { name: /more lines/ }));
    expect(c.querySelector('pre')).toHaveTextContent('line 30');
  });

  it('a report without a known beginning is whole, and says no ending', () => {
    const text = '[report] The nightly job (self made) completed: 3 of 4 files copied';
    const c = draw(row(text));
    expect(card(c)).toHaveTextContent(text);
    for (const word of [words['report.done'], words['report.failed'], words['report.stopped']]) expect(c.querySelector('.runtimeHead')?.textContent).not.toContain(word);
  });

  it('a failed one says Failed; with no title of the row\'s own, the report\'s stands in the head', () => {
    const c = draw(row(`[report] ${ID} "Read the mail queue" (self, default) failed: No answer.`, { delegateTitle: null }));
    expect(c.querySelector('.runtimeHead')).toHaveTextContent(`Read the mail queue · ${words['report.failed']}`);
    expect(card(c)).toHaveTextContent(/^No answer\./);
  });

  it('a report in a right-to-left language reads from the right', () => {
    const c = draw(row(`${BEGIN}اكتمل الفحص. الرمز يعمل.`));
    expect(screen.getByText('اكتمل الفحص. الرمز يعمل.').closest('[dir]')).toHaveAttribute('dir', 'auto');
    expect(card(c)).toHaveTextContent('اكتمل الفحص');
  });

  it('the task\'s claims are a plain list, without the agent\'s word for them', () => {
    const c = draw(row(`${BEGIN}The listing is ready.\n\nclaims:\nBuilt a listing of 341,614 files.\nSaved it to \`list.txt\`.`));
    expect(within(card(c)).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Built a listing of 341,614 files.', 'Saved it to list.txt.']);
    expect(c.textContent).not.toContain('claims:');
    expect(screen.queryByRole('button', { name: strings['ui.advanced'] }), 'nor under Advanced').toBeNull();
  });

  it('a cut report says so at its end, with the way to the task where there is one', () => {
    const cut = `${BEGIN}The log is long. […]`;
    expect(card(draw(row(cut), PLACE))).toHaveTextContent(words['report.cutOpen']);
    expect(card(draw(row(cut)))).toHaveTextContent(words['report.cut']);
  });

  it('Advanced stands only where it says more than the card', () => {
    draw(row(PICTURE));
    expect(screen.queryByRole('button', { name: strings['ui.advanced'] })).toBeNull();
    draw(row(PICTURE.replace('(self, default)', '(cinder, sonnet)')));
    expect(screen.getByRole('button', { name: strings['ui.advanced'] })).toBeInTheDocument();
  });
});

describe('a report is outside text', () => {
  it.each([
    ['in a code block', `Result:\n\n\`\`\`\nTOKEN=${KEY}\n\`\`\``],
    ['in bold and code', `The key is **\`${KEY}\`**.`],
  ])('a key %s is nowhere on the page', (_, text) => {
    draw(row(BEGIN + text));
    expect(document.body.innerHTML).not.toContain(KEY);
  });

  it('HTML is text, a picture is not loaded, and a link follows the rules of the Bot\'s answers', () => {
    const c = draw(row(`${BEGIN}<b>bold</b> <img src="https://example.com/a.png"> ![pic](https://example.com/b.png) [site](https://example.com/c) [bad](javascript:void0)`));
    expect(c.querySelector('img, b')).toBeNull();
    expect(card(c)).toHaveTextContent('<b>bold</b>');
    expect([...card(c).querySelectorAll('a')].map((a) => a.getAttribute('href'))).not.toContain('javascript:void0');
    expect(within(card(c)).getByRole('link', { name: /site/ })).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });
});

describe('a long report opens where it stands', () => {
  it('Show all and Show less are buttons that say whether it is open, also from the keyboard', async () => {
    const c = draw(row(PICTURE));
    const all = screen.getByRole('button', { name: `${words['report.showAll']}: ${TITLE}` });
    expect(all).toHaveAttribute('aria-expanded', 'false');
    expect(folded(c)).toBe(true);
    all.focus();
    await userEvent.keyboard('{Enter}');
    const less = await screen.findByRole('button', { name: `${words['report.showLess']}: ${TITLE}` });
    expect(less).toHaveAttribute('aria-expanded', 'true');
    expect(less, 'the keyboard stays on it').toHaveFocus();
    expect(folded(c)).toBe(false);
    await userEvent.click(less);
    expect(folded(c)).toBe(true);
  });

  it('a short report has no such button', () => {
    const c = draw(row(`${BEGIN}Fine.`));
    expect(folded(c)).toBe(false);
    expect(screen.queryByRole('button', { name: new RegExp(words['report.showAll']) })).toBeNull();
  });

  it('stays open when new messages come, when the list is read again and when the task updates were hidden', async () => {
    const report = row(PICTURE);
    const page = (rows: LogRow[]): LogPage => ({ rows, live: 'up_to_date', hasOlder: false, archiveRows: 0 }) as LogPage;
    const log = (rows: LogRow[], hideTasks = false) => (
      <ActivityLog page={page(rows)} loading={false} error={false} onRetry={() => undefined} onLoadOlder={() => undefined} loadingOlder={false} olderFailed={false} hideTasks={hideTasks} onHideTasks={() => undefined} reading />
    );
    const view = render(log([report]));
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${words['report.showAll']}`) }));
    expect(folded(view.container)).toBe(false);
    // A new read makes every row anew.
    view.rerender(log([{ ...report }, row('It works.', { kind: 'bot', delegateTitle: null })]));
    expect(folded(view.container), 'after a new read').toBe(false);
    view.rerender(log([{ ...report }], true));
    expect(card(view.container)).toBeNull();
    view.rerender(log([{ ...report }]));
    expect(folded(view.container), 'hidden and shown again').toBe(false);
  });
});

describe('a report opens on its own, and copies whole', () => {
  it('Open task is a link to the task, and the sign beside it opens a new browser tab', () => {
    draw(row(PICTURE), PLACE);
    const open = screen.getByRole('link', { name: `${words['report.open']}: ${TITLE}` });
    expect(open.getAttribute('href')).toContain('sess-a1');
    expect(open).not.toHaveAttribute('target');
    const tab = screen.getByRole('link', { name: `${words['report.newTab']}: ${TITLE}` });
    expect(tab.getAttribute('href')).toBe(open.getAttribute('href'));
    expect(tab).toHaveAttribute('target', '_blank');
  });

  it('with no way to the task there is no such button', () => {
    draw(row(PICTURE), { ...PLACE, href: null });
    expect(screen.queryByText(words['report.open'])).toBeNull();
    expect(screen.queryByRole('link', { name: new RegExp(words['report.newTab']) })).toBeNull();
  });

  describe('Copy', () => {
    afterEach(() => vi.restoreAllMocks());
    it('writes the whole report as markdown, without the machine\'s beginning and with its key hidden', async () => {
      const user = userEvent.setup();
      const write = vi.spyOn(navigator.clipboard, 'writeText');
      draw(row(`${PICTURE}\n\n\`${KEY}\``));
      await user.click(screen.getByRole('button', { name: words['report.copy'] }));
      await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
      const text = write.mock.calls[0]![0];
      expect(text.startsWith('Both checks succeeded.')).toBe(true);
      expect(text).toContain('- HTTP status: **200**');
      expect(text).toContain('Nothing was changed on the computer.');
      expect(text).not.toContain(KEY);
    });
  });
});

describe('the other rows of a task keep their look', () => {
  it.each([
    ['gone', `[gone] ${ID} "${TITLE}" closed: could not be **re-attached**`],
    ['stop', `[stop] ${ID} "${TITLE}" stopped at \`step 3\``],
    ['stop', `[stop] You asked to stop ${ID} "${TITLE}" and close it.`],
  ] as const)('%s: one line in plain words, with neither the mark for the Bot, signs nor the long number', (kind, text) => {
    const c = draw(row(text, { kind }));
    const line = c.querySelector('.runtimeText')!;
    expect(line.textContent).toContain(`"${TITLE}"`);
    expect(line.textContent).not.toContain('[');
    expect(c.textContent).toContain(strings[`log.kind.${kind}`]);
    expect(line.textContent).not.toMatch(/\*\*|`/);
    // Shortened in a sentence, it stands whole under Advanced; before a title it is only gone.
    expect(line.textContent).not.toContain(ID);
    expect(card(c)).toBeNull();
  });

  it('error: the page\'s own sentence, never the machine\'s line', () => {
    const c = draw(row(`[error] Session ${ID} did not answer.`, { kind: 'error' }));
    const line = c.querySelector('.runtimeText')!;
    expect(line.textContent).toBe(strings['log.stopped']);
    expect(card(c)).toBeNull();
  });
});
