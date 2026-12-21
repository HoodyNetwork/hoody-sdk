// Vitest: an input method's Enter (Safari: keyCode 229) never picks the highlighted option of a kit combo box. React
// Aria's combo box handles Enter on the input itself, so the kit stops composing keys on their way down (capture), in
// the Combobox and in PathField's suggestions; the person's own Enter still picks.
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCallback, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { Combobox } from './more';
import { PathField, type PathEntry, type PathReads } from './PathField';

const SAFARI = { key: 'Enter', keyCode: 229 };
const COMPOSING = { key: 'Enter', isComposing: true };
const PLAIN = { key: 'Enter', keyCode: 13 };

beforeEach(() => {
  boot();
});

describe('Combobox', () => {
  it('a composition\'s Enter on a highlighted option picks nothing; the person\'s Enter picks it', async () => {
    const onChange = vi.fn();
    render(<Combobox label="Letter" options={[{ value: 'a', label: 'alpha' }, { value: 'b', label: 'beta' }]} value={undefined} onChange={onChange} />);
    const box = screen.getByRole('combobox', { name: 'Letter' });
    await userEvent.click(box);
    await userEvent.keyboard('al{ArrowDown}');
    fireEvent.keyDown(box, SAFARI);
    fireEvent.keyDown(box, COMPOSING);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(box, PLAIN);
    expect(onChange).toHaveBeenCalledWith('a');
  });
});

describe('PathField', () => {
  const TREE: Record<string, PathEntry[]> = { '': [{ name: 'app', dir: true }, { name: 'notes.md', dir: false }], 'app/': [] };
  function Host({ seen }: { seen: (v: string) => void }) {
    const [v, setV] = useState('');
    const [dir, setDir] = useState<string | null>(null);
    const want = useCallback((d: string | null) => setDir(d), []);
    const known = dir !== null && dir in TREE;
    const read: PathReads = { entries: known ? TREE[dir]! : [], dir: known ? dir : null, reading: false, failed: false, want };
    return <PathField label="Folder" rootLabel="~" value={v} onChange={(x) => { setV(x); seen(x); }} read={read} />;
  }

  it('a composition\'s Enter keeps the typed text; it never becomes the highlighted suggestion', async () => {
    const seen = vi.fn();
    render(<Host seen={seen} />);
    const box = screen.getByRole('combobox', { name: 'Folder' });
    await userEvent.click(box);
    await userEvent.keyboard('a{ArrowDown}');
    fireEvent.keyDown(box, SAFARI);
    fireEvent.keyDown(box, COMPOSING);
    expect(box).toHaveValue('a');
    fireEvent.keyDown(box, PLAIN);
    expect(box).toHaveValue('app/');
  });
});
