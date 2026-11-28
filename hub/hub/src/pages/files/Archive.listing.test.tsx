// Vitest: Look inside never calls an incomplete listing empty, and never offers two Open actions it cannot tell apart.
// The program leaves out entries it cannot name (total_files counts them): an answer with entries left out and none
// named says the list is incomplete, not "This archive is empty". A path the archive holds twice is opened by its path
// alone, so no occurrence of it is offered Open.
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@app/testing';
import { parseArchiveList } from './archive';
import type * as Data from './data';
import { Archive } from './Archive';
import a from './Archive.strings.en.json';

const h = vi.hoisted(() => ({ raw: null as unknown }));
vi.mock('./data', async (importOriginal) => {
  const m = await importOriginal<typeof Data>();
  return {
    ...m,
    useArchiveList: () => ({ isPending: false, isError: false, isFetching: false, error: null, data: parseArchiveList(h.raw), refetch: () => Promise.resolve(undefined) }),
    useExtractAllowed: () => true,
  };
});

const ATLAS = { id: 'c-atlas', name: 'atlas', project_id: 'p', server_name: 's', status: 'running', rules: 'open' } as Data.FilesComputer;
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k] ?? ''));
const file = (path: string, size = 10) => ({ path, is_dir: false, entry_type: 'file', size, modified_time: 1_700_000_000 });
const show = (raw: unknown) => { h.raw = raw; render(<Archive c={ATLAS} path="/home/ada/site.tar" name="site.tar" onExtract={() => undefined} extractOff={null} onClose={() => undefined} />); };

describe('Look inside: what the listing left out', () => {
  it('a positive count with no named entries is incomplete, never empty', () => {
    show({ format: 'tar', total_files: 3, total_size: 30, entries: [] });
    expect(screen.queryByText(a['look.empty'])).toBeNull();
    expect(screen.getByText(a['look.noneListed'])).toBeInTheDocument();
    expect(screen.getByText(fill(a['look.unlisted_other'], { count: 3 }))).toBeInTheDocument();
  });

  it('only the hidden top folder listed (a tar\'s ./) with nothing left out is empty', () => {
    show({ format: 'tar', total_files: 1, total_size: 0, entries: [{ path: '', is_dir: true, entry_type: 'directory', size: 0, modified_time: null }] });
    expect(screen.getByText(a['look.empty'])).toBeInTheDocument();
    expect(screen.queryByText(a['look.noneListed'])).toBeNull();
  });

  it('a partial list says how many entries were left out beside the rows', () => {
    show({ format: 'zip', total_files: 3, total_size: 30, entries: [file('a.txt')] });
    expect(screen.getByText((_, el) => el?.tagName === 'P' && !!el.textContent?.includes(fill(a['look.unlisted_other'], { count: 2 })))).toBeInTheDocument();
  });
});

describe('Look inside: a path held twice', () => {
  it('offers Open on neither occurrence, and still on a path held once', () => {
    show({ format: 'zip', total_files: 3, total_size: 30, entries: [file('dup.txt', 5), file('dup.txt', 7), file('one.txt')] });
    const list = screen.getByRole('list', { name: fill(a['look.list'], { name: 'site.tar' }) });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(within(list).queryAllByRole('button', { name: fill(a['look.openOne'], { name: 'dup.txt' }) })).toHaveLength(0);
    expect(within(list).getAllByRole('button', { name: fill(a['look.openOne'], { name: 'one.txt' }) })).toHaveLength(1);
  });
});
