// FileChooser: the base its sizes read on. File sizes are decimal by default ("25 KB" for 24,576 bytes). A caller whose
// own limits are kept in 1024s says so (`limits.sizes: 'binary'`), and then a file of exactly a limit reads the limit:
// "24 KB" beside "up to 24 KB", in the row and in the preview.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCallback, useMemo, useState } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { boot } from '@core/test/env';
import { FileChooser, type FileChooserProps } from './FileChooser';
import type { ChooserEntry, ChooserFileRef, ChooserPlace, ChooserReads } from './fileChooser';

const AT_LIMIT = 24 * 1024;
const ENTRIES: ChooserEntry[] = [
  { name: 'limit.txt', dir: false, size: AT_LIMIT, modified: 1_700_000_000_000 },
  { name: 'photo.png', dir: false, size: 4 * 1024 * 1024, modified: 1_700_000_000_000 },
];

function Host(p: Partial<FileChooserProps>) {
  const [place, setPlace] = useState<ChooserPlace | null>(null);
  const [file, setFile] = useState<ChooserFileRef | null>(null);
  const want = useCallback((x: ChooserPlace | null) => setPlace(x), []);
  const wantPreview = useCallback((f: ChooserFileRef | null) => setFile(f), []);
  const reads = useMemo<ChooserReads>(() => ({
    folder: { place, entries: place ? ENTRIES : [], failed: false },
    want,
    preview: { of: file, state: file ? { kind: 'text' as const, text: 'first line', more: false } : { kind: 'loading' as const }, want: wantPreview },
  }), [place, file, want, wantPreview]);
  return <FileChooser isOpen onClose={() => undefined} overlayId="test-chooser-sizes" mode="files" reads={reads} rootLabel="/" start="home/ada/" onChoose={() => undefined} {...p} />;
}

const dlg = () => screen.getByRole('dialog', { name: /^Choose|^Attach/ });
const row = (name: RegExp) => within(within(dlg()).getByRole('listbox', { name: 'In this folder' })).getByRole('option', { name });

beforeEach(() => {
  boot();
  window.localStorage.clear();
});

describe('the base of the sizes a chooser shows', () => {
  it('by default a file reads in decimal units', () => {
    render(<Host limits={{ maxFiles: 3, note: 'Text files up to 24 KB.' }} />);
    expect(row(/^limit\.txt/)).toHaveTextContent('25 KB');
    expect(row(/^photo\.png/)).toHaveTextContent('4.2 MB');
  });

  it('a caller whose limits are kept in 1024s has every size on that base: a file of exactly the limit reads the limit', async () => {
    render(<Host limits={{ maxFiles: 3, sizes: 'binary', note: 'Text files up to 24 KB, images up to 4 MB.' }} />);
    expect(row(/^limit\.txt/)).toHaveTextContent('24 KB');
    expect(row(/^limit\.txt/)).not.toHaveTextContent('25 KB');
    expect(row(/^photo\.png/)).toHaveTextContent('4 MB');
    expect(row(/^photo\.png/)).not.toHaveTextContent('4.2 MB');
    // The preview of the file under the cursor says the same size as its row.
    await userEvent.click(row(/^limit\.txt/));
    const pane = within(dlg()).getByRole('group', { name: 'Preview' });
    expect(pane).toHaveTextContent('24 KB');
    expect(pane).not.toHaveTextContent('25 KB');
  });
});
