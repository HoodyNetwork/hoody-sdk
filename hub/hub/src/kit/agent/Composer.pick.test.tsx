// Vitest: a note that asks for a computer in the top bar offers to pick it: one press, and "Send it now" beside it.
import { fireEvent, render, screen } from '@testing-library/react';
import { createRef, type RefObject } from 'react';
import { expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { Composer } from './Composer';

const mount = (shell: Partial<ShellData>) => {
  const data: ShellData = { realms: [], realmId: 'r1', computers: [{ id: 'c1', name: 'atlas' }, { id: 'c2', name: 'cedar' }], computerId: 'c1', setComputer: vi.fn(), ...shell };
  render(
    <ShellDataProvider value={data}>
      <Composer
        draft="And the logs?" setDraft={vi.fn()} inputRef={createRef<HTMLTextAreaElement>() as RefObject<HTMLTextAreaElement | null>} placeholder="Ask anything" max={4000} canSend onSend={vi.fn()}
        attachments={[]} onAddFiles={vi.fn()} onRemoveAttachment={vi.fn()} flash={false} onTyping={vi.fn()}
        notes={[{ key: 'send', text: 'Pick it in the top bar.', warn: true, pick: 'c2', sends: { label: 'Send it now', onPress: vi.fn() } }]}
      />
    </ShellDataProvider>,
  );
  return data;
};
const picks = () => screen.queryAllByRole('button', { name: /^Pick / }).map((b) => b.textContent);

it('one press picks the chat\'s computer in the top bar', () => {
  const data = mount({});
  expect(picks()).toEqual(['Pick cedar']);
  expect(screen.getByRole('button', { name: 'Send it now' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Pick cedar' }));
  expect(data.setComputer).toHaveBeenCalledExactlyOnceWith('c2');
});

it.each([
  ['it is picked already', { computerId: 'c2' }],
  ['the top bar does not list it', { computers: [{ id: 'c1', name: 'atlas' }] }],
] as const)('no button when %s: the sentence stands alone', (_why, shell) => {
  mount(shell);
  expect(picks()).toEqual([]);
  expect(screen.getByText('Pick it in the top bar.')).toBeInTheDocument();
});
