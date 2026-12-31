// Vitest: New note on a create the store holds. Check again reads the notebook the held create went to (never the one
// the computer reports now), a hold kept without one is never read, a check begun on the store's hold needs that hold
// still there when its answer comes, and a hold let go elsewhere while the dialog is open gives the title back. A proven
// held create opens as the person's id in the notebook it went to (kept with the hold), never the current one's.
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Api, Settled } from '../api';
import type { HeldNote } from '../holds';
import strings from '../strings.en.json';
import type { Computer, SentNote } from '../types';
import { NewNote, type NewNoteProps } from './NewNote';

afterEach(cleanup);

const C: Computer = { id: 'c0a7150000000000000000a1', projectId: 'p1', name: 'atlas', state: 'running' };
const NB_A = 'a1a1a1a1a1a1a1a1a1a1a1a1';
const NB_B = 'b2b2b2b2b2b2b2b2b2b2b2b2';
const ME = { userId: 'f0f0f0f0f0f0f0f0f0f0f0f0', notebookId: NB_B, role: 'owner' };
const PLACE = { parentId: 'c3c3c3c3c3c3c3c3c3c3c3c3', section: 'Work' };
const UID_A = 'e5e5e5e5e5e5e5e5e5e5e5e5';
const HELD: HeldNote = { id: 'd4d4d4d4d4d4d4d4d4d4d4d4', parentId: PLACE.parentId, name: 'Q4 plan', nb: NB_A, uid: UID_A };
const matching = (sent: SentNote): Settled => ({ ok: true, body: { id: sent.id, type: 'page', parentId: sent.parentId, name: sent.name } });

function setup(held: HeldNote | null, node: Api['node']) {
  const api: Api = { load: async () => null, send: async () => ({ ok: false, err: { notSent: true } }), node, download: async () => 'failed' };
  const props: NewNoteProps = {
    api, computer: C, me: ME, place: PLACE, held,
    onClose: vi.fn(), onCreated: vi.fn(), onAdded: vi.fn(), onClaim: vi.fn(async () => true), onMove: vi.fn(async () => true),
    onAnswered: vi.fn(), onSettle: vi.fn(), onRelease: vi.fn(),
  };
  const r = render(<NewNote {...props} />);
  return { props, rerender: (p: Partial<NewNoteProps>) => r.rerender(<NewNote {...props} {...p} />) };
}

describe('New note: Check again on a held create', () => {
  it('reads the notebook the held create went to, not the one the computer reports now', async () => {
    const nbs: string[] = [];
    const { props } = setup(HELD, async (_c, nb, sent) => { nbs.push(nb); return matching(sent); });
    await userEvent.click(await screen.findByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(props.onCreated).toHaveBeenCalled());
    expect(nbs).toEqual([NB_A]);
    // Opened as the person in that notebook, never as the current notebook's user.
    expect(props.onCreated).toHaveBeenCalledWith(expect.objectContaining({ id: HELD.id }), UID_A, NB_A);
  });

  it('a hold kept with its notebook but without the person\'s id there is never read nor opened by a guess', async () => {
    const node = vi.fn<Api['node']>(async (_c, _nb, sent) => matching(sent));
    const { props } = setup({ id: HELD.id, parentId: HELD.parentId, name: HELD.name, nb: NB_A }, node);
    await userEvent.click(await screen.findByRole('button', { name: 'Check again' }));
    expect(await screen.findByText(strings['new.cantCheck'])).toBeInTheDocument();
    expect(node).not.toHaveBeenCalled();
    expect(props.onCreated).not.toHaveBeenCalled();
  });

  it('a hold kept with its notebook only, when Notes gives that same notebook now: read there and opened as its user', async () => {
    const nbs: string[] = [];
    const { props } = setup({ id: HELD.id, parentId: HELD.parentId, name: HELD.name, nb: ME.notebookId }, async (_c, nb, sent) => { nbs.push(nb); return matching(sent); });
    await userEvent.click(await screen.findByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(props.onCreated).toHaveBeenCalled());
    expect(nbs).toEqual([ME.notebookId]);
    expect(props.onCreated).toHaveBeenCalledWith(expect.objectContaining({ id: HELD.id }), ME.userId, ME.notebookId);
  });

  it('a create sent here holds the notebook and the person\'s id it went out under', async () => {
    const api: Api = { load: async () => null, send: async () => ({ ok: false, err: {} }), node: async () => ({ ok: false, err: {} }), download: async () => 'failed' };
    const onClaim = vi.fn(async () => true);
    render(<NewNote api={api} computer={C} me={ME} place={PLACE} held={null} onClose={vi.fn()} onCreated={vi.fn()} onAdded={vi.fn()} onClaim={onClaim} onMove={vi.fn(async () => true)} onAnswered={vi.fn()} onSettle={vi.fn()} onRelease={vi.fn()} />);
    await userEvent.type(screen.getByLabelText(strings['new.field']), 'Draft');
    await userEvent.click(screen.getByRole('button', { name: strings['new.create'] }));
    await waitFor(() => expect(onClaim).toHaveBeenCalled());
    expect(onClaim).toHaveBeenCalledWith(expect.objectContaining({ name: 'Draft', nb: NB_B, uid: ME.userId }));
  });

  it('a hold kept without its notebook is never read: it says so and stays held', async () => {
    const node = vi.fn<Api['node']>(async (_c, _nb, sent) => matching(sent));
    const { props } = setup({ id: HELD.id, parentId: HELD.parentId, name: HELD.name }, node);
    await userEvent.click(await screen.findByRole('button', { name: 'Check again' }));
    expect(await screen.findByText(strings['new.cantCheck'])).toBeInTheDocument();
    expect(node).not.toHaveBeenCalled();
    expect(props.onRelease).not.toHaveBeenCalled();
    expect(props.onCreated).not.toHaveBeenCalled();
  });

  it('a check begun on the store\'s hold whose hold is gone when the answer comes: the answer is dropped', async () => {
    let answer!: (v: Settled) => void;
    const { props, rerender } = setup(HELD, () => new Promise<Settled>((r) => { answer = r; }));
    await userEvent.click(await screen.findByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(answer).toBeDefined());
    rerender({ held: null });
    await act(async () => { answer(matching(HELD)); await new Promise((r) => setTimeout(r, 20)); });
    expect(props.onCreated).not.toHaveBeenCalled();
    expect(props.onAdded).not.toHaveBeenCalled();
    expect(props.onRelease).not.toHaveBeenCalled();
  });

  it('a hold let go elsewhere while the dialog is open: the title can be typed and Create is offered', async () => {
    const { rerender } = setup(HELD, async () => ({ ok: false, err: { kind: 'not_found', status: 404 } }));
    expect(await screen.findByLabelText(strings['new.field'])).toBeDisabled();
    rerender({ held: null });
    const field = await screen.findByLabelText(strings['new.field']);
    await waitFor(() => expect(field).toBeEnabled());
    await userEvent.type(field, 'Next');
    expect(field).toHaveValue('Next');
    expect(screen.getByRole('button', { name: strings['new.create'] })).toBeEnabled();
  });
});

describe('New note: this dialog\'s own unknown create', () => {
  const unknownApi = (): Api => ({ load: async () => null, send: async () => ({ ok: false, err: {} }), node: async () => ({ ok: false, err: {} }), download: async () => 'failed' });
  const open = () => {
    const props: NewNoteProps = {
      api: unknownApi(), computer: C, me: ME, place: PLACE, held: null,
      onClose: vi.fn(), onCreated: vi.fn(), onAdded: vi.fn(), onClaim: vi.fn(async () => true), onMove: vi.fn(async () => true),
      onAnswered: vi.fn(), onSettle: vi.fn(), onRelease: vi.fn(),
    };
    const r = render(<NewNote {...props} />);
    return { props, rerender: (p: Partial<NewNoteProps>) => r.rerender(<NewNote {...props} {...p} />) };
  };
  const sendUnknown = async (props: NewNoteProps) => {
    await userEvent.type(screen.getByLabelText(strings['new.field']), 'Draft');
    await userEvent.click(screen.getByRole('button', { name: strings['new.create'] }));
    await waitFor(() => expect(props.onAnswered).toHaveBeenCalled());
    return (props.onClaim as ReturnType<typeof vi.fn>).mock.calls[0]![0] as HeldNote;
  };

  it('kept by the store and then let go in another tab: the title can be typed again and Create is offered', async () => {
    const { props, rerender } = open();
    const sent = await sendUnknown(props);
    // The store holds it (its claim was kept), then another tab's Check again or Stop tracking lets it go.
    rerender({ held: { ...sent } });
    expect(await screen.findByLabelText(strings['new.field'])).toBeDisabled();
    rerender({ held: null });
    const field = await screen.findByLabelText(strings['new.field']);
    await waitFor(() => expect(field).toBeEnabled());
    expect(screen.getByRole('button', { name: strings['new.create'] })).toBeEnabled();
    expect(props.onRelease).not.toHaveBeenCalled();
  });

  it('kept by the store (the claim was confirmed) and let go before this dialog drew that hold: not locked for good', async () => {
    const { props, rerender } = open();
    await sendUnknown(props);
    // Another tab let the confirmed hold go between the unknown answer and this dialog's next look at the store.
    rerender({ held: null });
    const field = await screen.findByLabelText(strings['new.field']);
    await waitFor(() => expect(field).toBeEnabled());
    expect(screen.getByRole('button', { name: strings['new.create'] })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull();
    expect(props.onRelease).not.toHaveBeenCalled();
  });

  it('kept by the store and still held there: stays held here, Check again, no Create', async () => {
    const { props, rerender } = open();
    const sent = await sendUnknown(props);
    rerender({ held: { ...sent } });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.getByLabelText(strings['new.field'])).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['new.create'] })).toBeNull();
  });
});
