// Vitest: a thread's row about a request (an approval or a question) is said by the agent's fields (capability bot_row_facts), without
// the line's tag and id, and an open request whose card stands at the thread's end is not said a second time.
import { render, renderPage, screen, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import { logOf, type LogRow } from './data';
import page from './page';
import { LogItem } from './parts/ActivityTab';
import { rowGateOf, toldLater, withoutCard, type RowGate } from './parts/gateRow.pure';
import en from './parts/GateRow.strings.en.json';

const asked = { gate_id: 'gate-1', state: 'open', type: 'confirm', tool: 'edit_file', summary: 'edit_file: /home/user/costs.csv' };
const gate = (o: Partial<RowGate> = {}): RowGate => ({ id: 'gate-1', ask: 'ok', text: 'edit_file: /home/user/costs.csv', end: 'open', more: false, ...o });
const row = (seq: number, g?: RowGate, text = '[gate] "Costs" asks approval gate-1: edit_file: /home/user/costs.csv (decide: approve, deny)'): LogRow =>
  ({ seq, kind: 'note', text, at: '2026-11-06T10:00:00Z', raw: null, delegateTitle: 'Costs', sessionId: null, sender: null, ...(g ? { gate: g } : {}) });

describe('the fields of a request row', () => {
  it('an approval and a question are read; how it ended only from the outcomes the agent has', () => {
    expect(rowGateOf(asked)).toEqual(gate());
    expect(rowGateOf({ gate_id: 'q', state: 'ended', type: 'question', question: 'Keep 7 or 30?', choices: ['7', '30'], outcome: 'timed_out' })).toEqual({ id: 'q', ask: 'question', text: 'Keep 7 or 30?', end: 'timed_out', more: true });
    expect(rowGateOf({ ...asked, state: 'ended', outcome: 'allowed_session' })?.end).toBe('allowed_session');
    // An ending nobody knows the cause of is never called a decision.
    for (const outcome of [undefined, 'unknown', 'withdrawn', 'later_word']) expect(rowGateOf({ ...asked, state: 'ended', outcome })?.end).toBe('gone');
  });

  it('fields that do not say what was asked leave the row to its text', () => {
    for (const raw of [undefined, null, 'x', [], {}, { ...asked, gate_id: '' }, { ...asked, type: 'other' }, { ...asked, state: 'asked' }, { ...asked, summary: ' ', tool: '' }]) expect(rowGateOf(raw)).toBeNull();
  });

  it('the log read carries them on a runtime row only', () => {
    const rows = logOf({ items: [{ seq: 1, role: 'event', kind: 'gate', text: '[gate] x', gate: asked }, { seq: 2, role: 'user', text: 'hello', gate: asked }, { seq: 3, role: 'event', kind: 'gate', text: '[gate] an older row' }] }).rows;
    expect(rows.map((r) => r.gate?.id)).toEqual(['gate-1', undefined, undefined]);
  });
});

describe('which rows are said', () => {
  it('only the open row of the request with the card goes; the same list comes back when there is none', () => {
    const rows = [row(1, gate({ end: 'approved' })), row(2, gate()), row(3, gate({ id: 'gate-2' })), row(4)];
    expect(withoutCard(rows, 'gate-1').map((r) => r.seq)).toEqual([1, 3, 4]);
    expect(withoutCard(rows, null)).toBe(rows);
    expect(withoutCard(rows, 'gate-9')).toBe(rows);
  });

  it('the last row of a request says how it ended', () => {
    expect([...toldLater([row(1, gate({ end: 'denied' })), row(2), row(3, gate({ end: 'denied' })), row(4, gate({ id: 'b' }))])]).toEqual([1]);
  });
});

describe('the drawn row', () => {
  const draw = (r: LogRow, told = false) => render(<ol><LogItem row={r} reading told={told} /></ol>).container.querySelector('li') as HTMLElement;

  it('says who asked for what and how it stands, without the tag, the id or the choices for the Bot', () => {
    const li = draw(row(1, gate()));
    expect(li).toHaveTextContent(en['gateRow.ok']);
    expect(li).toHaveTextContent('Costs');
    expect(li).toHaveTextContent('edit_file: /home/user/costs.csv');
    expect(li).toHaveTextContent(en['gateRow.end.open']);
    expect(li).not.toHaveTextContent(/\[gate\]|gate-1|decide:/);
    expect(within(li).queryByRole('button', { name: /Advanced/ })).toBeNull();
  });

  it('a row that is told again later does not say the ending; one that holds less than the line keeps the line', () => {
    expect(draw(row(1, gate({ end: 'denied' })), true)).not.toHaveTextContent(en['gateRow.end.denied']);
    expect(within(draw(row(2, gate({ end: 'denied', more: true })))).getByRole('button', { name: /Advanced/ })).toBeInTheDocument();
  });

  it('a row of an older agent stays as it was', () => {
    expect(draw(row(1))).toHaveTextContent('[gate] "Costs" asks approval');
  });
});

describe('the Messages tab', () => {
  beforeAll(async () => { await import('./view'); }, 30000);

  it('the request with the card is not repeated above it; the other open one and the ended ones stand', async () => {
    const { container } = await renderPage(page, { state: 'requestRows', path: `/bots?sel=${encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~chief')}` });
    await screen.findByText('edit_file: /home/user/server-costs.csv');
    const seqs = [...container.querySelectorAll('ol > li[data-seq]')].map((li) => li.getAttribute('data-seq'));
    expect(seqs).toEqual(['401', '402', '403', '404', '405']);
    expect(container.querySelector('li[data-seq="402"]')).not.toHaveTextContent(en['gateRow.end.denied']);
    expect(container.querySelector('li[data-seq="403"]')).toHaveTextContent(en['gateRow.end.denied']);
    // Row 404 has choices its fields do not show: the agent's line stands under Advanced. The others say nothing of it.
    for (const seq of ['401', '402', '403', '405']) expect(container.querySelector(`li[data-seq="${seq}"]`)).not.toHaveTextContent('[gate]');
  });
});
