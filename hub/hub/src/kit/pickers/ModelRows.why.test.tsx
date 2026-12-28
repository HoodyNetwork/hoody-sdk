// Vitest: a row that cannot be connected now (planRows FormRow.why) stands in the list like the others; a press says why in its
// own small line and chooses nothing, and has the computer read again where it could not be read.
import { act, fireEvent, render, screen } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { providers } from '@core';
import { ModelRows } from './ModelRows';
import { formRows, type FormRow } from './planRows';
import strings from './ModelPick.strings.en.json';

const lineOf = (name: string) => document.getElementById(screen.getByRole('radio', { name }).getAttribute('aria-describedby') ?? '')?.textContent;
const show = (rows: readonly FormRow[], o: { loading?: boolean } = {}) => {
  const onPick = vi.fn<(spec: string) => void>();
  const onLook = vi.fn<() => void>();
  render(<ModelRows label="Model" rows={rows} value={providers.FREE} onPick={onPick} onLook={onLook} {...o} />);
  return { onPick, onLook };
};
const with_ = (why: 'unread' | 'none' | 'missing'): FormRow[] => formRows(null, { chosen: providers.FREE, word: 'A model', free: 'Hoody Free' }).map((r) => (r.why ? { ...r, why } : r));

describe('how hard the chosen model thinks', () => {
  const ROWS: FormRow[] = [{ spec: 'x/one', label: 'One', icon: 'ai', mark: 'none', state: 'ready' }, { spec: 'x/two', label: 'Two', icon: 'ai', mark: 'none', state: 'ready' }];
  const LEVELS = { 'x/one': ['low', 'high'], 'x/two': ['medium'] } as const;
  function Host({ under }: { under?: string }) {
    const [value, setValue] = useState<keyof typeof LEVELS>('x/one');
    return <ModelRows label="Model" rows={ROWS} value={value} onPick={(v) => setValue(v as keyof typeof LEVELS)} under={under} think={{ levels: LEVELS[value], value: '', onPick: () => undefined }} />;
  }
  const rowsWith = () => screen.getAllByRole('button', { name: /^Thinking: / }).map((b) => b.closest('[data-choice]')?.getAttribute('data-choice'));
  it('stands in the chosen row alone, and in another one at once when that is chosen', async () => {
    render(<Host />);
    expect(rowsWith()).toEqual(['x/one']);
    await userEvent.click(screen.getByRole('radio', { name: 'Two' }));
    expect(rowsWith()).toEqual(['x/two']);
    await userEvent.click(screen.getByRole('button', { name: /^Thinking: / }));
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(2);
  });
  it('stands under what that row says already (Signed in)', () => {
    render(<Host under="Signed in" />);
    const said = screen.getByText(/Signed in/);
    expect(said.compareDocumentPosition(screen.getByRole('button', { name: /^Thinking: / })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('a row that cannot be connected now', () => {
  it('while the models are read all three stand there; a press on ChatGPT says so and chooses nothing', async () => {
    const { onPick, onLook } = show(formRows(null, { chosen: providers.FREE, word: 'A model', free: 'Hoody Free' }), { loading: true });
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual(['Hoody Free', 'Claude', 'Gemini', 'ChatGPT']);
    expect(lineOf('ChatGPT')).toBe(strings['row.chatgpt']);
    await userEvent.click(screen.getByRole('radio', { name: 'ChatGPT' }));
    expect(lineOf('ChatGPT')).toBe(strings['fld.checking']);
    // The press is remembered, so the row stands as the chosen one; the model in use can be pressed again instead.
    expect(screen.getByRole('radio', { name: 'ChatGPT' })).toBeChecked();
    expect(onPick).not.toHaveBeenCalled();
    expect(onLook).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('radio', { name: 'Hoody Free' }));
    expect(onPick).toHaveBeenCalledExactlyOnceWith(providers.FREE);
  });

  it('one that could not be read says so, and each press reads the computer again', async () => {
    const unread = show(with_('unread'));
    await userEvent.click(screen.getByRole('radio', { name: 'Gemini' }));
    expect(lineOf('Gemini')).toBe(strings['row.why.unread'].replace('{{name}}', 'Gemini'));
    await userEvent.click(screen.getByRole('radio', { name: 'Gemini' }));
    expect(unread.onLook).toHaveBeenCalledTimes(2);
    expect(unread.onPick).not.toHaveBeenCalled();
  });

  it('the reason is said in a live region that was there before the press, and "Checking" while the computer is read again', async () => {
    const rows = with_('unread');
    const list = (looking: boolean) => <ModelRows label="Model" rows={rows} value={providers.FREE} onPick={() => undefined} onLook={() => undefined} looking={looking} />;
    const view = render(list(false));
    const live = screen.getByRole('status');
    expect(live).toHaveTextContent('');
    await userEvent.click(screen.getByRole('radio', { name: 'Gemini' }));
    const reason = strings['row.why.unread'].replace('{{name}}', 'Gemini');
    expect(live).toHaveTextContent(reason);
    view.rerender(list(true));
    expect(live).toHaveTextContent(strings['fld.checking']);
    expect(lineOf('Gemini')).toBe(strings['fld.checking']);
    // Nobody asked about ChatGPT: its line stays.
    expect(lineOf('ChatGPT')).toBe(strings['row.chatgpt']);
    view.rerender(list(false));
    expect(live).toHaveTextContent(reason);
  });

  it('its program is not on the computer: a sentence of its own, no new read', async () => {
    const missing = show(with_('missing'));
    await userEvent.click(screen.getByRole('radio', { name: 'Gemini' }));
    expect(lineOf('Gemini')).toBe('The program for Gemini is not installed on this computer yet.');
    expect(missing.onLook).not.toHaveBeenCalled();
    expect(missing.onPick).not.toHaveBeenCalled();
  });

  it('the agent does not offer it: the reason, no new read; the next row pressed says its own', async () => {
    const none = show(with_('none'));
    await userEvent.click(screen.getByRole('radio', { name: 'ChatGPT' }));
    expect(lineOf('ChatGPT')).toBe(strings['row.why.none'].replace('{{name}}', 'ChatGPT'));
    expect(none.onLook).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'Hoody Free' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'Gemini' }));
    expect(lineOf('ChatGPT')).toBe(strings['row.chatgpt']);
    expect(lineOf('Gemini')).toBe(strings['row.why.none'].replace('{{name}}', 'Gemini'));
    expect(none.onPick).not.toHaveBeenCalled();
  });
});

describe('a press made before the computer was read', () => {
  type Named = 'Claude' | 'Gemini' | 'ChatGPT';
  const PROVIDER = { Claude: 'anthropic', Gemini: 'google', ChatGPT: 'openai' } as const;
  const READING = formRows(null, { chosen: providers.FREE, word: 'A model', free: 'Hoody Free' });
  /** The read's answer for one of the three: rows that can be pressed, `press` what its plain name stands for. */
  const read = (name: Named, press: string | null, specs: readonly string[] = [press ?? '']): FormRow[] => [
    READING[0]!,
    ...specs.map((spec, i): FormRow => ({ spec, label: specs.length > 1 ? `${name} ${i + 1}` : name, icon: 'ai', mark: 'none', state: 'needs', of: { provider: PROVIDER[name], name, press } })),
  ];
  function list(rows: readonly FormRow[]) {
    const onPick = vi.fn<(spec: string) => void>();
    const onEarly = vi.fn<(name: string | null) => void>();
    const draw = (r: readonly FormRow[], looking = false) => <ModelRows label="Model" rows={r} value={providers.FREE} onPick={onPick} onEarly={onEarly} onLook={() => undefined} looking={looking} />;
    const view = render(draw(rows));
    return { onPick, onEarly, next: (r: readonly FormRow[], looking = false) => view.rerender(draw(r, looking)) };
  }

  it.each([['Claude', 'claude-code'], ['Gemini', 'antigravity'], ['ChatGPT', 'openai/one']] as const)('on %s counts as soon as the computer has been read, once', async (name, spec) => {
    const { onPick, onEarly, next } = list(READING);
    await userEvent.click(screen.getByRole('radio', { name }));
    expect(onPick).not.toHaveBeenCalled();
    expect(onEarly).toHaveBeenLastCalledWith(name);
    next(read(name, spec));
    expect(onPick).toHaveBeenCalledExactlyOnceWith(spec);
    expect(onEarly).toHaveBeenLastCalledWith(null);
    next(read(name, spec).map((r) => ({ ...r })));
    expect(onPick).toHaveBeenCalledTimes(1);
  });

  it('that meets the read just then is not lost: the row stays the same element, with the focus on it, and stands for what was read', () => {
    const { onPick, next } = list(READING);
    const row = screen.getByRole('radio', { name: 'Claude' });
    row.focus();
    next(read('Claude', 'claude-code'));
    expect(row).toBeInTheDocument();
    expect(row).toHaveFocus();
    fireEvent.click(row);
    expect(onPick).toHaveBeenCalledExactlyOnceWith('claude-code');
  });

  it('that meets a read of a model a key pays chooses nothing: that row is another one, also under the same name', () => {
    const { onPick, next } = list(READING);
    const row = screen.getByRole('radio', { name: 'ChatGPT' });
    next(read('ChatGPT', null, ['openai/one']).map((r) => (r.of ? { ...r, mark: 'key' as const, state: 'ready' as const } : r)));
    expect(row).not.toBeInTheDocument();
    fireEvent.click(row);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('is forgotten when it was meant for another computer, also when that one\'s rows come at the same moment', async () => {
    const onPick = vi.fn<(spec: string) => void>();
    const onEarly = vi.fn<(name: string | null) => void>();
    const draw = (r: readonly FormRow[], pressFor: string) => <ModelRows label="Model" rows={r} value={providers.FREE} onPick={onPick} onEarly={onEarly} pressFor={pressFor} />;
    const view = render(draw(READING, 'one'));
    await userEvent.click(screen.getByRole('radio', { name: 'Claude' }));
    expect(onEarly).toHaveBeenLastCalledWith('Claude');
    view.rerender(draw(read('Claude', 'claude-code'), 'two'));
    expect(onPick).not.toHaveBeenCalled();
    expect(onEarly).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole('radio', { name: 'Hoody Free' })).toBeChecked();
  });

  it('another row pressed meanwhile is the newer choice', async () => {
    const { onPick, next } = list(READING);
    await userEvent.click(screen.getByRole('radio', { name: 'Gemini' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Hoody Free' }));
    next(read('Gemini', 'antigravity'));
    expect(onPick).toHaveBeenCalledExactlyOnceWith(providers.FREE);
  });

  it('connected with several models: none is chosen, the list says to pick one, and any row can be pressed', async () => {
    const { onPick, onEarly, next } = list(READING);
    await userEvent.click(screen.getByRole('radio', { name: 'ChatGPT' }));
    next(read('ChatGPT', null, ['openai/one', 'openai/two']));
    expect(onPick).not.toHaveBeenCalled();
    expect(screen.getByText(strings['row.pick'].replace('{{name}}', 'ChatGPT'))).toBeInTheDocument();
    for (const r of screen.getAllByRole('radio')) expect(r).not.toBeChecked();
    expect(onEarly).toHaveBeenLastCalledWith('ChatGPT');
    await userEvent.click(screen.getByRole('radio', { name: 'ChatGPT 2' }));
    expect(onPick).toHaveBeenCalledExactlyOnceWith('openai/two');
    expect(onEarly).toHaveBeenLastCalledWith(null);
  });

  it('a read that ends without an answer ends the wait: the row says so, nothing is chosen, and a later read does not choose it by itself', async () => {
    const { onPick, onEarly, next } = list(READING);
    await userEvent.click(screen.getByRole('radio', { name: 'Gemini' }));
    next(with_('unread'));
    expect(lineOf('Gemini')).toBe(strings['row.why.unread'].replace('{{name}}', 'Gemini'));
    expect(screen.getByRole('radio', { name: 'Hoody Free' })).toBeChecked();
    expect(onEarly).toHaveBeenLastCalledWith(null);
    next(read('Gemini', 'antigravity'));
    expect(onPick).not.toHaveBeenCalled();
  });

  it('pressed where it could not be read: the read this starts counts', async () => {
    const onPick = vi.fn<(spec: string) => void>();
    let answer: (r: readonly FormRow[]) => void = () => undefined;
    // As every caller has it: `looking` is on from the press that starts the read.
    function Computer() {
      const [rows, setRows] = useState<readonly FormRow[]>(with_('unread'));
      const [looking, setLooking] = useState(false);
      answer = (r) => { setRows(r); setLooking(false); };
      return <ModelRows label="Model" rows={rows} value={providers.FREE} onPick={onPick} onLook={() => setLooking(true)} looking={looking} />;
    }
    render(<Computer />);
    await userEvent.click(screen.getByRole('radio', { name: 'Gemini' }));
    expect(screen.getByRole('radio', { name: 'Gemini' })).toBeChecked();
    act(() => answer(read('Gemini', 'antigravity')));
    expect(onPick).toHaveBeenCalledExactlyOnceWith('antigravity');
  });

  it('pressed where it could not be read, and no read is out after it: the press waits for nothing, and the model in use stays', async () => {
    const { onPick, onEarly, next } = list(with_('unread'));
    await userEvent.click(screen.getByRole('radio', { name: 'Claude' }));
    expect(lineOf('Claude')).toBe(strings['row.why.unread'].replace('{{name}}', 'Claude'));
    // Nothing ever waited, so the caller's button is never told of it.
    expect(onEarly).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: 'Hoody Free' })).toBeChecked();
    next(read('Claude', 'claude-code'));
    expect(onPick).not.toHaveBeenCalled();
  });
});
