// FileChooser's shared controller (FileChooser.hooks.ts): the open folder is taken only after a whole listing of exactly
// that folder, a selection belongs to the folder it was made in, and only what the host took is kept as recent (each
// choice added to the latest memory, so two in one opening are both kept and shown).
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCallback, useMemo, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { FileChooser, type FileChooserProps } from './FileChooser';
import { shortHelp } from '../overlays/Menu.model';
import { acceptedChoice, folderTakeable, pathLine } from './FileChooser.hooks';
import type { ChooserEntry, ChooserFolder, ChooserPlace, ChooserReads, ChooserResult } from './fileChooser';

const F = (name: string): ChooserEntry => ({ name, dir: false, size: 10 });
const D = (name: string): ChooserEntry => ({ name, dir: true });

const TREE: Record<string, ChooserEntry[]> = {
  '': [D('a'), D('b'), D('far')],
  'a/': [F('notes.md'), F('one.txt')],
  'b/': [F('notes.md')],
  'far/': [F('x.txt')],
};

/** Answers from TREE at once. `hold`: a folder never answered (still reading); `outside`: the host says that folder is out
 *  of the root by a link. A folder not in TREE fails. */
function useReads(o: { hold?: string; outside?: string }): ChooserReads {
  const [place, setPlace] = useState<ChooserPlace | null>(null);
  const want = useCallback((p: ChooserPlace | null) => setPlace(p), []);
  return useMemo(() => {
    let folder: ChooserFolder = { place: null, entries: [] };
    if (place && place.dir === o.hold) folder = { place, entries: [], reading: true };
    else if (place && place.dir === o.outside) folder = { place, entries: [], outside: true };
    else if (place && TREE[place.dir]) folder = { place, entries: TREE[place.dir]! };
    else if (place) folder = { place, entries: [], failed: true, error: { kind: 'not_found', status: 404 } };
    return { folder, want };
  }, [place, want, o.hold, o.outside]);
}

function Host({ hold, outside, ...rest }: Partial<FileChooserProps> & { hold?: string; outside?: string }) {
  const reads = useReads({ hold, outside });
  return <FileChooser isOpen onClose={() => {}} overlayId="test-chooser" mode="file" reads={reads} rootLabel="/" start="a/" onChoose={() => {}} {...rest} />;
}

const dlg = () => screen.getByRole('dialog');
const box = () => within(dlg()).getByRole('searchbox', { name: 'Filter or path' });
const primary = (name: string | RegExp) => within(dlg()).getByRole('button', { name });
const row = (name: string | RegExp) => within(within(dlg()).getByRole('listbox')).getByRole('option', { name });

beforeEach(() => {
  boot();
  window.localStorage.clear();
});

describe('the open folder is taken only after a whole listing of it', () => {
  it('a listed folder can be used', () => {
    const chosen = vi.fn();
    render(<Host mode="folder" onChoose={chosen} />);
    expect(primary('Use this folder')).toBeEnabled();
  });

  it('a typed folder whose listing failed cannot be used, nor filled into the field', async () => {
    const chosen = vi.fn();
    render(<Host mode="folder" onChoose={chosen} />);
    await userEvent.type(box(), '/nope/');
    expect(within(dlg()).getByText(/Couldn't open \/nope/)).toBeInTheDocument();
    expect(primary('Use this folder')).toBeDisabled();
    await userEvent.click(primary('Use this folder'));
    expect(chosen).not.toHaveBeenCalled();
  });

  it('a folder still being read cannot be used', async () => {
    render(<Host mode="folder" hold="far/" />);
    await userEvent.type(box(), '/far/');
    expect(primary('Use this folder')).toBeDisabled();
  });

  it('a folder the host says is out of the root by a link cannot be used', async () => {
    render(<Host mode="folder" outside="far/" />);
    await userEvent.type(box(), '/far/');
    expect(primary('Use this folder')).toBeDisabled();
  });

  it('any: with no file selected the same rule holds', async () => {
    render(<Host mode="any" />);
    expect(primary('Use this folder')).toBeEnabled();
    await userEvent.type(box(), '/nope/');
    expect(primary('Use this folder')).toBeDisabled();
  });

  it('folderTakeable: only a whole listing of the exact place', () => {
    const place = { computer: 'atlas', dir: 'a/' };
    const ok: ChooserFolder = { place, entries: [] };
    expect(folderTakeable(place, ok, false, false)).toBe(true);
    expect(folderTakeable(place, { ...ok, place: { computer: 'atlas', dir: 'b/' } }, false, false)).toBe(false);
    expect(folderTakeable(place, { ...ok, place: { computer: 'beta', dir: 'a/' } }, false, false)).toBe(false);
    expect(folderTakeable(place, { ...ok, reading: true }, false, false)).toBe(false);
    expect(folderTakeable(place, { ...ok, failed: true }, false, false)).toBe(false);
    expect(folderTakeable(place, { ...ok, outside: true }, false, false)).toBe(false);
    expect(folderTakeable(place, { ...ok, blocked: 'too deep' }, false, false)).toBe(false);
    expect(folderTakeable(place, ok, true, false)).toBe(false);
    expect(folderTakeable(place, ok, false, true)).toBe(false);
    expect(folderTakeable(null, ok, false, false)).toBe(false);
  });
});

describe('a selection belongs to the folder it was made in', () => {
  it('typing another folder that holds a file of the same name selects nothing there', async () => {
    const chosen = vi.fn();
    render(<Host onChoose={chosen} />);
    await userEvent.click(row(/^notes\.md/));
    expect(row(/^notes\.md/)).toHaveAccessibleName(/selected/);
    expect(primary('Choose')).toBeEnabled();
    await userEvent.type(box(), '/b/');
    expect(row(/^notes\.md/)).not.toHaveAccessibleName(/selected/);
    expect(primary('Choose')).toBeDisabled();
    await userEvent.click(row(/^notes\.md/));
    await userEvent.click(primary('Choose'));
    expect(chosen.mock.calls[0]![0][0].path).toBe('b/notes.md');
  });
});

describe('recents keep only what the host took', () => {
  const kept = () => JSON.parse(window.localStorage.getItem('hub.v3.pane.filechooser.test-recent') ?? '{}') as { files?: unknown[] };

  it('a refusal (false) keeps nothing; a taken choice is kept', async () => {
    const { unmount } = render(<Host recents="test-recent" onChoose={() => false} />);
    await userEvent.click(row(/^notes\.md/));
    await userEvent.click(primary('Choose'));
    expect(kept().files ?? []).toEqual([]);
    unmount();
    render(<Host recents="test-recent" onChoose={() => undefined} />);
    await userEvent.click(row(/^one\.txt/));
    await userEvent.click(primary('Choose'));
    expect(kept().files).toEqual([{ computer: null, path: 'a/one.txt' }]);
  });

  it('a promise of a refusal keeps nothing', async () => {
    render(<Host recents="test-recent" onChoose={() => Promise.resolve(false as const)} />);
    await userEvent.click(row(/^notes\.md/));
    await userEvent.click(primary('Choose'));
    await Promise.resolve();
    await Promise.resolve();
    expect(kept().files ?? []).toEqual([]);
  });

  it('two choices taken in one opening are both kept and both shown under Places', async () => {
    render(<Host recents="test-recent" onChoose={() => undefined} />);
    await userEvent.click(row(/^notes\.md/));
    await userEvent.click(primary('Choose'));
    await userEvent.click(row(/^one\.txt/));
    await userEvent.click(primary('Choose'));
    expect((kept().files as { path: string }[]).map((x) => x.path)).toEqual(['a/one.txt', 'a/notes.md']);
    await userEvent.click(primary('Places'));
    const recent = await screen.findByRole('group', { name: 'Recent files' });
    // Each with its whole path: two files may have the same name.
    expect(within(recent).getAllByRole('menuitem').map((b) => b.textContent)).toEqual(['one.txt/a/one.txt', 'notes.md/a/notes.md']);
  });

  it('a later view change keeps the choices taken before it', async () => {
    render(<Host recents="test-recent" onChoose={() => undefined} />);
    await userEvent.click(row(/^notes\.md/));
    await userEvent.click(primary('Choose'));
    await userEvent.click(within(dlg()).getByRole('button', { name: /^Sort by Size/ }));
    expect((kept().files as { path: string }[]).map((x) => x.path)).toEqual(['a/notes.md']);
  });

  it('a host that took part of the choice keeps only that part', async () => {
    render(<Host mode="files" recents="test-recent" onChoose={(picked) => Promise.resolve(picked.filter((x) => x.name === 'one.txt'))} />);
    await userEvent.click(row(/^notes\.md/));
    await userEvent.click(row(/^one\.txt/));
    await userEvent.click(primary(/^Choose/));
    await Promise.resolve();
    await Promise.resolve();
    expect((kept().files as { path: string }[]).map((x) => x.path)).toEqual(['a/one.txt']);
  });

  it('acceptedChoice: an explicit false refuses all, a list names the part taken, anything else takes the whole choice', () => {
    const r = (name: string): ChooserResult => ({ computer: null, realm: null, path: `a/${name}`, fullPath: `/a/${name}`, name, kind: 'file', size: 10 });
    const a = r('notes.md');
    const b = r('one.txt');
    expect(acceptedChoice(false, [a, b])).toEqual([]);
    expect(acceptedChoice(undefined, [a, b])).toEqual([a, b]);
    expect(acceptedChoice([b], [a, b])).toEqual([b]);
    // Only rows of the choice count: a row the host made up is not kept.
    expect(acceptedChoice([{ ...a }], [a, b])).toEqual([]);
  });
});

describe('the line under a recent file', () => {
  it('a long path keeps its end and its computer, and stands in the menu as a whole line', () => {
    expect(pathLine('/a/one.txt')).toBe('/a/one.txt');
    const lines = ['a', 'b'].map((d) => pathLine(`atlas: /home/ada/projects/application/src/${d}/index.ts`, 'atlas'));
    expect(lines[0]).not.toBe(lines[1]);
    for (const [i, l] of lines.entries()) {
      expect(l).toMatch(new RegExp(`^atlas: ….+/src/${i ? 'b' : 'a'}/index\\.ts$`));
      expect(shortHelp(l)).toEqual({ line: l, more: false });
    }
  });
  it('a path from "~" keeps its computer too, and a long name leaves room for the path', () => {
    expect(pathLine('atlas: ~/projects/application/src/shared/a/index.ts', 'atlas')).toMatch(/^atlas: ….+\/a\/index\.ts$/);
    const name = 'production-analytics-worker-eu-west-001';
    const line = pathLine(`${name}: /home/ada/app/index.ts`, name);
    expect(line).toMatch(/^production-an…: ….*\/app\/index\.ts$/);
    expect(shortHelp(line).more).toBe(false);
  });
});
