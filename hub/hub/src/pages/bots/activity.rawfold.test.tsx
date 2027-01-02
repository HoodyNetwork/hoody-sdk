// Vitest: a runtime row's raw line sits in the kit fold. "Advanced details" is a button that says whether it is open,
// and pressing it shows the line; there is no bare details element on the row any more.
import { render, screen, userEvent, waitFor } from '@app/testing';
import { describe, expect, it } from 'vitest';
import type { LogRow } from './data';
import { LogItem } from './parts/ActivityTab';
import strings from './strings.en.json';

const row: LogRow = { seq: 1, kind: 'error', text: 'The model refused', at: '2026-11-06T10:00:00Z', raw: '[error] refused at step 3', delegateTitle: null, sessionId: null, sender: null } as never;

// English log text inside an Arabic page showed its full stop at the wrong end. The log's own text finds its direction; the
// Hub's words keep the interface's (an Arabic sentence may start with a Latin name).
describe('the direction of a runtime row\'s text', () => {
  const textOf = (r: LogRow) => render(<ol><LogItem row={r} reading /></ol>).container.querySelector('.runtimeText');

  it('the log\'s own text finds its own direction', () => {
    const text = textOf({ ...row, kind: 'note', text: 'Task "Read deploy log" started on atlas.', raw: null } as never);
    // A bdi (its direction is its own), not dir="auto" on the block: that also moved a short line off the row's start edge.
    expect(text?.querySelector('bdi')).toHaveTextContent('Task "Read deploy log" started on atlas.');
    expect(text).not.toHaveAttribute('dir');
  });

  it('the Hub\'s own words keep the interface\'s direction', () => {
    const text = textOf({ ...row, kind: 'compaction', text: 'compacted', raw: null } as never);
    expect(text).toHaveTextContent(strings['log.compaction']);
    expect(text?.querySelector('bdi')).toBeNull();
  });
});

describe('the raw line of a runtime row', () => {
  it('is behind a fold button, closed until pressed', async () => {
    const { container } = render(<ol><LogItem row={row} /></ol>);
    expect(container.querySelector('details, summary')).toBeNull();
    const fold = screen.getByRole('button', { name: strings['ui.advanced'] });
    expect(fold).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(fold);
    await waitFor(() => expect(fold).toHaveAttribute('aria-expanded', 'true'));
    const raw = screen.getByText('[error] refused at step 3');
    expect(raw).toBeVisible();
    expect(raw.tagName, 'its direction is its own, as the row\'s text').toBe('BDI');
  });

  it('a turn that failed is said in the Hub\'s words: what the agent wrote is whole under Advanced, and nowhere else', async () => {
    const { container } = render(<ol><LogItem row={{ ...row, text: '[error] It stopped. Send PUT /api/v1/agent/x, then send it again.', raw: null } as never} /></ol>);
    expect(container.querySelector('.runtimeText')).toHaveTextContent(strings['log.stopped']);
    expect(container.querySelector('.runtimeText')?.textContent).not.toMatch(/api\/v1|It stopped/);
    await userEvent.click(screen.getByRole('button', { name: strings['ui.advanced'] }));
    await waitFor(() => expect(container.querySelector('.runtimeRaw bdi')).toHaveTextContent('Send PUT /api/v1/agent/x, then send it again.'));
  });

  it.each(['auth', 'context_overflow', 'rate_limit'] as const)('a cause the page knows (%s) has its own sentence with what to do; what the agent wrote stays under Advanced', async (errorCode) => {
    const { container } = render(<ol><LogItem row={{ ...row, errorCode, text: '[error] It stopped. Send PUT /api/v1/agent/x, then send it again.', raw: null } as never} /></ol>);
    expect(container.querySelector('.runtimeText')).toHaveTextContent(strings[`log.cause.${errorCode}`]);
    expect(container.querySelector('.runtimeText')?.textContent).not.toMatch(/api\/v1|It stopped|before it could answer/);
    await userEvent.click(screen.getByRole('button', { name: strings['ui.advanced'] }));
    await waitFor(() => expect(container.querySelector('.runtimeRaw bdi')).toHaveTextContent('Send PUT /api/v1/agent/x, then send it again.'));
  });

  it('Hoody Free at its limit is said as a limit, not as a Bot that stopped', () => {
    const { container } = render(<ol><LogItem row={{ ...row, errorCode: 'quota_wait_too_long', text: '[error] Hoody Free is busy right now.', raw: null } as never} /></ol>);
    expect(container.querySelector('.runtimeText')).toHaveTextContent(strings['log.cause.rate_limit']);
  });

  it('a model that can\'t be used is said as that only on the Bot\'s own model: not on Claude Code or Antigravity, nor for a provider that could not be set up', () => {
    const said = (errorCode: string, more = {}) => render(<ol><LogItem row={{ ...row, errorCode, sessionId: 's1', text: '[error] It stopped.', raw: null } as never} {...more} /></ol>).container.querySelector('.runtimeText');
    expect(said('model_unavailable', { claudeSession: 's0' })).toHaveTextContent(strings['log.cause.model']);
    expect(said('model_unavailable', { claudeSession: 's1' })).toHaveTextContent(strings['log.stopped']);
    expect(said('model_unavailable', { claudeSession: 's1', agyLead: true })).toHaveTextContent(strings['log.stopped']);
    expect(said('session_unconfigured')).toHaveTextContent(strings['log.stopped']);
  });

  it('it says where to choose another one and to look first at what was done; the agent\'s reason stays under Advanced', async () => {
    const why = 'Hoody no longer offers opencode/big-pickle.';
    const { container } = render(<ol><LogItem row={{ ...row, errorCode: 'model_unavailable', text: `[error] The turn stopped on an error (${why})`, raw: null } as never} /></ol>);
    expect(container.querySelector('.runtimeText')).toHaveTextContent(strings['log.cause.model']);
    expect(container.querySelector('.runtimeText')?.textContent).not.toMatch(/before it could answer/);
    await userEvent.click(screen.getByRole('button', { name: strings['ui.advanced'] }));
    await waitFor(() => expect(container.querySelector('.runtimeRaw bdi')).toHaveTextContent(why));
  });

  // A row's help is often its last words: cut at 300 characters it loses them, so they stand whole under Advanced.
  const HELP = 'Turn the setting on, then send the message again.';
  const long = `[note] ${'The agent could not start the session on this computer. '.repeat(9)}${HELP}`;
  it.each([['with the agent\'s own line kept', long], ['with no other line kept', null]])('a long row is cut, and whole under Advanced (%s)', async (_, raw) => {
    const { container } = render(<ol><LogItem row={{ ...row, kind: 'note', text: long, raw } as never} /></ol>);
    expect(container.querySelector('.runtimeText')?.textContent).toMatch(/…$/);
    expect(container.querySelector('.runtimeText')).not.toHaveTextContent(HELP);
    await userEvent.click(screen.getByRole('button', { name: strings['ui.advanced'] }));
    await waitFor(() => expect(container.querySelector('.runtimeRaw bdi')).toHaveTextContent(long));
  });

  it('a key in the words that were cut stays hidden under Advanced; a short row has no fold', async () => {
    const { container, unmount } = render(<ol><LogItem row={{ ...row, kind: 'note', text: `${long} sk-live0123456789abcdef`, raw: null } as never} /></ol>);
    await userEvent.click(screen.getByRole('button', { name: strings['ui.advanced'] }));
    await waitFor(() => expect(container.querySelector('.runtimeRaw bdi')).toHaveTextContent(HELP));
    expect(document.body.innerHTML).not.toContain('sk-live0123456789abcdef');
    unmount();
    render(<ol><LogItem row={{ ...row, kind: 'note', raw: null } as never} /></ol>);
    expect(screen.queryByRole('button', { name: strings['ui.advanced'] })).toBeNull();
  });

  // The fold's touch centring (kit Disclosure `centred`) is the Bot chat's reading look only: the Board tile and the archive
  // draw the same rows without `reading` and keep the kit's default fold.
  it('is centred in its press only in the reading presentation (never the Board tile or the archive)', () => {
    const plain = render(<ol><LogItem row={row} /></ol>);
    expect(plain.container.querySelector('.rowFoldCentred'), 'the tile and the archive: the kit default').toBeNull();
    expect(plain.container.querySelector('.rowFold')).not.toBeNull();
    plain.unmount();
    const read = render(<ol><LogItem row={row} reading /></ol>);
    expect(read.container.querySelector('.rowFoldCentred'), 'the Activity tab on the web').not.toBeNull();
  });
});
