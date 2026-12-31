// The folder chooser: where it opens, what the box takes, what can be chosen, a new folder, a slow or closed one, both kinds of reads.
import { useEffect, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, userEvent, waitFor, within } from '@app/testing';
import type { ChooserPlace } from '../pickers/fileChooser';
import { FolderBrowse, FolderPick, type FolderBrowseState, type FolderPickProps } from './FolderPick';
import words from './folder.strings.en.json';
import bar from './pathbar.strings.en.json';

const TREE: Record<string, string[]> = {
  '': ['etc/', 'home/', 'srv/', 'var/'],
  'srv/': ['shared/'],
  // There, but in no list (behind a link).
  'srv/linked/': [],
  'home/': ['ada/'],
  'home/ada/': ['documents/', 'photos/', 'projects/', 'notes.txt'],
  'home/ada/projects/': ['site/', 'README.md'],
  'home/ada/projects/site/': [],
  'home/ada/documents/': [],
  'home/ada/photos/': [],
};
const entriesOf = (tree: Record<string, string[]>, dir: string) => (tree[dir] ?? []).map((n) => ({ name: n.replace('/', ''), dir: n.endsWith('/') }));

/** srv/locked/ is refused, srv/odd/ fails without a reason, everything else that is not in the tree is missing. */
const status = (dir: string) => (dir === 'srv/odd/' ? new Error('no answer') : { status: dir === 'srv/locked/' ? 403 : 404 });
/** A host with one computer. `homeless`: nobody names the home folder. `silent`: it never answers. A folder that is not in the tree can't be opened. */
function Host({ start, tree = TREE, silent = false, home = 'home/ada/', homeless = false, own = false, chosen, ...props }: { start?: string; tree?: Record<string, string[]>; silent?: boolean; home?: string | null; homeless?: boolean; own?: boolean; chosen: (v: string) => void } & Partial<FolderPickProps>) {
  const [value, setValue] = useState(start);
  const [place, setPlace] = useState<ChooserPlace | null>(null);
  const [made, setMade] = useState(tree);
  const known = place !== null && !silent && made[place.dir] !== undefined;
  const makeFolder = async (dir: string, name: string) => { setMade((m) => ({ ...m, [dir]: [...(m[dir] ?? []), `${name}/`], [`${dir}${name}/`]: [] })); return null; };
  const reads = { folder: { place: known ? place : null, entries: known ? entriesOf(made, place.dir) : [], ...(place && !silent && !known ? { failed: true, error: status(place.dir) } : {}) }, want: setPlace, ...(homeless ? {} : { home }), ...(own ? { makeFolder } : {}) };
  return <FolderPick label="Folder" value={value} onChange={(v) => { setValue(v); chosen(v); }} reads={reads} computer="c1" computerName="atlas" {...props} />;
}

const field = () => screen.getByRole('button', { name: /Folder$/ });
const box = () => screen.findByRole('combobox', { name: /search, or type a path/i });
const row = (name: string) => screen.findByRole('option', { name: new RegExp(`^${name}`) });
/** The chooser's own button: the field over it may begin with the same word ("Choose a folder"). */
const choose = () => screen.getAllByRole('button', { name: new RegExp(`^${words.choose}`) }).at(-1)!;
async function open(props: Partial<Parameters<typeof Host>[0]> = {}) {
  const chosen = vi.fn<(v: string) => void>();
  render(<Host chosen={chosen} {...props} />);
  await userEvent.click(field());
  return { chosen, input: await box() };
}
afterEach(() => { vi.useRealTimers(); localStorage.clear(); });

describe('FolderPick', () => {
  it('opens beside the chosen folder, which is marked', async () => {
    await open({ start: 'home/ada/projects/site/' });
    expect(await row('site')).toHaveAttribute('aria-selected', 'true');
  });

  it('opens in the home folder when nothing is chosen', async () => {
    await open();
    expect(await row('projects')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: words.home })).toBeInTheDocument();
  });

  it('lists folders only where a folder is chosen', async () => {
    await open();
    await row('projects');
    expect(screen.queryByRole('option', { name: /notes/ })).toBeNull();
  });

  it('gives the folder that is marked, ending in "/", and closes', async () => {
    const { chosen } = await open();
    await userEvent.click(await row('photos'));
    await userEvent.click(choose());
    expect(chosen).toHaveBeenCalledWith('home/ada/photos/');
    await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull());
  });

  it('stays open while an arrow of its path lists other folders, and goes to the one picked there', async () => {
    const { chosen } = await open();
    await row('photos');
    await userEvent.click(screen.getByRole('button', { name: 'home' }));
    await row('ada');
    const beside = bar.beside.replace('{{name}}', 'home');
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`${beside}$`) }));
    const above = await screen.findByRole('listbox', { name: beside });
    expect(screen.getByRole('combobox', { name: /search, or type a path/i, hidden: true })).toBeInTheDocument();
    await userEvent.click(await within(above).findByRole('option', { name: 'srv' }));
    await userEvent.click(await row('shared'));
    await userEvent.click(choose());
    expect(chosen).toHaveBeenCalledWith('srv/shared/');
  });

  it('gives a full path without the last "/" to a host that works with full paths', async () => {
    const { chosen } = await open({ absolute: true, start: '/home/ada/photos' });
    await userEvent.click(await row('projects'));
    await userEvent.click(choose());
    expect(chosen).toHaveBeenCalledWith('/home/ada/projects');
  });

  it('goes where a typed path leads and marks what it begins with; Enter chooses it', async () => {
    const { chosen, input } = await open();
    await row('projects');
    await userEvent.type(input, '/home/ada/projects/si');
    expect(await row('site')).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /photos/ })).toBeNull();
    expect(await row('site')).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{Enter}');
    expect(chosen).toHaveBeenCalledWith('home/ada/projects/site/');
  });

  it('says that a full path is not under its root, and gives nothing', async () => {
    const { chosen, input } = await open({ rootLabel: '/home/ada', home: '', tree: { '': ['photos/'], 'photos/': [] } });
    await row('photos');
    await userEvent.type(input, '/etc/x');
    expect(screen.getByText(words.notUnder.replace('{{q}}', '/etc/x').replace('{{root}}', '/home/ada'))).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    expect(chosen).not.toHaveBeenCalled();
  });

  it('in file mode a folder is opened, never chosen', async () => {
    const { chosen } = await open({ mode: 'file' });
    await userEvent.click(await row('projects'));
    const file = await row('README');
    expect(choose()).toBeDisabled();
    expect(chosen).not.toHaveBeenCalled();
    await userEvent.click(file);
    await userEvent.click(choose());
    expect(chosen).toHaveBeenCalledWith('home/ada/projects/README.md');
  });

  it('says why a folder is refused and does not choose it', async () => {
    const { chosen } = await open({ refuse: (path) => (path === 'home/ada/photos/' ? 'Not this one.' : null) });
    await userEvent.click(await row('photos'));
    expect(screen.getAllByText('Not this one.').length).toBeGreaterThan(0);
    expect(choose()).toBeDisabled();
    expect(chosen).not.toHaveBeenCalled();
  });

  it('calls the place "Home folders" where nobody names the own one, and starts there', async () => {
    await open({ homeless: true });
    expect(await row('ada')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: words.homes })).toBeInTheDocument();
  });

  it('names its places as the menu of Files does, in the same order, and a place may bring its own mark', async () => {
    await open({ places: [{ id: 'drive', label: 'Backups', dir: 'srv/shared/', mark: <i data-testid="mark" /> }] });
    await row('projects');
    const places = within(screen.getByRole('navigation', { name: words.places })).getAllByRole('button');
    expect(places.map((x) => x.textContent)).toEqual([words.home, 'Disk of atlas', 'Backups']);
    expect(within(places[2]!).getByTestId('mark')).toBeInTheDocument();
    await userEvent.click(places[1]!);
    expect(await row('etc')).toBeInTheDocument();
  });

  it('makes a folder where the reads can, marks it, and refuses a name with a slash', async () => {
    const { chosen } = await open({ own: true });
    await row('projects');
    await userEvent.click(screen.getByRole('button', { name: words.new }));
    const name = screen.getByRole('textbox', { name: words['new.name'] });
    await userEvent.type(name, 'a/b{Enter}');
    expect(await screen.findByText(words['new.bad'])).toBeInTheDocument();
    await userEvent.clear(name);
    await userEvent.type(name, 'fresh{Enter}');
    expect(await row('fresh')).toBeInTheDocument();
    await userEvent.click(choose());
    expect(chosen).toHaveBeenCalledWith('home/ada/fresh/');
  });

  it('offers no new folder where nobody can make one, and Cancel leaves the name', async () => {
    const { unmount } = render(<Host chosen={vi.fn()} />);
    await userEvent.click(field());
    await row('projects');
    expect(screen.queryByRole('button', { name: words.new })).toBeNull();
    unmount();
    await open({ own: true });
    await row('projects');
    await userEvent.click(screen.getByRole('button', { name: words.new }));
    await userEvent.click(screen.getByRole('button', { name: words['new.no'] }));
    expect(screen.queryByRole('textbox', { name: words['new.name'] })).toBeNull();
    expect(screen.getByRole('button', { name: words.new })).toBeInTheDocument();
  });

  it('"No folder" is there only where one may be left out and one is chosen', async () => {
    const onClear = vi.fn();
    await open({ start: 'home/ada/photos/', onClear });
    await userEvent.click(await screen.findByRole('button', { name: words.clearFolder }));
    expect(onClear).toHaveBeenCalledOnce();
  });

  it('says that a folder can\'t be opened, with a way to ask again', async () => {
    await open({ start: 'home/gone/x/' });
    expect(await screen.findByText(words['failed.missing'].replace('{{computer}}', 'atlas'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: words.again })).toBeInTheDocument();
  });

  describe('a typed path that is in no list', () => {
    const typed = async (path: string, props: Parameters<typeof open>[0] = {}) => {
      const o = await open(props);
      await row('projects');
      await userEvent.type(o.input, path);
      expect(await row(`Use ${path}`)).toBeInTheDocument();
      return o;
    };
    const says = (key: 'path.missing' | 'path.refused' | 'path.unsure', path: string) => screen.findByText(words[key].replace('{{path}}', path).replace('{{computer}}', 'atlas'));
    const anyway = () => screen.queryByRole('button', { name: words.anyway });

    it('is chosen at once when it is there after all', async () => {
      const { chosen } = await typed('/srv/linked');
      await userEvent.keyboard('{Enter}');
      await waitFor(() => expect(chosen).toHaveBeenCalledWith('srv/linked/'));
    });

    it('is not chosen when it is missing, and can be made where a folder can be made', async () => {
      const { chosen } = await typed('/srv/data', { own: true });
      await userEvent.keyboard('{Enter}');
      expect(await says('path.missing', '/srv/data')).toBeInTheDocument();
      expect(chosen).not.toHaveBeenCalled();
      expect(anyway()).toBeNull();
      await userEvent.click(await screen.findByRole('button', { name: words.makeIt }));
      await waitFor(() => expect(chosen).toHaveBeenCalledWith('srv/data/'));
    });

    it('can be chosen while missing where the page allows it', async () => {
      const { chosen } = await typed('/srv/data', { allowMissing: true });
      await userEvent.keyboard('{Enter}');
      await says('path.missing', '/srv/data');
      expect(screen.queryByRole('button', { name: words.makeIt })).toBeNull();
      await userEvent.click(anyway()!);
      expect(chosen).toHaveBeenCalledWith('srv/data/');
    });

    it('says that it is refused, or that nobody knows, and can be chosen all the same', async () => {
      const { chosen, input } = await typed('/srv/locked');
      await userEvent.keyboard('{Enter}');
      expect(await says('path.refused', '/srv/locked')).toBeInTheDocument();
      expect(anyway()).toBeInTheDocument();
      await userEvent.clear(input);
      await userEvent.type(input, '/srv/odd{Enter}');
      expect(await says('path.unsure', '/srv/odd')).toBeInTheDocument();
      await userEvent.click(anyway()!);
      expect(chosen).toHaveBeenCalledWith('srv/odd/');
    });

    it('stands below what is found, and words without a slash never get such a row', async () => {
      const { input } = await typed('/srv/sh');
      expect(await row('shared')).toHaveAttribute('aria-selected', 'true');
      await userEvent.clear(input);
      await userEvent.type(input, 'nowhere');
      expect(screen.queryByRole('option')).toBeNull();
    });
  });

  it('Escape first empties the box, then closes', async () => {
    const { input } = await open();
    await row('projects');
    await userEvent.type(input, 'pho{Escape}');
    expect(input).toHaveValue('');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('combobox')).toBeNull());
  });

  it('leaves the Enter that ends a composed word to the input method', async () => {
    const { chosen, input } = await open();
    await userEvent.click(await row('photos'));
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
    expect(chosen).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 13 });
    expect(chosen).toHaveBeenCalledWith('home/ada/photos/');
  });

  it('says after 6 seconds that the computer takes long; "Try again" waits anew', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const slow = words.slow.replace('{{computer}}', 'atlas');
    render(<Host chosen={vi.fn()} silent />);
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(field());
    await box();
    expect(screen.queryByText(slow)).toBeNull();
    act(() => { vi.advanceTimersByTime(6100); });
    expect(await screen.findByText(slow)).toBeInTheDocument();
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole('button', { name: words.again }));
    await waitFor(() => expect(screen.queryByText(slow)).toBeNull());
  });

  // Wrong once (29 December): let go and asked for in one press, so the host saw no change and read nothing.
  it('"Try again" with the reads of the older path field reads the folder once more', async () => {
    const asked: (string | null)[] = [];
    function Old() {
      const [dir, want] = useState<string | null>(null);
      const [works, setWorks] = useState(false);
      // As a host does it: a read begins when the folder asked for changes, and the first one fails.
      useEffect(() => { asked.push(dir); if (dir !== null) setWorks(asked.filter((x) => x === dir).length > 1); }, [dir]);
      const came = dir !== null && works;
      return <FolderPick label="Folder" value="home/ada/photos/" onChange={vi.fn()} computerName="atlas" reads={{ dir: came ? dir : null, entries: came ? entriesOf(TREE, dir) : [], reading: false, failed: dir !== null && !works, want }} />;
    }
    render(<Old />);
    await userEvent.click(field());
    await userEvent.click(await screen.findByRole('button', { name: words.again }));
    expect(await row('documents')).toBeInTheDocument();
    expect(asked.slice(-3)).toEqual(['home/ada/', null, 'home/ada/']);
  });

  it('takes the reads of the older path field as they are', async () => {
    const chosen = vi.fn<(v: string) => void>();
    function Old() {
      const [dir, want] = useState<string | null>(null);
      return <FolderPick label="Folder" value="home/ada/photos/" onChange={chosen} computerName="atlas" reads={{ dir, entries: dir === null ? [] : entriesOf(TREE, dir), reading: false, failed: false, want }} />;
    }
    render(<Old />);
    await userEvent.click(field());
    await userEvent.click(await row('documents'));
    await userEvent.click(choose());
    expect(chosen).toHaveBeenCalledWith('home/ada/documents/');
  });

  it('without any reads the whole path is typed', async () => {
    const { chosen, input } = await open({ reads: null });
    await userEvent.type(input, '/srv/data');
    await userEvent.click(choose());
    expect(chosen).toHaveBeenCalledWith('srv/data/');
  });
});

describe('FolderBrowse, the list inside a window', () => {
  function Ask({ chosen, refuse }: { chosen: (path: string) => void; refuse?: (path: string) => string | null }) {
    const [place, want] = useState<ChooserPlace | null>(null);
    const [now, setNow] = useState<FolderBrowseState | null>(null);
    const known = place !== null && TREE[place.dir] !== undefined;
    const reads = { folder: { place: known ? place : null, entries: known ? entriesOf(TREE, place.dir) : [], ...(place && !known ? { failed: true, error: status(place.dir) } : {}) }, want, home: 'home/ada/' };
    return (
      <>
        <FolderBrowse label="Copy to" start="home/ada/projects/" computer="c1" computerName="atlas" reads={reads} onState={setNow} onChoose={chosen} {...(refuse ? { refuse } : {})} />
        <p>{now?.why ?? 'no reason'}</p>
        <button type="button" disabled={!now?.ready} onClick={() => now?.choose()}>{`Take ${now?.path ?? 'nothing'}`}</button>
      </>
    );
  }
  const take = (path: string) => screen.findByRole('button', { name: `Take ${path}` });

  it('opens where it is told to, draws no button of its own, and the window takes what is marked', async () => {
    const chosen = vi.fn<(v: string) => void>();
    render(<Ask chosen={chosen} />);
    await row('site');
    expect(await take('home/ada/projects/')).toBeEnabled();
    expect(screen.queryByRole('button', { name: new RegExp(`^${words.choose}`) })).toBeNull();
    await userEvent.click(await row('site'));
    await userEvent.click(await take('home/ada/projects/site/'));
    expect(chosen).toHaveBeenCalledWith('home/ada/projects/site/');
  });

  it('the arrow of its path lists the folders beside the open one, which stays as it is meanwhile', async () => {
    render(<Ask chosen={vi.fn()} />);
    await row('site');
    const beside = bar.beside.replace('{{name}}', 'projects');
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`${beside}$`) }));
    const above = await screen.findByRole('listbox', { name: beside });
    expect(await within(above).findByRole('option', { name: 'photos' })).toBeInTheDocument();
    expect(screen.getByText('site')).toBeInTheDocument();
    await userEvent.click(within(above).getByRole('option', { name: 'photos' }));
    expect(await take('home/ada/photos/')).toBeEnabled();
  });

  it('tells the window why a folder can\'t be taken before it is pressed', async () => {
    const chosen = vi.fn<(v: string) => void>();
    render(<Ask chosen={chosen} refuse={(path) => (path === 'home/ada/projects/' ? 'It is in here now.' : null)} />);
    await row('site');
    expect(await screen.findByText('It is in here now.')).toBeInTheDocument();
    expect(await take('home/ada/projects/')).toBeDisabled();
    await userEvent.click(await row('site'));
    expect(await screen.findByText('no reason')).toBeInTheDocument();
  });

  it('asks for a typed path before the window gets it', async () => {
    const chosen = vi.fn<(v: string) => void>();
    render(<Ask chosen={chosen} />);
    await row('site');
    await userEvent.type(await box(), '/srv/data');
    await row('Use /srv/data');
    await userEvent.click(await take('srv/data/'));
    expect(await screen.findByText(words['path.missing'].replace('{{path}}', '/srv/data').replace('{{computer}}', 'atlas'))).toBeInTheDocument();
    expect(chosen).not.toHaveBeenCalled();
  });
});
