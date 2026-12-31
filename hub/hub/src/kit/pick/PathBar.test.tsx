// Vitest: the path bar starts at "/" on every path, has one arrow at the open folder, which lists the folders beside it, and where it runs
// out of room its buttons go into one first, then the first folders fold.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PathBar, PathTrack, type PathReads } from './PathBar';
import { foldOf, piecesOf } from './pathBar.pure';

const reads = (over: Partial<PathReads> = {}): PathReads => ({ dir: null, entries: [], reading: false, failed: null, want: vi.fn(), ...over });
const names = () => [...screen.getByRole('list', { name: 'Path' }).querySelectorAll('[data-path-piece]')].map((b) => b.textContent);
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('the pieces', () => {
  it('begin with "/", in the home folder as anywhere', () => {
    expect(piecesOf('/')).toEqual([{ name: '/', path: '/' }]);
    expect(piecesOf('/home/ada').map((x) => x.path)).toEqual(['/', '/home', '/home/ada']);
  });
});

describe('foldOf', () => {
  it('folds nothing while everything fits, to the pixel', () => {
    expect(foldOf([30, 80, 90, 100], 300, 40)).toBe(0);
  });
  it('folds from "/" on, only as many as needed', () => {
    expect(foldOf([60, 80, 90, 100], 320, 40)).toBe(1);
    expect(foldOf([60, 80, 90, 100], 309, 40)).toBe(2);
  });
  it('never folds the open folder or the one above it', () => {
    expect(foldOf([30, 80, 90, 900], 100, 40)).toBe(2);
    expect(foldOf([30, 900], 100, 40)).toBe(0);
    expect(foldOf([900], 100, 40)).toBe(0);
  });
  it('folds nothing where the "…" would be no narrower than what it hides', () => {
    expect(foldOf([20, 200, 200], 100, 40)).toBe(0);
  });
});

describe('a bar without room', () => {
  /** Every name is 60 px wide, and every box has `room`. */
  const narrow = (room: number) => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(room);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 60, 20));
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  };
  const draw = (onGo = vi.fn(), onPin = vi.fn()) => {
    render(<PathBar path="/home/ada/documents/logs" computerName="atlas" reads={reads()} onGo={onGo} onPin={onPin} onPlace={vi.fn()} pinned={[{ id: 'x', path: '/srv', name: 'srv' }]} />);
    return { onGo, onPin };
  };
  it('puts copy, pin and the last folders into one button while the whole path still stands', () => {
    narrow(500);
    const { onPin } = draw();
    expect(names()).toEqual(['/', 'home', 'ada', 'documents', 'logs']);
    expect(screen.queryByRole('button', { name: 'Copy path' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Copy, pin, recent folders' }));
    expect(screen.getAllByRole('option').map((x) => x.textContent)).toEqual(['Copy path', 'Pin this folder', 'Type a path (Ctrl+L)', 'srv/srv']);
    fireEvent.click(screen.getByRole('option', { name: 'Pin this folder' }));
    expect(onPin).toHaveBeenCalledWith(true);
  });
  it('then folds the first folders into one button that lists them in full, "/" first', () => {
    narrow(300);
    const { onGo } = draw();
    expect(names()).toEqual(['documents', 'logs']);
    fireEvent.click(screen.getByRole('button', { name: 'Folders further up' }));
    expect(screen.getAllByRole('option').map((x) => x.textContent)).toEqual(['/', 'home/home', 'ada/home/ada']);
    fireEvent.click(screen.getAllByRole('option')[2]!);
    expect(onGo).toHaveBeenCalledWith('/home/ada');
  });
  it('with room every button stands by itself', () => {
    narrow(1200);
    draw();
    expect(screen.getByRole('button', { name: 'Copy path' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy, pin, recent folders' })).toBeNull();
  });
  it('under a finger nothing folds: every folder stands in the row, which slides', () => {
    narrow(300);
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(hover: none)', media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    draw();
    expect(names()).toEqual(['/', 'home', 'ada', 'documents', 'logs']);
    expect(screen.getByRole('list', { name: 'Path' })).toHaveAttribute('data-slides');
  });
  it('under a finger the open folder has its menu in the "…" with any room', async () => {
    narrow(1200);
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(hover: none)', media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
    const open = vi.fn();
    render(<PathBar path="/home/ada" computerName="atlas" reads={reads()} onGo={vi.fn()} menu={{ asked: undefined, open }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy, pin, recent folders' }));
    fireEvent.click(screen.getByRole('option', { name: 'All actions for this folder' }));
    await waitFor(() => expect(open).toHaveBeenCalledWith(expect.any(Element), '/home/ada'));
  });
});

describe('PathBar', () => {
  it('a press on a piece opens it, "/" the root', () => {
    const onGo = vi.fn();
    render(<PathBar path="/home/ada/documents" computerName="atlas" reads={reads()} onGo={onGo} />);
    expect(names()).toEqual(['/', 'home', 'ada', 'documents']);
    fireEvent.click(screen.getByRole('button', { name: '/' }));
    fireEvent.click(screen.getByRole('button', { name: 'ada' }));
    expect(onGo.mock.calls).toEqual([['/'], ['/home/ada']]);
  });

  it('Ctrl+L turns it into a field with the whole path', () => {
    render(<PathBar path="/home/ada" computerName="atlas" reads={reads()} onGo={vi.fn()} />);
    fireEvent.keyDown(window, { key: 'l', ctrlKey: true });
    expect(screen.getByRole('combobox', { name: 'Path on atlas' })).toHaveValue('/home/ada');
  });

  it('the open folder has the only arrow: it asks for the folder above and lists the folders beside it, not the files', () => {
    const want = vi.fn();
    render(<PathBar path="/home/ada" computerName="atlas" reads={reads({ dir: '/home', entries: [{ name: 'bo', dir: true }, { name: 'ada', dir: true }, { name: 'a.txt', dir: false }], want })} onGo={vi.fn()} />);
    expect(within(screen.getByRole('list', { name: 'Path' })).getAllByRole('button').map((x) => x.getAttribute('aria-expanded'))).toEqual([null, null, 'false']);
    fireEvent.click(screen.getByRole('button', { name: /Folders beside ada/ }));
    expect(want).toHaveBeenCalledWith('/home');
    expect(screen.getAllByRole('option').map((x) => x.textContent)).toEqual(['ada', 'bo']);
    expect(screen.getByRole('option', { name: 'ada' })).toHaveAttribute('aria-selected', 'true');
  });

  it('at "/" the arrow lists the folders in it: there are none beside it', () => {
    const want = vi.fn();
    render(<PathBar path="/" computerName="atlas" reads={reads({ dir: '/', entries: [{ name: 'srv', dir: true }], want })} onGo={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Folders in \// }));
    expect(want).toHaveBeenCalledWith('/');
    expect(screen.getAllByRole('option').map((x) => x.textContent)).toEqual(['srv']);
  });

  it('says the whole path on hover', () => {
    render(<PathBar path="/home/ada" computerName="atlas" reads={reads()} onGo={vi.fn()} />);
    expect(screen.getByRole('list', { name: 'Path' })).toHaveAttribute('title', '/home/ada');
  });
});

describe('a list with a search', () => {
  const open = (onGo = vi.fn()) => {
    render(<PathBar path="/home" computerName="atlas" reads={reads({ dir: '/', entries: [{ name: 'srv', dir: true }, { name: 'home', dir: true }] })} onGo={onGo} />);
    fireEvent.click(screen.getByRole('button', { name: /Folders beside home/ }));
    return { onGo, find: screen.getByRole('textbox', { name: 'Find a folder' }) };
  };
  it('the first Escape empties the search, the second closes the list', () => {
    const { find } = open();
    fireEvent.change(find, { target: { value: 'sr' } });
    expect(screen.getAllByRole('option')).toHaveLength(1);
    fireEvent.keyDown(find, { key: 'Escape' });
    expect(find).toHaveValue('');
    expect(screen.getAllByRole('option')).toHaveLength(2);
    fireEvent.keyDown(find, { key: 'Escape' });
    expect(screen.queryByRole('option')).toBeNull();
  });
  it('an Enter that ends a composed word opens nothing; the person\'s own Enter does', () => {
    const { find, onGo } = open();
    fireEvent.change(find, { target: { value: 'srv' } });
    fireEvent.keyDown(find, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(find, { key: 'Enter', keyCode: 229 });
    expect(onGo).not.toHaveBeenCalled();
    fireEvent.keyDown(find, { key: 'Enter' });
    expect(onGo).toHaveBeenCalledWith('/srv');
  });
  it('the field names the marked row, and it is there', () => {
    const { find } = open();
    fireEvent.keyDown(find, { key: 'ArrowDown' });
    expect(document.getElementById(find.getAttribute('aria-activedescendant')!)).toHaveAttribute('data-hot');
  });
});

describe('the menu of a piece', () => {
  const draw = (menu?: { asked: string | undefined; open: (at: Element, path: string) => void }) =>
    render(<PathBar path="/home/ada" computerName="atlas" reads={reads({ dir: '/home', entries: [{ name: 'ada', dir: true }] })} onGo={vi.fn()} {...(menu ? { menu } : {})} />);
  it('a right click and "." on a piece ask for its own folder, also on "/"', () => {
    const open = vi.fn();
    draw({ asked: undefined, open });
    expect(fireEvent.contextMenu(screen.getByRole('button', { name: 'home' }))).toBe(false);
    fireEvent.keyDown(screen.getByRole('button', { name: /^ada/ }), { key: '.' });
    fireEvent.contextMenu(screen.getByRole('button', { name: '/' }));
    expect(open.mock.calls.map((x) => x[1])).toEqual(['/home', '/home/ada', '/']);
  });
  it('with Shift a right click keeps the own menu of the browser', () => {
    const open = vi.fn();
    draw({ asked: undefined, open });
    expect(fireEvent.contextMenu(screen.getByRole('button', { name: 'home' }), { shiftKey: true, button: 2 })).toBe(true);
    expect(open).not.toHaveBeenCalled();
  });
  it('a "." typed into the search of a list is a letter there', () => {
    const open = vi.fn();
    draw({ asked: undefined, open });
    fireEvent.click(screen.getByRole('button', { name: /Folders beside ada/ }));
    expect(fireEvent.keyDown(screen.getByRole('textbox', { name: 'Find a folder' }), { key: '.' })).toBe(true);
    expect(open).not.toHaveBeenCalled();
  });
  it('without a menu of the host there are no dots, and a right click is left to the browser', () => {
    draw();
    expect(document.querySelector('[data-thing-dots]')).toBeNull();
    expect(fireEvent.contextMenu(screen.getByRole('button', { name: 'home' }))).toBe(true);
  });
});

describe('PathTrack', () => {
  it('is the pieces alone: they lead on, and there is no Up, Copy path or field to type in', () => {
    const onGo = vi.fn();
    render(<PathTrack path="/home/ada" reads={reads()} onGo={onGo} />);
    expect(names()).toEqual(['/', 'home', 'ada']);
    fireEvent.click(screen.getByRole('button', { name: 'home' }));
    expect(onGo).toHaveBeenCalledWith('/home');
    for (const name of ['One folder up', 'Copy path', 'Type a path (Ctrl+L)']) expect(screen.queryByRole('button', { name })).toBeNull();
  });
  it('without reads the open folder is its name alone, and a root with a name says it', () => {
    const show = (name: string) => (name === '/' ? '~' : name);
    render(<PathTrack path="/src" onGo={vi.fn()} show={show} full={(path) => `~${path}`} />);
    expect(names()).toEqual(['~', 'src']);
    expect(screen.getByRole('list', { name: 'Path' }).textContent).toBe('~/src');
    expect(screen.queryByRole('button', { name: /src/ })).toBeNull();
  });
});
