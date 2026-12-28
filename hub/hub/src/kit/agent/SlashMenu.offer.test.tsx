// Vitest: a text in the "/" menu the host knows one thing to do with (a pasted link). That one thing is the whole menu, whatever
// the reads say, Enter takes it with the text whole, and the draft stays until it ends.
// drawn: what the menu shows for a pasted text and which row the keys stand on is only known with the box and its menu together
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Composer } from './Composer';
import type { ComposerSlash, SlashBack } from './slash';
import strings from './Conversation.strings.en.json';

const S = strings as Record<string, string>;
const LINK = 'https://github.com/atlas/skills/tree/main/changelog';
interface Got { query: string; back: SlashBack }

function Host({ slash, onSend }: { slash: ComposerSlash; onSend: () => void }) {
  const [draft, setDraft] = useState('');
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
const labels = () => within(list()!).getAllByRole('option').map((o) => o.textContent);
const type = (v: string) => fireEvent.change(box(), { target: { value: v } });
const key = (k: string) => fireEvent.keyDown(box(), { key: k });
function show(over: Partial<ComposerSlash> = {}) {
  const got: Got[] = [];
  const onSend = vi.fn();
  const slash: ComposerSlash = {
    items: [{ name: 'commit', description: 'Write a commit message' }],
    end: [{ key: 'new', label: () => 'New skill', onPick: () => {} }],
    offer: (q) => (q.startsWith('https://') ? { key: 'link', icon: 'link', label: () => 'Get it from this link', onPick: (query, back) => { got.push({ query, back }); } } : null),
    ...over,
  };
  render(<Host slash={slash} onSend={onSend} />);
  return { got, onSend };
}

describe('a text the host offers one thing for', () => {
  it('shows that alone, and Enter takes it with the text whole; the draft stays and nothing is sent', () => {
    const { got, onSend } = show();
    type('/' + LINK);
    expect(labels()).toEqual(['Get it from this link']);
    expect(screen.queryByRole('status')).toBeNull();
    key('Enter');
    expect(got.map((x) => x.query)).toEqual([LINK]);
    expect(box().value).toBe('/' + LINK);
    expect(onSend).not.toHaveBeenCalled();
    expect(list()).toBeNull();
  });

  it('is there while the list is read and when it could not be read', () => {
    show({ reading: true });
    type('/');
    type('/' + LINK);
    expect(labels()).toEqual(['Get it from this link']);
    expect(box()).toHaveAttribute('aria-activedescendant', within(list()!).getByRole('option').id);
  });

  it('takes a link pasted with the line break behind it, and what comes back stands in its place', () => {
    const { got } = show();
    type('/' + LINK + '\n');
    expect(labels()).toEqual(['Get it from this link']);
    key('Enter');
    expect(got[0]!.query).toBe(LINK);
    act(() => got[0]!.back('changelog'));
    expect(box().value).toBe('/changelog ');
  });

  it('handed back nothing, the menu offers it again', () => {
    const { got } = show();
    type('/' + LINK);
    fireEvent.click(within(list()!).getByRole('option'));
    act(() => got[0]!.back());
    expect(box().value).toBe('/' + LINK);
    expect(labels()).toEqual(['Get it from this link']);
  });

  it('any other text keeps the usual menu', () => {
    show();
    type('/co');
    expect(labels()).toEqual(['/commitWrite a commit message', 'New skill']);
    type('/etc/hosts');
    expect(labels()).toEqual(['New skill']);
  });
});
