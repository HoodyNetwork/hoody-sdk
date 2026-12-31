// A note beside a chat, and its name for the chat: only what its own Notes answers, and a plain sentence for one that is not there.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from '../data';
import type { NotesApi, Settled } from '../api';
import type { NoteFrameProps } from './NoteFrame';

const N = 'a1b2c3d4e5f6a7b8c9d0e1f1', NB = 'b2c3d4e5f6a7b8c9d0e1f2a3', USER = 'a1b2c3d4e5f6a7b8c9d0e1f2';
const api = vi.hoisted(() => ({ load: vi.fn(), present: vi.fn() }));
vi.mock('../data', async (orig) => ({ ...(await orig<typeof Data>()), notesApi: () => api as unknown as NotesApi }));
vi.mock('./NoteFrame', () => ({ NoteFrame: (p: NoteFrameProps) => <div data-testid="frame" data-src={p.src} data-tab={p.tabUrl}>{p.title}</div> }));
vi.mock('./NewNote.pure', () => ({ notesUrl: () => 'https://p-c-notes-1.sg1.computers.cloud.test' }));
import { noteName } from '../noteName';
import { NoteBeside } from './NoteBeside';

const atlas = { id: 'c0a7150000000000000000a1', project: 'p1', name: 'atlas', server: 'sg1' };
const refused = (status: number, code: string): Settled => ({ ok: false, err: { kind: status === 404 ? 'not_found' : 'private', status, code, data: { code, message: code } } as never });
const there: Settled = { ok: true, body: { id: N, type: 'page', name: 'Welcome' } };

beforeEach(() => {
  api.load.mockReset().mockResolvedValue({ state: 'ok', me: { userId: USER, notebookId: NB, role: 'owner' }, recent: { items: [], partial: false, create: null } });
  api.present.mockReset().mockResolvedValue(there);
});
afterEach(cleanup);
const show = async (notebook?: string) => {
  render(<NoteBeside computer={atlas} notebook={notebook} id={N} name="Welcome" />);
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};

describe('the note beside a chat', () => {
  it('shows the frame of exactly this note, embedded, and asks before it does', async () => {
    await show(NB);
    expect(api.present).toHaveBeenCalledWith(expect.objectContaining({ id: atlas.id, projectId: 'p1', serverName: 'sg1' }), NB, N);
    const at = screen.getByTestId('frame');
    expect(at.dataset.src).toContain(N);
    expect(at.dataset.src).toContain(USER);
    expect(at.dataset.tab).not.toBe(at.dataset.src);
  });
  it('without a notebook it takes the one this person has there', async () => {
    await show();
    expect(api.present).toHaveBeenCalledWith(expect.anything(), NB, N);
  });
  it('deleted: a sentence, no frame and nothing to press', async () => {
    api.present.mockResolvedValue(refused(404, 'not_found'));
    await show(NB);
    expect(screen.queryByTestId('frame')).toBeNull();
    expect(screen.getByText('This note is gone')).toBeTruthy();
  });
  it('no access: the same sentence', async () => {
    api.present.mockResolvedValue(refused(403, 'forbidden'));
    await show(NB);
    expect(screen.queryByTestId('frame')).toBeNull();
    expect(screen.getByText('This note is gone')).toBeTruthy();
  });
  it('Notes does not answer: it says so, and Try again asks again', async () => {
    api.load.mockResolvedValueOnce({ state: 'unreachable' });
    await show(NB);
    expect(screen.queryByTestId('frame')).toBeNull();
    fireEvent.click(screen.getByRole('button'));
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(screen.getByTestId('frame')).toBeTruthy();
  });
});

describe('noteName', () => {
  it('is the title Notes gives, with the notebook of the command or the own one', async () => {
    expect(await noteName(atlas, NB, N)).toBe('Welcome');
    expect(api.load).not.toHaveBeenCalled();
    expect(await noteName(atlas, undefined, N)).toBe('Welcome');
    expect(api.present).toHaveBeenLastCalledWith(expect.anything(), NB, N);
  });
  it('none for a deleted note, no access, another node, another id, no title or an odd id', async () => {
    for (const r of [refused(404, 'not_found'), refused(403, 'forbidden'), { ok: true, body: { id: N, type: 'section', name: 'Personal' } }, { ok: true, body: { id: 'other', type: 'page', name: 'Welcome' } }, { ok: true, body: { id: N, type: 'page', name: '' } }]) {
      api.present.mockResolvedValue(r as Settled);
      expect(await noteName(atlas, NB, N)).toBeNull();
    }
    api.present.mockClear();
    expect(await noteName(atlas, NB, '../x')).toBeNull();
    expect(api.present).not.toHaveBeenCalled();
  });
  it('not answered is not "none": it throws, so it can be asked again', async () => {
    api.present.mockResolvedValue({ ok: false, err: { kind: 'unavailable', status: 502 } } as Settled);
    await expect(noteName(atlas, NB, N)).rejects.toThrow();
    api.load.mockResolvedValue({ state: 'unreachable' });
    await expect(noteName(atlas, undefined, N)).rejects.toThrow();
  });
  it('many notes asked for at once look at their computer once; the next question looks again', async () => {
    await Promise.all([noteName(atlas, undefined, N), noteName(atlas, undefined, N), noteName(atlas, undefined, N)]);
    expect(api.load).toHaveBeenCalledTimes(1);
    expect(api.present).toHaveBeenCalledTimes(3);
    await noteName(atlas, undefined, N);
    expect(api.load).toHaveBeenCalledTimes(2);
  });
  it('a computer whose Notes was never used is not set up by asking', async () => {
    api.load.mockResolvedValue({ state: 'ok', me: null, recent: { items: [], partial: false, create: null } });
    expect(await noteName(atlas, undefined, N)).toBeNull();
    expect(api.load.mock.calls[0]?.[1]).toBeUndefined();
    expect(api.present).not.toHaveBeenCalled();
  });
});
