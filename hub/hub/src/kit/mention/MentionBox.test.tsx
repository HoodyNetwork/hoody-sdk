// "@" in a message box: the list over the computers, its keys, a press, the chips, and the words of the sent message.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useCallback, useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Composer } from '../agent/Composer';
import { SentText } from '../agent/SentMessage';
import agent from '../agent/Conversation.strings.en.json';
import { interpolate } from '../strings';
import mention from './strings.en.json';
import type { Mention } from './mention.pure';
import { mentionsIn, mentionsPacked } from './mention.pure';
import type { MentionHost } from './useMentionBox';

const NOVA = 'a'.repeat(24), BOREALIS = 'b'.repeat(24), ATLAS = 'c'.repeat(24);
const start = vi.fn();
let known: ReadonlyMap<string, Mention> = new Map();

function Box({ first = '', reading = false, late = false, lost }: { first?: string; reading?: boolean; late?: boolean; lost?: ReadonlyMap<string, Mention> }) {
  const [draft, setDraft] = useState(first);
  const [picked, setPicked] = useState<ReadonlyMap<string, Mention>>(new Map());
  known = picked;
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const want = useCallback(() => undefined, []);
  const host: MentionHost = {
    own: { id: NOVA, folder: '/home/user/app' }, recent: [], known: picked, want,
    computers: [{ id: NOVA, name: 'nova', state: 'running' }, { id: BOREALIS, name: 'borealis', state: 'running' }, { id: ATLAS, name: 'atlas', state: 'stopped', off: { why: 'Off', way: { label: 'Start', onPress: start } } }],
    folder: (c, dir) => (c === BOREALIS && dir === '/home/user/' ? [{ name: 'my plan.md', dir: false }] : c === NOVA ? [{ name: 'README.md', dir: false }, ...(late ? [{ name: 'Road.md', dir: false }] : [])] : []),
    things: (c, section) => (c === BOREALIS && section === 'notes' ? [{ id: 'n1', name: 'Roadmap', notebook: 'nb1' }, { id: 'n2', name: 'Roadmap', notebook: 'nb1' }] : reading ? 'reading' : []),
    home: () => '/home/user/',
    onPicked: (text, m) => setPicked((was) => new Map(was).set(text, m)),
    ...(lost ? { lost } : {}),
  };
  return (
    <Composer
      draft={draft} setDraft={setDraft} inputRef={inputRef} placeholder="Message" max={4000} canSend onSend={() => { sent(); }} notes={[]} attachments={[]}
      onRemoveAttachment={() => undefined} onAddFiles={() => undefined} flash={false} onTyping={() => undefined} mentions={host}
    />
  );
}
const sent = vi.fn();
const field = () => screen.getByRole<HTMLTextAreaElement>('combobox', { hidden: true });
const input = (): HTMLTextAreaElement => screen.queryByRole<HTMLTextAreaElement>('textbox') ?? field();
const type = (v: string) => act(() => { fireEvent.change(input(), { target: { value: v, selectionStart: v.length, selectionEnd: v.length } }); });
const key = (k: string) => act(() => { fireEvent.keyDown(input(), { key: k }); });
const rows = () => screen.queryAllByRole('option');
const row = (name: string) => rows().find((r) => within(r).queryByText(name)) as HTMLElement;

describe('"@" in a message box', () => {
  it('opens from the add menu, also after the box was left', async () => {
    render(<Box first="see" />);
    act(() => { input().focus(); });
    act(() => { input().blur(); });
    act(() => { fireEvent.click(screen.getByRole('button', { name: agent['agent.add'] })); });
    act(() => { fireEvent.click(screen.getByRole('menuitem', { name: new RegExp(mention.at) })); });
    await waitFor(() => expect(rows().length).toBeGreaterThan(0), { timeout: 4000 });
    expect(input().value).toBe('see @');
  });


  it('lists the computers and goes into one, to a note, and one step back', () => {
    render(<Box />);
    type('@');
    expect(rows().map((r) => r.textContent)).toEqual(expect.arrayContaining([expect.stringContaining('nova'), expect.stringContaining('borealis'), expect.stringContaining('atlas')]));
    act(() => { fireEvent.click(row('borealis')); });
    expect(input().value).toBe('@borealis/');
    act(() => { fireEvent.click(row('Notes')); });
    expect(input().value).toBe('@borealis/notes:');
    key('Backspace');
    expect(input().value).toBe('@borealis/');
    act(() => { fireEvent.click(row('Notes')); });
    key('Enter');
    // The thing's own name; the chip says where it is.
    expect(input().value).toBe('@Roadmap ');
    expect(screen.getByRole('list', { name: 'Mentioned' }).textContent).toContain('on borealis');
    expect(known.get('@Roadmap')).toMatchObject({ kind: 'note', id: 'n1', computer: { id: BOREALIS } });
    expect(sent).not.toHaveBeenCalled();
  });
  it('stays closed when the caret passes back through a finished mention', () => {
    render(<Box />);
    type('@borealis/notes:');
    key('Enter');
    expect(input().value).toBe('@Roadmap ');
    const caret = (at: number) => act(() => { input().setSelectionRange(at, at); fireEvent.select(input()); });
    caret(8);
    caret(7);
    caret(8);
    expect(rows()).toHaveLength(0);
    key('Enter');
    expect(sent).toHaveBeenCalledTimes(1);
    sent.mockClear();
  });
  it('opens no list in a box the person has left, whatever text comes into it', () => {
    render(<Box />);
    act(() => { input().focus(); });
    type('ask @');
    expect(rows().length).toBeGreaterThan(0);
    act(() => { input().blur(); });
    expect(rows()).toHaveLength(0);
    act(() => { fireEvent.change(input(), { target: { value: 'x @nova' } }); });
    act(() => { input().focus(); });
    type('ask @');
    expect(rows().length).toBeGreaterThan(0);
  });
  it('writes a name with a space in quotes and shows it as a chip that can be taken away', () => {
    render(<Box />);
    type('@borealis/home/user/my');
    key('Tab');
    expect(input().value).toBe('@"my plan.md" ');
    const chips = screen.getByRole('list', { name: 'Mentioned' });
    expect(chips.textContent).toContain('my plan.md');
    act(() => { fireEvent.click(within(chips).getByRole('button', { name: 'Remove my plan.md' })); });
    expect(input().value).toBe('');
    expect(screen.queryByRole('list', { name: 'Mentioned' })).toBeNull();
  });
  it('takes nothing of a computer that is off, and offers to start it', () => {
    render(<Box />);
    type('@atl');
    expect(row('atlas').getAttribute('aria-disabled')).toBe('true');
    key('Enter');
    expect(input().value).toBe('@atl');
    expect(start).not.toHaveBeenCalled();
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Start' })); });
    expect(start).toHaveBeenCalledTimes(1);
  });
  it('starts it with Enter only on the row the arrows went to, and says so there', () => {
    start.mockClear();
    render(<Box />);
    type('@');
    while (rows().findIndex((r) => r.id === input().getAttribute('aria-activedescendant')) !== rows().indexOf(row('atlas'))) key('ArrowDown');
    expect(row('atlas').textContent).toContain('Enter: Start');
    key('Tab');
    expect(start).not.toHaveBeenCalled();
    key('Enter');
    expect(start).toHaveBeenCalledTimes(1);
  });
  it('keeps the mark on its row when rows arrive over it', () => {
    const view = render(<Box late={false} />);
    type('@Road');
    const marked = () => rows().find((r) => r.getAttribute('aria-selected') === 'true')?.textContent;
    expect(marked()).toContain('Roadmap');
    view.rerender(<Box late />);
    expect(rows()[0]?.textContent).toContain('Road.md');
    expect(marked()).toContain('Roadmap');
  });
  it('holds Enter while the rows are on their way', () => {
    sent.mockClear();
    render(<Box reading />);
    type('read @zzz');
    key('Enter');
    expect(sent).not.toHaveBeenCalled();
    expect(input().value).toBe('read @zzz');
  });
  it('waits for a search only a moment: a computer that does not answer does not hold the message', () => {
    vi.useFakeTimers();
    try {
      sent.mockClear();
      render(<Box reading />);
      type('ask @bob');
      key('Enter');
      expect(sent).not.toHaveBeenCalled();
      act(() => { vi.advanceTimersByTime(1600); });
      key('Enter');
      expect(sent).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });
  it('opens nothing when the caret comes back to the end of a finished mention: Backspace takes it whole', () => {
    render(<Box />);
    type('see @borealis/notes:Road');
    key('Enter');
    expect(input().value).toBe('see @Roadmap ');
    // The space goes; what stands there is finished.
    type('see @Roadmap');
    expect(rows()).toHaveLength(0);
    key('Backspace');
    expect(input().value).toBe('see ');
  });
  it('keeps two notes of one title apart', () => {
    render(<Box />);
    type('@borealis/notes:Road');
    key('Enter');
    type(`${input().value}and @borealis/notes:Road`);
    act(() => { fireEvent.click(rows()[1] as HTMLElement); });
    expect(input().value).toBe('@Roadmap and @"Roadmap (2)" ');
    expect(known.get('@Roadmap')?.id).toBe('n1');
    expect(known.get('@"Roadmap (2)"')?.id).toBe('n2');
  });
  it('names the marked row for a screen reader and closes with Escape', () => {
    render(<Box />);
    type('@');
    key('ArrowDown');
    const at = input().getAttribute('aria-activedescendant');
    expect(rows()[1]?.id).toBe(at);
    key('Escape');
    expect(rows()).toHaveLength(0);
    expect(input().value).toBe('@');
  });
});

describe('a sent message', () => {
  it('shows its mentions in the words and not the list that went with it', () => {
    const m: Mention = { kind: 'file', computer: { id: BOREALIS, name: 'borealis' }, path: '/srv/plan.md', name: 'plan.md' };
    const words = 'Read @borealis/srv/plan.md first';
    render(<SentText text={mentionsPacked(words, mentionsIn(words, new Map([['@borealis/srv/plan.md', m]])))} />);
    expect(screen.getByTitle('File, on borealis: /srv/plan.md')).toBeTruthy();
    expect(document.body.textContent).toContain('Read ');
    expect(document.body.textContent).not.toContain('hoody files get');
  });
});

describe('mentions the agent will not get, because the realm of the chat does not have their computer', () => {
  const file = (path: string): Mention => ({ kind: 'file', name: path, computer: { id: BOREALIS, name: 'borealis' }, path });
  const lost = new Map([['@borealis/a.md', file('/a.md')], ['@borealis/b.md', file('/b.md')]]);
  const one = interpolate(mention.lost, { what: '@borealis/a.md' });

  it('names the one that stands in the draft', () => {
    render(<Box first="Read @borealis/a.md please" lost={lost} />);
    expect(screen.getByText(one)).toBeInTheDocument();
  });
  it('says how many when there are more', () => {
    render(<Box first="Compare @borealis/a.md and @borealis/b.md" lost={lost} />);
    expect(screen.getByText(interpolate(mention['lost.more'], { n: 2 }))).toBeInTheDocument();
  });
  it('says nothing once its words are taken out', () => {
    render(<Box first="Read this please" lost={lost} />);
    expect(screen.queryByText(one)).toBeNull();
  });
});
