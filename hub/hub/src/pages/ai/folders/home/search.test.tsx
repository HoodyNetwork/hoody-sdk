// The search over a folder's chats: one for all three groups, by title or Bot, filled once by a link's ?q=, and only what is
// shown changes with it, never the count or the Bots of the folder.
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FolderAt } from '../data';
import type { ChatRow } from '../../parts/chats.logic';
import type { ChatsRead } from '../../parts/data';
import { mount } from '../../agents/routed';
import { useFolderChats, type FolderChats } from './parts';

const HERE = '/srv/relay';
const row = (key: string, title: string, o: Partial<ChatRow> = {}) => ({ key, sid: key, title, cwd: HERE, group: 'recent', at: 1, realm: 'global', ...o }) as unknown as ChatRow;
const ROWS = [
  row('a', 'Résumé of the relay', { at: 1 }),
  row('b', 'Deploy the relay', { group: 'needs' as ChatRow['group'] }),
  row('c', 'Tidy the logs', { mark: 'running', bot: 'Deployer' }),
  row('d', 'Name the release', { at: 5 }),
  row('e', 'Deploy somewhere else', { cwd: '/srv/other' }),
];
const at = { target: { project: { id: 'p1' }, container: { id: 'c1', name: 'atlas' } }, realm: 'global' } as unknown as FolderAt;

let mine: FolderChats;
function Probe({ rows }: { rows: ChatRow[] | undefined }) {
  mine = useFolderChats(at, { rows, refetch: vi.fn() } as unknown as ChatsRead, HERE, 'atlas', 'atlas');
  return <output>{[mine.needs, mine.works, mine.rest].map((g) => g.map((r) => r.key).join('')).join('|')}</output>;
}
const shown = () => screen.getByRole('status').textContent;
afterEach(cleanup);

describe('the search over the chats of a folder', () => {
  it('without words every chat of this folder stands in its group, the others by their last word', async () => {
    await mount(<Probe rows={ROWS} />, '/ai/f/x');
    expect(shown()).toBe('b|c|da');
    expect(mine.count).toBe(4);
  });

  it('narrows all three groups by title or Bot; the count and the Bots stay the folder\'s', async () => {
    await mount(<Probe rows={ROWS} />, '/ai/f/x');
    act(() => mine.setQuery(' DEPLOY '));
    expect(shown()).toBe('b|c|');
    expect([mine.query, mine.count, mine.bots]).toEqual([' DEPLOY ', 4, ['Deployer']]);
    act(() => mine.setQuery('nothing like it'));
    expect(shown()).toBe('||');
    act(() => mine.setQuery(''));
    expect(shown()).toBe('b|c|da');
  });

  it('a link\'s ?q= fills it and leaves the address', async () => {
    const { router } = await mount(<Probe rows={ROWS} />, '/ai/f/x?q=release');
    expect(shown()).toBe('||d');
    expect(mine.query).toBe('release');
    expect(router.state.location.search).not.toHaveProperty('q');
  });

  it('while the chats are read there is nothing, and no failure', async () => {
    await mount(<Probe rows={undefined} />, '/ai/f/x');
    expect([shown(), mine.count, mine.bots]).toEqual(['||', 0, []]);
  });
});
