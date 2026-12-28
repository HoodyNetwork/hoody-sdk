// Vitest: the last line of the "/" menu ("New skill", "Manage skills") and the commands that are looked at before they are used.
// The line is always there, also when nothing matches, while the list is read and when it could not be read. It opens something
// beside the message: the draft stays as typed, and what was opened hands back either a finished command (written into the
// draft, never sent) or nothing (the menu is there again, one step back).
// drawn: which row the keys stand on and where the focus goes back to is only known with the box and its menu drawn together
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Composer } from './Composer';
import type { ComposerSlash, SlashBack, SlashCommand, SlashEnd } from './slash';
import strings from './Conversation.strings.en.json';

const S = strings as Record<string, string>;
const items: SlashCommand[] = [
  { name: 'commit', description: 'Write a commit message' },
  { name: 'review', description: 'Review the change' },
];
interface Opened { query: string; back: SlashBack }
function ends(opened: Opened[]): SlashEnd[] {
  return [
    { key: 'new', icon: 'plus', label: (q) => (q ? `New skill /${q}` : 'New skill'), onPick: (query, back) => { opened.push({ query, back }); } },
    { key: 'all', quiet: true, label: () => 'Manage skills', onPick: (query, back) => { opened.push({ query: `all:${query}`, back }); } },
  ];
}
function Host({ slash, onSend, start = '' }: { slash: ComposerSlash; onSend: () => void; start?: string }) {
  const [draft, setDraft] = useState(start);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  return (
    <Composer
      draft={draft} setDraft={setDraft} inputRef={inputRef} placeholder="Ask anything" max={4000} canSend={draft.trim() !== ''}
      onSend={onSend} notes={[]} attachments={[]} onRemoveAttachment={() => {}} flash={false} onTyping={() => {}} slash={slash}
    />
  );
}
const box = () => screen.getByRole('textbox', { name: S['agent.composer'] }) as HTMLTextAreaElement;
const list = () => screen.queryByRole('listbox', { name: S['agent.slashList'] });
const labels = () => within(list()!).getAllByRole('option').map((o) => o.querySelector('span span')!.textContent);
const active = () => {
  const id = box().getAttribute('aria-activedescendant');
  return id ? document.getElementById(id)?.querySelector('span span')?.textContent ?? null : null;
};
const type = (v: string) => fireEvent.change(box(), { target: { value: v } });
const key = (k: string, o: object = {}) => fireEvent.keyDown(box(), { key: k, ...o });
function show(over: Partial<ComposerSlash> = {}, start?: string) {
  const opened: Opened[] = [];
  const onSend = vi.fn();
  render(<Host slash={{ items, end: ends(opened), ...over }} onSend={onSend} start={start} />);
  return { opened, onSend };
}

describe('the last line of the "/" menu', () => {
  it('is there under the commands, and takes the typed words as the name', () => {
    show();
    type('/');
    expect(labels()).toEqual(['/commit', '/review', 'New skill', 'Manage skills']);
    type('/re');
    expect(labels()).toEqual(['/review', 'New skill /re', 'Manage skills']);
  });

  it('is there when nothing matches, while the list is read and when it could not be read', () => {
    show();
    type('/release-check');
    expect(labels()).toEqual(['New skill /release-check', 'Manage skills']);
    expect(screen.getByText(S['agent.slashNoMatch']!.replace('{{query}}', 'release-check'))).toBeTruthy();
    document.body.innerHTML = '';
    show({ items: [], reading: true });
    type('/');
    expect(labels()).toEqual(['New skill', 'Manage skills']);
    document.body.innerHTML = '';
    show({ items: [], failed: true });
    type('/');
    expect(labels()).toEqual(['New skill', 'Manage skills']);
  });

  it('the arrows reach it and go round; Enter opens it, keeps the draft and sends nothing', () => {
    const { opened, onSend } = show();
    type('/');
    key('ArrowUp');
    expect(active()).toBe('Manage skills');
    key('ArrowUp');
    expect(active()).toBe('New skill');
    key('Enter');
    expect(opened.map((o) => o.query)).toEqual(['']);
    expect(box().value).toBe('/');
    expect(onSend).not.toHaveBeenCalled();
    expect(list(), 'the menu makes room for what opened').toBeNull();
  });

  it('with no match Enter takes "New skill" with the typed name', () => {
    const { opened, onSend } = show();
    type('/release-check');
    expect(active()).toBe('New skill /release-check');
    key('Enter');
    expect(opened[0]!.query).toBe('release-check');
    expect(box().value).toBe('/release-check');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('Enter never takes it unasked: a path, a list still read or not read, and a command the host runs stay what they were', () => {
    const path = show();
    type('/etc/hosts');
    expect(active()).toBeNull();
    key('Enter');
    expect(path.opened).toEqual([]);
    expect(path.onSend).toHaveBeenCalledTimes(1);
    document.body.innerHTML = '';
    const failed = show({ items: [], failed: true });
    type('/deploy');
    key('Enter');
    expect(failed.opened).toEqual([]);
    expect(failed.onSend).toHaveBeenCalledTimes(1);
    document.body.innerHTML = '';
    const run = vi.fn();
    const host = show({ items: [{ name: 'exit', description: '', hidden: true, run }] });
    type('/exit');
    key('Enter');
    expect(run).toHaveBeenCalledTimes(1);
    expect(host.opened).toEqual([]);
  });

  it.each(['/etc/hosts', '/home/user/app/index.ts', '/foo please explain', '/README.md'])('"%s" and Enter goes out as typed: only one plain name can be a new skill', (text) => {
    const { opened, onSend } = show();
    type(text);
    expect(active()).toBeNull();
    key('Enter');
    expect(opened).toEqual([]);
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(box().value).toBe(text);
  });

  it('a click opens it too', () => {
    const { opened } = show();
    type('/re');
    fireEvent.click(within(list()!).getByRole('option', { name: 'New skill /re' }));
    expect(opened.map((o) => o.query)).toEqual(['re']);
  });

  it('handed back a name, the draft is that command, ready to send and not sent, with the focus in the box', () => {
    const { opened, onSend } = show();
    type('/release-check');
    key('Enter');
    act(() => opened[0]!.back('release-check'));
    expect(box().value).toBe('/release-check ');
    expect(document.activeElement).toBe(box());
    expect(list()).toBeNull();
    expect(onSend).not.toHaveBeenCalled();
  });

  it('words written meanwhile stay: the command goes before them', () => {
    const { opened } = show();
    type('/');
    key('ArrowUp'); key('ArrowUp'); key('Enter');
    type('check the shop');
    act(() => opened[0]!.back('release-check'));
    expect(box().value).toBe('/release-check check the shop');
  });

  it('handed back nothing (Escape), the menu is there again with the draft as it was; the next Escape closes the menu', () => {
    const { opened } = show();
    type('/re');
    key('ArrowDown'); key('Enter');
    expect(list()).toBeNull();
    act(() => opened[0]!.back());
    expect(labels()).toEqual(['/review', 'New skill /re', 'Manage skills']);
    key('Escape');
    expect(list()).toBeNull();
    expect(box().value).toBe('/re');
  });
});

describe('a command that is looked at first', () => {
  const look = (opened: SlashBack[]): SlashCommand => ({ name: 'deploy-check', description: 'Check a deploy.', mark: 'Not trusted', why: 'Agents see only its name.', look: (back) => { opened.push(back); } });
  it('says what its mark means and opens instead of writing; handed back its name, it is in the draft', () => {
    const opened: SlashBack[] = [];
    show({ items: [look(opened)] });
    type('/dep');
    const row = within(list()!).getAllByRole('option')[0]!;
    expect(row.textContent).toContain('Not trusted');
    expect(row.textContent).toContain('Agents see only its name.');
    key('Enter');
    expect(opened).toHaveLength(1);
    expect(box().value).toBe('/dep');
    act(() => opened[0]!('deploy-check'));
    expect(box().value).toBe('/deploy-check ');
  });
  it('typed whole and sent, it goes as typed: nothing is blocked', () => {
    const opened: SlashBack[] = [];
    const { onSend } = show({ items: [look(opened)] });
    type('/deploy-check now');
    key('Enter');
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(opened).toEqual([]);
  });
});
