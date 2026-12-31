// A new section that Notes refuses because it wants a sign-in of its own: the sentence says "Open Notes", and that press stands in it.
import { render, screen, userEvent } from '@app/testing';
import { expect, it, vi } from 'vitest';
import type { Api } from './api';
import { NewSection } from './parts/NewSection';
import strings from './strings.en.json';
import type { Computer } from './types';

const atlas = { id: 'c0a7150000000000000000a1', projectId: 'b0a7150000000000000000a1', serverName: 'n12', name: 'atlas', state: 'running' } as Computer;
const answer = (status: number, kind: string, code?: string) => ({
  load: async () => null, node: async () => ({ ok: false, err: {} }), send: async () => ({ ok: false, err: {} }), download: async () => 'saved',
  addSection: async () => ({ ok: false as const, err: { kind, status, ...(code ? { code, data: { code, message: 'x' } } : {}) } }),
}) as unknown as Api;
const press = async (api: Api) => {
  render(<NewSection api={api} computer={atlas} nb="nb" onMade={() => undefined} onClose={() => undefined} />);
  await userEvent.type(screen.getByRole('textbox', { name: strings['section.name'] }), 'Ideas');
  await userEvent.click(screen.getByRole('button', { name: strings['new.create'] }));
};

it('protected: Open Notes stands behind the words and opens that computer\'s Notes', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  await press(answer(403, 'private'));
  expect(await screen.findByText(strings['section.protected'])).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: strings['action.openNotes'] }));
  expect(open).toHaveBeenCalledTimes(1);
  expect(String(open.mock.calls[0]![0])).toContain('notes-1');
  open.mockRestore();
});

it('another refusal offers no such press', async () => {
  await press(answer(400, 'bad_request', 'bad_request'));
  expect(await screen.findByText(strings['section.refused'])).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: strings['action.openNotes'] })).toBeNull();
});
