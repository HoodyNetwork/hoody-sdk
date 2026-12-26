// Vitest: the Code tab's save and reload are bound to what they were pressed for.
// A save binds the computer shown at the press, the text and the read it was edited from; the editor is read-only from the press
// to the answer; a reload installs only its own fresh answer; a Check goes through the shared opcheck (the held send's computer,
// the one settle parser, the hold freed before the banner ends); a changed draft survives opening another script.
import { act, renderHook } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as DataModule from '../data';

const PATH = 'default/1/a.ts';
const A = { container: { id: 'c1' }, project: { id: 'p1' } };
const B = { container: { id: 'c2' }, project: { id: 'p1' } };
const AT = '2026-11-23T00:00:00.000Z';

type Row = { hold: string; at: number; identity: { path: string; opId?: string }; target: typeof A; account: string };
const w = {
  shown: A as typeof A,
  file: { revision: 'r1', content: 'export default 1;\n' } as { revision: string | null; content: string },
  /** The next fresh read: a promise the test resolves (null: the read fails). */
  read: null as null | Promise<{ revision: string | null; content: string } | Record<string, never> | null>,
  validate: null as null | Promise<unknown>,
  writes: [] as Array<Record<string, unknown>>,
  validates: [] as Array<Record<string, unknown>>,
  writeAnswer: (_v: Record<string, unknown>): Record<string, unknown> => ({ outcome: 'done' }),
  /** While set, a write's answer waits for it. */
  writeGate: null as null | Promise<void>,
  held: [] as Row[],
  frees: [] as Array<{ how: string; hold: unknown }>,
  freeGate: null as null | Promise<void>,
  /** What core answers a free (false: the hold changed or is gone, nothing freed). */
  freeOk: true,
  settles: [] as Array<Record<string, unknown>>,
  settleAnswer: (_v: Record<string, unknown>): unknown => null,
  settleHold: undefined as string | undefined,
  readBacks: [] as unknown[],
  reads: 0,
};
const drop = (hold: unknown) => { w.held = w.held.filter((r) => r.hold !== hold); };
const free = (how: string) => async (_vars: unknown, hold: unknown) => {
  w.frees.push({ how, hold });
  if (w.freeGate) await w.freeGate;
  if (!w.freeOk) return false;
  drop(hold);
  return true;
};
const mut = () => ({
  get pending() { return w.held.length > 0; },
  isPending: false,
  mutateAsync: async (v: Record<string, unknown>) => {
    w.writes.push(v);
    if (w.writeGate) await w.writeGate;
    const r = w.writeAnswer(v);
    if (r.outcome === 'pending' && typeof r.hold === 'string' && !w.held.some((h) => h.hold === r.hold)) w.held.push({ hold: r.hold, at: 1, identity: { path: PATH, opId: v.opId as string }, target: v.target as typeof A, account: 'u' });
    return r;
  },
  held: () => w.held as never,
  readBack: async () => false,
  complete: free('complete'),
  discard: free('discard'),
  settle: async (_v: unknown, hold: unknown) => { drop(hold); return true; },
  dismissHeld: async (row: { hold: unknown }) => { drop(row.hold); return true; },
});
const write = mut();
const restore = { ...mut(), held: () => [] as never, get pending() { return false; } };
const fileData = () => w.file;

vi.mock('../data', async (orig) => {
  const real = await orig<typeof DataModule>();
  return {
    settleAnswerFor: real.settleAnswerFor,
    sameComputer: real.sameComputer,
    useScriptsTarget: () => w.shown,
    useFile: () => ({
      data: fileData(),
      isPending: false,
      isError: false,
      refetch: async () => {
        w.reads += 1;
        const next = (w.read ? await w.read : w.file) as typeof w.file | null;
        if (!next) return { isError: true, data: { [ID]: w.file } };
        w.file = next;
        return { isError: false, data: { [ID]: next } };
      },
    }),
    useVersions: () => ({ refetch: async () => undefined, data: undefined }),
    useValidate: () => ({ mutateAsync: async (v: Record<string, unknown>) => { w.validates.push(v); return w.validate ? w.validate : { data: { verdict: 'ready' } }; } }),
    useWrite: () => write,
    useRestore: () => restore,
    useSettle: () => ({
      mutateAsync: async (v: Record<string, unknown>) => { w.settles.push(v); return { data: w.settleAnswer(v) }; },
      holdOf: async () => w.settleHold,
      readBack: async (o: unknown) => { w.readBacks.push(o); return true; },
    }),
  };
});

const ID = 'atlas.00a1~a.ts';
import { useEditor, useUnsavedCode, type DraftStore } from './useEditor';

const item = { id: ID, compId: 'c1', compName: 'atlas', compHandle: 'atlas.00a1', path: PATH, name: 'a', route: '/a', description: '', managed: false } as never;
const comp = { id: 'c1', caps: { revisions: true, history: false }, instances: [] } as never;
const t = ((k: string) => k) as never;
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
const open = <T,>() => { let res!: (v: T) => void; const p = new Promise<T>((r) => { res = r; }); return { p, res }; };
const committed = (v: Record<string, unknown>) => ({ opId: v.opId, state: 'committed', revision: 'r2', at: AT });

beforeEach(() => {
  Object.assign(w, { shown: A, file: { revision: 'r1', content: 'export default 1;\n' }, read: null, validate: null, writes: [], validates: [], writeAnswer: () => ({ outcome: 'done' }), writeGate: null, held: [], frees: [], freeGate: null, freeOk: true, reads: 0, settles: [], settleAnswer: () => null, settleHold: undefined, readBacks: [] });
});

describe('a save is bound to the computer shown at its press', () => {
  it('validates and writes on that computer, with its target', async () => {
    const { result } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('export default 2;\n'); });
    await act(async () => { await result.current.save(); });
    expect(w.validates[0]).toMatchObject({ target: A });
    expect(w.writes[0]).toMatchObject({ compId: 'c1', target: A, ifRevision: 'r1' });
  });

  it('a switch to another computer while validation is out sends no write', async () => {
    const v = open<unknown>();
    w.validate = v.p;
    const { result, rerender } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('export default 2;\n'); });
    let saving!: Promise<void>;
    await act(async () => { saving = result.current.save(); await flush(); });
    w.shown = B;
    rerender();
    await act(async () => { v.res({ data: { verdict: 'ready' } }); await saving; });
    expect(w.writes).toEqual([]);
    expect(result.current.note).toEqual({ kind: 'not_sent', text: 'code.notShown' });
    expect(result.current.text).toBe('export default 2;\n');
  });

  it('a press while another computer is shown sends nothing at all', async () => {
    w.shown = B;
    const { result } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('export default 2;\n'); });
    await act(async () => { await result.current.save(); });
    expect(w.validates).toEqual([]);
    expect(w.writes).toEqual([]);
  });
});

describe('the draft keeps the read it was edited from', () => {
  it('a newer read does not move a changed draft\'s revision: Save sends the base it was edited from', async () => {
    const { result, rerender } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('export default 2;\n'); });
    // Settings changed a magic comment: the file query reads r2.
    w.file = { revision: 'r2', content: '// @description x\nexport default 1;\n' };
    rerender();
    await act(async () => { await flush(); });
    expect(result.current.text).toBe('export default 2;\n');
    await act(async () => { await result.current.save(); });
    expect(w.writes[0]).toMatchObject({ ifRevision: 'r1' });
  });

  it('a read without a revision on a computer that checks them is no editable base: not on first load, not on a later read', async () => {
    w.file = { revision: null, content: 'export default 9;\n' };
    const first = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { await flush(); });
    expect(first.result.current.text).toBeNull();
    first.unmount();
    w.file = { revision: 'r1', content: 'export default 1;\n' };
    const { result, rerender } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { await flush(); });
    expect(result.current.text).toBe('export default 1;\n');
    // A passive refresh that answers text only: the clean draft keeps its own base, so Save still checks r1 (never create-only).
    w.file = { revision: null, content: 'export default 5;\n' };
    rerender();
    await act(async () => { await flush(); });
    expect(result.current.text).toBe('export default 1;\n');
    await act(async () => { result.current.setText('export default 6;\n'); });
    await act(async () => { await result.current.save(); });
    expect(w.writes[0]).toMatchObject({ ifRevision: 'r1' });
  });

  it('a newer read replaces a draft nobody changed, and Save then sends its revision', async () => {
    const { result, rerender } = renderHook(() => useEditor(item, comp, () => undefined, t));
    w.file = { revision: 'r2', content: 'export default 5;\n' };
    rerender();
    await act(async () => { await flush(); });
    expect(result.current.text).toBe('export default 5;\n');
    expect(result.current.dirty).toBe(false);
    await act(async () => { result.current.setText('export default 6;\n'); });
    await act(async () => { await result.current.save(); });
    expect(w.writes[0]).toMatchObject({ ifRevision: 'r2' });
  });

  it('Keep mine takes the fresh read as the base and keeps the text', async () => {
    const { result } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('mine\n'); });
    w.read = Promise.resolve({ revision: 'r3', content: 'theirs\n' });
    await act(async () => { await result.current.keepMine(); });
    expect(result.current.text).toBe('mine\n');
    await act(async () => { await result.current.save(); });
    expect(w.writes[0]).toMatchObject({ ifRevision: 'r3', content: 'mine\n' });
  });
});

describe('the editor is read-only from the press to the answer', () => {
  it('locked while validation is out; the saved text is what the editor then shows', async () => {
    const v = open<unknown>();
    w.validate = v.p;
    const { result } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('export default 2;\n'); });
    let saving!: Promise<void>;
    await act(async () => { saving = result.current.save(); await flush(); });
    expect(result.current.locked).toBe(true);
    w.read = Promise.resolve({ revision: 'r2', content: 'export default 2;\n' });
    await act(async () => { v.res({ data: { verdict: 'ready' } }); await saving; });
    expect(result.current.locked).toBe(false);
    expect(result.current.text).toBe('export default 2;\n');
    expect(result.current.dirty).toBe(false);
  });
});

describe('a reload installs its own fresh answer, never the cached file', () => {
  it('Load the saved version waits for the fresh read: the cached file never fills the editor meanwhile', async () => {
    w.writeAnswer = () => ({ outcome: 'stale', code: 'REVISION_MISMATCH' });
    const { result } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('mine\n'); });
    const r = open<{ revision: string; content: string } | null>();
    w.read = r.p;
    let loading!: Promise<void>;
    await act(async () => { loading = result.current.loadTheirs(); await flush(); });
    // The query still holds r1 (cached): the editor keeps the person's text, read-only, until the fresh answer.
    expect(result.current.text).toBe('mine\n');
    expect(result.current.locked).toBe(true);
    await act(async () => { r.res({ revision: 'r9', content: 'theirs\n' }); await loading; });
    expect(result.current.text).toBe('theirs\n');
    expect(result.current.dirty).toBe(false);
  });

  it('a fresh read that fails keeps the draft and the conflict', async () => {
    w.writeAnswer = () => ({ outcome: 'failed', code: 'REVISION_MISMATCH' });
    const { result } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('mine\n'); });
    await act(async () => { await result.current.save(); });
    const conflictBefore = result.current.conflict;
    w.read = Promise.resolve(null);
    await act(async () => { await result.current.loadTheirs(); });
    expect(result.current.text).toBe('mine\n');
    expect(result.current.conflict).toBe(conflictBefore);
    expect(result.current.locked).toBe(false);
  });

  it('after a save, a slow fresh read leaves the saved text, then installs the fresh one clean', async () => {
    const { result } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('export default 2;\n'); });
    const r = open<{ revision: string; content: string } | null>();
    w.read = r.p;
    let saving!: Promise<void>;
    await act(async () => { saving = result.current.save(); await flush(); });
    expect(result.current.text).toBe('export default 2;\n');
    await act(async () => { r.res({ revision: 'r2', content: 'export default 2;\n' }); await saving; });
    expect(result.current.text).toBe('export default 2;\n');
    expect(result.current.dirty).toBe(false);
  });
});

describe('a save that went through but could not be read back', () => {
  it('says so, and the first read that holds the saved text makes the draft clean on that read\'s revision', async () => {
    const { result, rerender } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('export default 2;\n'); });
    w.read = Promise.resolve(null);
    await act(async () => { await result.current.save(); });
    expect(w.writes).toHaveLength(1);
    expect(result.current.note).toMatchObject({ kind: 'stale', text: 'code.savedNotRead' });
    expect(result.current.text).toBe('export default 2;\n');
    // A later read (a poll, a refresh) of the saved file: it becomes the base, the editor is clean and the note goes.
    w.file = { revision: 'r2', content: 'export default 2;\n' };
    w.read = null;
    rerender();
    await act(async () => { await flush(); });
    expect(result.current.dirty).toBe(false);
    expect(result.current.note).toBeNull();
    await act(async () => { result.current.setText('export default 3;\n'); });
    await act(async () => { await result.current.save(); });
    expect(w.writes[1]).toMatchObject({ ifRevision: 'r2', content: 'export default 3;\n' });
  });

  it('a later read of other text (another writer\'s) leaves the draft as it is: still not clean', async () => {
    const { result, rerender } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('export default 2;\n'); });
    w.read = Promise.resolve(null);
    await act(async () => { await result.current.save(); });
    w.file = { revision: 'r3', content: 'export default 9;\n' };
    rerender();
    await act(async () => { await flush(); });
    expect(result.current.text).toBe('export default 2;\n');
    expect(result.current.dirty).toBe(true);
  });
});

describe('a refused retry is never paired with the earlier hold', () => {
  it('a press core refuses behind an earlier hold records nothing: Check fences no op and frees no hold', async () => {
    // The earlier send of this path is held on another computer (this view does not show it); core refuses this press for it.
    w.writeAnswer = () => ({ outcome: 'not_sent', code: 'READ_BACK_FIRST', hold: 'h-old' });
    const { result } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('export default 2;\n'); });
    await act(async () => { await result.current.save(); });
    w.settleAnswer = (v) => ({ opId: v.opId, state: 'fenced', at: AT });
    await act(async () => { await result.current.check(); });
    expect(w.settles).toEqual([]);
    expect(w.frees).toEqual([]);
    expect(result.current.note?.kind).toBe('pending');
  });
});

describe('the editor\'s Check is the shared one', () => {
  const pendingSave = async () => {
    w.writeAnswer = (v) => ({ outcome: 'pending', hold: `h-${String(v.opId)}` });
    const hook = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { hook.result.current.setText('export default 2;\n'); });
    await act(async () => { await hook.result.current.save(); });
    return hook;
  };

  for (const [label, answer] of [
    ['a bare committed', () => ({ state: 'committed' })],
    ['committed without its time', (v: Record<string, unknown>) => ({ opId: v.opId, state: 'committed', revision: 'r2' })],
    ['committed for another op', () => ({ opId: 'f00000000000000000000000000000f0', state: 'committed', revision: 'r2', at: AT })],
    ['state and outcome that disagree', (v: Record<string, unknown>) => ({ opId: v.opId, state: 'committed', outcome: 'fenced', revision: 'r2', at: AT })],
    ['refused without its code', (v: Record<string, unknown>) => ({ opId: v.opId, state: 'refused', at: AT })],
  ] as const) {
    it(`${label} proves nothing: the hold stays and the note is pending`, async () => {
      const { result } = await pendingSave();
      w.settleAnswer = answer as (v: Record<string, unknown>) => unknown;
      await act(async () => { await result.current.check(); });
      expect(w.frees).toEqual([]);
      expect(w.held).toHaveLength(1);
      expect(result.current.note?.kind).toBe('pending');
      expect(result.current.locked).toBe(true);
    });
  }

  it('asks the computer the send was made on after a switch, reads its own lost settle back first, and frees before it ends', async () => {
    const { result, rerender } = await pendingSave();
    w.shown = B;
    rerender();
    w.settleHold = 'settle-hold-1';
    w.settleAnswer = committed;
    const gate = open<void>();
    w.freeGate = gate.p;
    let checking!: Promise<void>;
    await act(async () => { checking = result.current.check(); await flush(); });
    expect(w.readBacks).toEqual([{ hold: 'settle-hold-1' }]);
    expect(w.settles[0]).toMatchObject({ target: A, opId: w.writes[0]?.opId });
    expect(w.frees).toEqual([{ how: 'complete', hold: `h-${String(w.writes[0]?.opId)}` }]);
    // The banner does not end before the hold is freed.
    expect(result.current.locked).toBe(true);
    await act(async () => { gate.res(); await checking; });
    expect(result.current.locked).toBe(false);
  });
});

describe('a changed draft survives opening another script', () => {
  it('the page keeps it by computer and path; returning restores it, still against its base', async () => {
    const drafts: DraftStore = new Map();
    const first = renderHook(() => useEditor(item, comp, () => undefined, t, drafts));
    await act(async () => { first.result.current.setText('unsaved\n'); });
    first.unmount();
    w.file = { revision: 'r2', content: 'export default 7;\n' };
    const back = renderHook(() => useEditor(item, comp, () => undefined, t, drafts));
    await act(async () => { await flush(); });
    expect(back.result.current.text).toBe('unsaved\n');
    expect(back.result.current.dirty).toBe(true);
    await act(async () => { await back.result.current.save(); });
    expect(w.writes[0]).toMatchObject({ ifRevision: 'r1', content: 'unsaved\n' });
  });

  it('a clean draft is not kept', async () => {
    const drafts: DraftStore = new Map();
    const first = renderHook(() => useEditor(item, comp, () => undefined, t, drafts));
    await act(async () => { first.result.current.setText('x\n'); });
    await act(async () => { first.result.current.discard(); });
    first.unmount();
    expect(drafts.size).toBe(0);
  });
});

describe('a save whose answer comes after another script was opened', () => {
  /** Saves "2" and opens another script while the write is out. `answer` lets the write through: the computer stores the text. */
  async function saveAndLeave(outcome: 'done' | 'failed' = 'done') {
    const drafts: DraftStore = new Map();
    const page = renderHook(() => useUnsavedCode());
    const editor = () => renderHook(() => useEditor(item, comp, () => undefined, t, drafts, page.result.current.tell));
    const gate = open<undefined>();
    w.writeGate = gate.p;
    w.writeAnswer = (v) => {
      if (outcome === 'done') w.file = { revision: 'r2', content: v.content as string };
      return { outcome };
    };
    const first = editor();
    await act(async () => { first.result.current.setText('export default 2;\n'); });
    await act(async () => { void first.result.current.save(); await flush(); });
    expect(w.writes).toHaveLength(1);
    const answer = () => act(async () => { gate.res(undefined); await flush(); });
    return { drafts, page, editor, first, answer };
  }

  it('it went through: nothing is unsaved, and the script opens with what was saved', async () => {
    const { drafts, page, editor, first, answer } = await saveAndLeave();
    first.unmount();
    expect(page.result.current.any).toBe(true);
    await answer();
    expect(page.result.current.any).toBe(false);
    expect(drafts.size).toBe(0);
    const back = editor();
    await act(async () => { await flush(); });
    expect(back.result.current.text).toBe('export default 2;\n');
    expect(back.result.current.dirty).toBe(false);
    await act(async () => { back.result.current.setText('export default 3;\n'); });
    await act(async () => { await back.result.current.save(); });
    expect(w.writes[1]).toMatchObject({ ifRevision: 'r2', content: 'export default 3;\n' });
  });

  it('it did not go through: the code is kept and still unsaved', async () => {
    const { page, editor, first, answer } = await saveAndLeave('failed');
    first.unmount();
    await answer();
    expect(page.result.current.any).toBe(true);
    const back = editor();
    await act(async () => { await flush(); });
    expect(back.result.current.text).toBe('export default 2;\n');
    expect(back.result.current.dirty).toBe(true);
  });

  it('opened again before the answer: the next read makes it clean', async () => {
    const { page, editor, first, answer } = await saveAndLeave();
    first.unmount();
    const back = editor();
    await act(async () => { await flush(); });
    expect(back.result.current.dirty).toBe(true);
    await answer();
    back.rerender();
    await act(async () => { await flush(); });
    expect(back.result.current.text).toBe('export default 2;\n');
    expect(back.result.current.dirty).toBe(false);
    expect(page.result.current.any).toBe(false);
  });

  it('opened again and typed on before the answer: what was typed stays, and leaving still asks', async () => {
    const { page, editor, first, answer } = await saveAndLeave();
    first.unmount();
    const back = editor();
    await act(async () => { back.result.current.setText('export default 2; // more\n'); });
    await answer();
    back.rerender();
    await act(async () => { await flush(); });
    expect(back.result.current.text).toBe('export default 2; // more\n');
    expect(page.result.current.any).toBe(true);
  });

  it('left after the answer, while the file is still read back: nothing is unsaved', async () => {
    const { drafts, page, first, answer } = await saveAndLeave();
    const read = open<null>();
    w.read = read.p;
    await answer();
    first.unmount();
    await act(async () => { read.res(null); await flush(); });
    expect(page.result.current.any).toBe(false);
    expect(drafts.size).toBe(0);
  });
});

describe('nothing changes the draft while a save or a read is out', () => {
  const waitingSave = async () => {
    const v = open<unknown>();
    w.validate = v.p;
    const hook = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { hook.result.current.setText('export default 2;\n'); });
    let saving!: Promise<void>;
    await act(async () => { saving = hook.result.current.save(); await flush(); });
    return { ...hook, v, saving: () => saving };
  };

  it('an AI proposal applied while validation is out is refused, and the saved text is what was pressed', async () => {
    const { result, v, saving } = await waitingSave();
    let took = true;
    await act(async () => { took = result.current.setText('from the AI\n'); });
    expect(took).toBe(false);
    expect(result.current.text).toBe('export default 2;\n');
    w.read = Promise.resolve({ revision: 'r2', content: 'export default 2;\n' });
    await act(async () => { v.res({ data: { verdict: 'ready' } }); await saving(); });
    expect(w.writes[0]).toMatchObject({ content: 'export default 2;\n' });
    expect(result.current.text).toBe('export default 2;\n');
  });

  it('Discard while validation is out does nothing: the pressed text is still what is shown and saved', async () => {
    const { result, v, saving } = await waitingSave();
    await act(async () => { result.current.discard(); });
    expect(result.current.text).toBe('export default 2;\n');
    expect(result.current.dirty).toBe(true);
    await act(async () => { v.res({ data: { verdict: 'ready' } }); await saving(); });
    expect(w.writes[0]).toMatchObject({ content: 'export default 2;\n' });
  });

  it('during the read after a save, an AI proposal and Discard are refused', async () => {
    const { result } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('export default 2;\n'); });
    const r = open<{ revision: string; content: string } | null>();
    w.read = r.p;
    let saving!: Promise<void>;
    await act(async () => { saving = result.current.save(); await flush(); });
    expect(w.writes).toHaveLength(1);
    let took = true;
    await act(async () => { took = result.current.setText('from the AI\n'); result.current.discard(); });
    expect(took).toBe(false);
    expect(result.current.text).toBe('export default 2;\n');
    await act(async () => { r.res({ revision: 'r2', content: 'export default 2;\n' }); await saving; });
    expect(result.current.text).toBe('export default 2;\n');
    expect(result.current.dirty).toBe(false);
    expect(result.current.setText('next\n')).toBe(true);
  });
});

describe('a Check whose free core refuses ends nothing', () => {
  it('a committed proof with a refused free keeps the hold, the lock and an unknown note', async () => {
    w.writeAnswer = (v) => ({ outcome: 'pending', hold: `h-${String(v.opId)}` });
    const { result } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('export default 2;\n'); });
    await act(async () => { await result.current.save(); });
    w.settleAnswer = committed;
    w.freeOk = false;
    await act(async () => { await result.current.check(); });
    expect(w.frees).toHaveLength(1);
    expect(w.held).toHaveLength(1);
    expect(result.current.note?.kind).toBe('pending');
    expect(result.current.locked).toBe(true);
    // The same Check again, once core frees it, ends it.
    w.freeOk = true;
    await act(async () => { await result.current.check(); });
    expect(w.held).toEqual([]);
    expect(result.current.locked).toBe(false);
  });

  it('a send closed (Close anyway) while its free is out is not ended a second time by that Check', async () => {
    w.writeAnswer = (v) => ({ outcome: 'pending', hold: `h-${String(v.opId)}` });
    const { result } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('export default 2;\n'); });
    await act(async () => { await result.current.save(); });
    w.settleAnswer = committed;
    const gate = open<void>();
    w.freeGate = gate.p;
    let checking!: Promise<void>;
    await act(async () => { checking = result.current.check(); await flush(); });
    await act(async () => { result.current.force(); await flush(); });
    await act(async () => { gate.res(); await checking; });
    // The proof was about the send the Check began with, which the person had closed: no reload, no done, and the closed
    // banner stays closed (no pending banner comes back without its Dismiss).
    expect(w.reads).toBe(0);
    expect(result.current.note).toBeNull();
    expect(result.current.locked).toBe(false);
  });
});

describe('a draft belongs to the project it was opened in', () => {
  const P2 = { container: { id: 'c1' }, project: { id: 'p2' } };

  it("another project's pending write of the same container id and path is not this editor's: not shown, not locked, never dismissed here", async () => {
    w.held.push({ hold: 'h-p2', at: 1, identity: { path: PATH, opId: 'op-p2' }, target: P2 as never, account: 'u' });
    const { result } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { await flush(); });
    expect(result.current.locked).toBe(false);
    await act(async () => { result.current.force(); await flush(); });
    expect(w.held.map((h) => h.hold)).toEqual(['h-p2']);
  });

  it("the same container id, path and revision in another project opens that project's file, not the kept draft", async () => {
    const drafts: DraftStore = new Map();
    const first = renderHook(() => useEditor(item, comp, () => undefined, t, drafts));
    await act(async () => { first.result.current.setText('project one\n'); });
    first.unmount();
    w.shown = P2 as never;
    const other = renderHook(() => useEditor(item, comp, () => undefined, t, drafts));
    await act(async () => { await flush(); });
    expect(other.result.current.text).toBe('export default 1;\n');
    expect(other.result.current.dirty).toBe(false);
    other.unmount();
    w.shown = A;
    const back = renderHook(() => useEditor(item, comp, () => undefined, t, drafts));
    await act(async () => { await flush(); });
    expect(back.result.current.text).toBe('project one\n');
  });

  it('a press after the shell moved to the same container id in another project sends nothing', async () => {
    const { result, rerender } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('project one\n'); });
    w.shown = P2 as never;
    rerender();
    await act(async () => { await result.current.save(); });
    expect(w.validates).toEqual([]);
    expect(w.writes).toEqual([]);
    expect(result.current.note).toEqual({ kind: 'not_sent', text: 'code.notShown' });
  });
});

describe('a read that carries no file installs nothing', () => {
  const conflicted = async () => {
    w.writeAnswer = () => ({ outcome: 'stale', code: 'REVISION_MISMATCH' });
    const hook = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { hook.result.current.setText('mine\n'); });
    await act(async () => { await hook.result.current.save(); });
    expect(hook.result.current.conflict).toBe(true);
    return hook;
  };

  for (const [label, body] of [['an empty answer', {}], ['text with no revision', { revision: null, content: 'theirs\n' }]] as const) {
    it(`Load the saved version with ${label} keeps the draft and the conflict`, async () => {
      const { result } = await conflicted();
      w.read = Promise.resolve(body as never);
      await act(async () => { await result.current.loadTheirs(); });
      expect(result.current.text).toBe('mine\n');
      expect(result.current.conflict).toBe(true);
      expect(result.current.locked).toBe(false);
    });

    it(`Keep mine with ${label} keeps the conflict and the old base`, async () => {
      const { result } = await conflicted();
      w.read = Promise.resolve(body as never);
      await act(async () => { await result.current.keepMine(); });
      expect(result.current.text).toBe('mine\n');
      expect(result.current.conflict).toBe(true);
    });
  }

  it("the file read's select refuses an answer with no text (no empty file)", async () => {
    const { sourceTable } = await vi.importActual<typeof DataModule>('../data');
    const files = (sourceTable.reads as unknown as Record<string, { select: (raw: unknown, p: { id: string }) => unknown }>).files!;
    expect(() => files.select({}, { id: ID })).toThrow();
    expect(() => files.select({ revision: 'r1', content: 7 }, { id: ID })).toThrow();
    expect(files.select({ revision: 'r1', content: '' }, { id: ID })).toEqual({ [ID]: { revision: 'r1', content: '', magicComments: undefined } });
  });
});

describe('conflict reads do not overlap', () => {
  it('a second conflict choice while the first read is out is refused; the first one installs and unlocks', async () => {
    w.writeAnswer = () => ({ outcome: 'stale', code: 'REVISION_MISMATCH' });
    const { result } = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { result.current.setText('mine\n'); });
    await act(async () => { await result.current.save(); });
    const first = open<{ revision: string; content: string } | null>();
    w.read = first.p;
    let keeping!: Promise<void>;
    await act(async () => { keeping = result.current.keepMine(); await flush(); });
    expect(result.current.locked).toBe(true);
    // Load the saved version pressed while Keep mine's read is out: refused (and its button is off while locked).
    w.read = Promise.resolve({ revision: 'r8', content: 'theirs\n' });
    await act(async () => { await result.current.loadTheirs(); });
    expect(w.reads).toBe(1);
    expect(result.current.locked).toBe(true);
    await act(async () => { first.res({ revision: 'r3', content: 'theirs\n' }); await keeping; });
    expect(result.current.text).toBe('mine\n');
    expect(result.current.conflict).toBe(false);
    expect(result.current.locked).toBe(false);
    await act(async () => { await result.current.save(); });
    expect(w.writes.at(-1)).toMatchObject({ ifRevision: 'r3', content: 'mine\n' });
  });
});

describe('a draft that becomes clean takes the newest read', () => {
  const newerWhileDirty = async () => {
    const hook = renderHook(() => useEditor(item, comp, () => undefined, t));
    await act(async () => { hook.result.current.setText('export default 2;\n'); });
    w.file = { revision: 'r2', content: 'export default 9;\n' };
    hook.rerender();
    await act(async () => { await flush(); });
    expect(hook.result.current.text).toBe('export default 2;\n');
    return hook;
  };

  it('Discard after a newer read shows that read, and the next save is made against it', async () => {
    const { result } = await newerWhileDirty();
    await act(async () => { result.current.discard(); await flush(); });
    expect(result.current.text).toBe('export default 9;\n');
    expect(result.current.dirty).toBe(false);
    await act(async () => { result.current.setText('export default 10;\n'); });
    await act(async () => { await result.current.save(); });
    expect(w.writes[0]).toMatchObject({ ifRevision: 'r2' });
  });

  it('undoing the last edit by hand after a newer read shows that read too', async () => {
    const { result } = await newerWhileDirty();
    await act(async () => { result.current.setText('export default 1;\n'); await flush(); });
    expect(result.current.text).toBe('export default 9;\n');
    expect(result.current.dirty).toBe(false);
    await act(async () => { result.current.setText('export default 11;\n'); });
    await act(async () => { await result.current.save(); });
    expect(w.writes[0]).toMatchObject({ ifRevision: 'r2' });
  });
});
