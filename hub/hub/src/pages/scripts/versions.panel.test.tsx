// Vitest at the Code tab's Versions panel: a row is known by when its version was kept (the Hub's date format), never by
// the opaque id the computer gives the stored copy. Its second line is its size, only when the computer said; Preview is
// named with the row's time; the version holding the code in use is named Current.
import { render, screen, within } from '@app/testing';
import { formatBytes, formatDateTime } from '@kit';
import { describe, expect, it } from 'vitest';
import { CodeTab, versionMeta } from './parts/CodeTab';
import type { EditorState } from './parts/useEditor';
import strings from './strings.en.json';
import type { Version } from './types';

const comp = { id: 'c1', caps: { revisions: true, history: true }, instances: {}, agentRealm: null } as never;
const item = { id: 'atlas.1111~a.ts', path: 'default/1/a.ts', managed: null } as never;
const CODE = 'export default () => new Response("two");\n';
const VERSIONS: Version[] = [
  { version: 'h-mwiqexlc-da26aefe', revision: 'rA', savedAt: '2026-11-16T11:56:00Z', replacedBy: 'write', size: 1834 },
  { version: 'h-mwipyps8-606459be', revision: 'rB', savedAt: '2026-11-16T11:44:00Z', replacedBy: 'magic-comments', size: 2048 },
  { version: 'h-mwipxjca-bb7d527e', revision: 'rIn', savedAt: '2026-11-16T11:43:00Z', replacedBy: 'restore' },
  { version: 'h-mwipv80a-40c33792', savedAt: '2026-11-16T11:41:00Z', replacedBy: 'something-new' },
];
const edWith = (versions: Version[]) =>
  ({
    file: { isPending: false, isError: false, data: { revision: 'rIn', content: CODE }, refetch: () => undefined },
    text: CODE, setText: () => undefined, save: () => undefined, dismiss: () => undefined, setNote: () => undefined, keepMine: () => undefined, loadTheirs: () => undefined,
    canWrite: true, locked: false, dirty: false, conflict: false, note: null, out: null, verdict: null, changes: [],
    versions: { isPending: false, data: versions },
    restoreVersion: () => undefined,
  }) as unknown as EditorState;

const panel = () => screen.getByRole('complementary', { name: strings['versions.title'] });
const rows = () => within(panel()).getAllByRole('listitem');

describe('the Versions panel', () => {
  it('titles each row with the time its version was kept, newest first, and never shows the stored copy\'s id', () => {
    render(<CodeTab item={item} comp={comp} ed={edWith(VERSIONS)} />);
    expect(rows()).toHaveLength(4);
    rows().forEach((row, n) => expect(row.textContent).toContain(formatDateTime(VERSIONS[n]!.savedAt)));
    expect(panel().textContent).not.toMatch(/h-mwi/);
    expect(panel().textContent).not.toContain('Version ');
  });

  it('names each Preview with its row\'s time, and only the version holding the code in use is Current (no Preview)', () => {
    render(<CodeTab item={item} comp={comp} ed={edWith(VERSIONS)} />);
    const names = within(panel()).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual([0, 1, 3].map((n) => strings['versions.previewName'].replace('{{at}}', formatDateTime(VERSIONS[n]!.savedAt))));
    expect(within(rows()[2]!).getByText(strings['versions.current'])).toBeTruthy();
    expect(within(rows()[2]!).queryByRole('button')).toBeNull();
    expect(within(rows()[0]!).queryByText(strings['versions.current'])).toBeNull();
  });

  it('says each row\'s size in its meta, only when the computer said', () => {
    render(<CodeTab item={item} comp={comp} ed={edWith(VERSIONS)} />);
    expect(rows()[0]!.textContent).toContain(formatBytes(1834));
    expect(rows()[1]!.textContent).toContain(formatBytes(2048));
    // No size: meta shows only the timestamp, never a byte count.
    expect(rows()[2]!.textContent).not.toMatch(/\b\d+(\.\d+)?\s*(B|KB|MB)\b/);
    expect(rows()[3]!.textContent).not.toMatch(/\b\d+(\.\d+)?\s*(B|KB|MB)\b/);
  });
});

describe('a version list that could not be read', () => {
  const failed = (data: Version[] | undefined) => ({ ...edWith([]), versions: { isPending: false, isError: true, error: { kind: 'network' }, data, refetch: () => { refetches++; } } }) as unknown as EditorState;
  let refetches = 0;
  for (const data of [undefined, [] as Version[]]) {
    it(`says it could not be read, with Try again, never "no saved versions" (data ${data ? '[]' : 'undefined'})`, async () => {
      refetches = 0;
      render(<CodeTab item={item} comp={comp} ed={failed(data)} />);
      expect(within(panel()).queryByText(strings['versions.empty'])).toBeNull();
      expect(within(panel()).getByText(strings['versions.readFailed'])).toBeTruthy();
      within(panel()).getByRole('button', { name: strings['versions.retry'] }).click();
      expect(refetches).toBe(1);
    });
  }
});

describe('a refresh that failed after rows were read', () => {
  it('shows the error and Try again above the rows it kept', () => {
    let refetches = 0;
    const ed = { ...edWith(VERSIONS), versions: { isPending: false, isError: true, error: { kind: 'network' }, data: VERSIONS, refetch: () => { refetches++; } } } as unknown as EditorState;
    render(<CodeTab item={item} comp={comp} ed={ed} />);
    expect(within(panel()).getByText(strings['versions.readFailed'])).toBeTruthy();
    expect(rows()).toHaveLength(4);
    within(panel()).getByRole('button', { name: strings['versions.retry'] }).click();
    expect(refetches).toBe(1);
  });
});

describe('the history read', () => {
  it('a success without a readable list is a failed read, never an empty history', async () => {
    const { sourceTable } = await import('./data');
    const select = (sourceTable.reads as unknown as Record<string, { select: (raw: unknown, p: { id: string }) => unknown }>).versions!.select;
    expect(select({ versions: [] }, { id: 'x' })).toEqual({ x: [] });
    expect(select({ versions: [VERSIONS[0]] }, { id: 'x' })).toEqual({ x: [VERSIONS[0]] });
    for (const bad of [{}, null, { versions: null }, { versions: {} }, { items: [] }, { versions: [{ savedAt: 'x' }] }, { versions: [{ version: 'v' }] }, { versions: [null] }, { versions: [{ version: '', savedAt: '2026-11-16T11:56:00Z' }] }, { versions: [{ version: 'h-mwiqexlc-da26aefe', savedAt: 'invalid' }] }, { versions: [{ version: 'a b', savedAt: '2026-11-16T11:56:00Z' }] }, { versions: [{ version: -1, savedAt: '2026-11-16T11:56:00Z' }] }, { versions: [{ version: 'h-mwiqexlc-da26aefe', savedAt: '2026-11-16T11:56:00Z' }, { version: '', savedAt: '' }] }]) {
      expect(() => select(bad, { id: 'x' })).toThrow();
    }
  });
});

describe('versionMeta', () => {
  it('takes a real size, and nothing else', () => {
    expect(versionMeta({ version: 'h-a-00000000', savedAt: '', size: 10 })).toEqual([formatBytes(10)]);
    expect(versionMeta({ version: 'h-a-00000000', savedAt: '', size: 0 })).toEqual([formatBytes(0)]);
    expect(versionMeta({ version: 'h-a-00000000', savedAt: '' })).toBeUndefined();
    expect(versionMeta({ version: 'h-a-00000000', savedAt: '', size: Number.NaN })).toBeUndefined();
    expect(versionMeta({ version: 'h-a-00000000', savedAt: '', size: -1 })).toBeUndefined();
  });
});
