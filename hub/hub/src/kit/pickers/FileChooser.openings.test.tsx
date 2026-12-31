// FileChooser recents across openings of one chooser name: every write builds on the latest memory of that name, so a
// late acceptance of an earlier opening and the writes of a newer one are all kept, in either order, and a chooser still
// open shows the other opening's write.
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCallback, useMemo, useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { boot } from '@core/test/env';
import { FileChooser, type FileChooserProps } from './FileChooser';
import type { ChooserEntry, ChooserFolder, ChooserPlace, ChooserReads } from './fileChooser';

const F = (name: string): ChooserEntry => ({ name, dir: false, size: 10 });
const TREE: Record<string, ChooserEntry[]> = { '': [], 'a/': [F('notes.md'), F('one.txt')] };

function useReads(): ChooserReads {
  const [place, setPlace] = useState<ChooserPlace | null>(null);
  const want = useCallback((p: ChooserPlace | null) => setPlace(p), []);
  return useMemo(() => {
    const folder: ChooserFolder = place && TREE[place.dir] ? { place, entries: TREE[place.dir]! } : { place: null, entries: [] };
    return { folder, want };
  }, [place, want]);
}

function Host(p: Partial<FileChooserProps>) {
  const reads = useReads();
  return <FileChooser isOpen onClose={() => {}} overlayId="test-chooser" mode="file" reads={reads} rootLabel="/" start="a/" recents="test-openings" onChoose={() => {}} {...p} />;
}

const dlg = () => screen.getByRole('dialog');
const row = (name: RegExp) => within(within(dlg()).getByRole('listbox')).getByRole('option', { name });
const stored = () => JSON.parse(window.localStorage.getItem('hub.v3.pane.filechooser.test-openings') ?? '{}') as { files?: { path: string }[]; view?: { sort?: string } };
const files = () => (stored().files ?? []).map((x) => x.path);

beforeEach(() => {
  boot();
  window.localStorage.clear();
});

describe('FileChooser recents across openings', () => {
  it("an earlier opening's late acceptance keeps the newer opening's choice and view", async () => {
    let release!: () => void;
    const first = render(<Host onChoose={() => new Promise<void>((r) => { release = r; })} />);
    await userEvent.click(row(/^notes\.md/));
    await userEvent.click(within(dlg()).getByRole('button', { name: 'Choose' }));
    first.unmount();

    render(<Host onChoose={() => undefined} />);
    await userEvent.click(row(/^one\.txt/));
    await userEvent.click(within(dlg()).getByRole('button', { name: 'Choose' }));
    await userEvent.click(within(dlg()).getByRole('button', { name: /^Sort by Size/ }));
    expect(files()).toEqual(['a/one.txt']);

    await act(async () => { release(); await Promise.resolve(); await Promise.resolve(); });
    expect(files()).toEqual(['a/notes.md', 'a/one.txt']);
    expect(stored().view?.sort).toBe('size');
    // The chooser still open shows the late choice beside its own.
    await userEvent.click(within(dlg()).getByRole('button', { name: 'Places' }));
    const recent = await screen.findByRole('group', { name: 'Recent files' });
    expect(within(recent).getAllByRole('menuitem', { name: /^(notes\.md|one\.txt)/ })).toHaveLength(2);
    expect(within(recent).getAllByRole('menuitem')[0]).toHaveTextContent('notes.md');
    cleanup();
  });

  it('a newer opening that writes after the late acceptance keeps it', async () => {
    let release!: () => void;
    const first = render(<Host onChoose={() => new Promise<void>((r) => { release = r; })} />);
    await userEvent.click(row(/^notes\.md/));
    await userEvent.click(within(dlg()).getByRole('button', { name: 'Choose' }));
    first.unmount();

    render(<Host onChoose={() => undefined} />);
    await within(dlg()).findByRole('option', { name: /^one\.txt/ });
    await act(async () => { release(); await Promise.resolve(); await Promise.resolve(); });
    await userEvent.click(await within(dlg()).findByRole('button', { name: /^Sort by Size/ }));
    await userEvent.click(row(/^one\.txt/));
    await userEvent.click(within(dlg()).getByRole('button', { name: 'Choose' }));
    expect(files()).toEqual(['a/one.txt', 'a/notes.md']);
    expect(stored().view?.sort).toBe('size');
  });
});
