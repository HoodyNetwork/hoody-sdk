// The way back passes a place whose page says that the open thing is gone (kit useHere), in both directions.
import { act, render } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => {
  const told = new Set<() => void>();
  const nav = {
    entries: [] as { path: string; key: string }[],
    i: 0,
    keeps: false,
    listen: (f: () => void) => { told.add(f); return () => void told.delete(f); },
    tell: () => { for (const f of [...told]) f(); },
    now: () => nav.entries[nav.i]!,
    push: (path: string) => { nav.entries = [...nav.entries.slice(0, nav.i + 1), { path, key: `k${nav.entries.length}-${path}` }]; nav.i = nav.entries.length - 1; nav.tell(); },
    go: (by: number) => { nav.i += by; nav.tell(); },
  };
  return nav;
});
const router = vi.hoisted(() => ({ history: { get location() { return { href: nav.now().path, state: { __TSR_index: nav.i, __TSR_key: nav.now().key } }; }, go: (by: number) => nav.go(by) }, subscribe: () => () => undefined }));

vi.mock('@tanstack/react-router', async (load) => ({ ...(await load<object>()), useRouter: () => router }));
vi.mock('@kit/nav', async (load) => {
  const at = () => useSyncExternalStore(nav.listen, nav.now, nav.now);
  const none = {}, open = { sel: 'm1' }, second = { page: '2' }, documents = { docpage: '2' };
  return { ...(await load<object>()), usePathname: () => at().path.split('?')[0], useLocationEntry: () => at().key, keptScroll: () => nav.keeps, useSearch: () => { const { path } = at(); return path.includes('?sel=m1') ? open : path.includes('?page=2') ? second : path.includes('?docpage=2') ? documents : none; }, useGo: () => () => undefined };
});
const data = vi.hoisted(() => ({ realmId: 'r', realms: [], computers: [], computerId: undefined as string | undefined }));
vi.mock('../context', async (load) => ({ ...(await load<object>()), useShellData: () => data }));
vi.mock('../menuWork', () => ({ useMenuBots: () => [], useMenuChats: () => [], botHref: () => '' }));
vi.mock('../pageLinks', async (load) => ({ ...(await load<object>()), useServedPages: () => [], usePageLink: () => null }));
vi.mock('../entryOwner', () => ({ accountMark: () => 'me' }));
const core = vi.hoisted(() => ({ account: 'me' }));
vi.mock('@core', async (load) => ({ ...(await load<object>()), useCore: () => core }));

const restored = vi.hoisted(() => vi.fn());
vi.mock('./scroll', async (load) => ({ ...(await load<object>()), restoreScroll: restored }));

const { useHere } = await import('./here');
const { useGoLastLeft, useKeepTrail, useWayBack } = await import('./way');

const gone = new Set<string>(), whole = new Set<string>();
function Page({ path }: { path: string }) { useHere({ gone: gone.has(path), whole: whole.has(path) }); return null; }
let way: ReturnType<typeof useWayBack>;
let last: ReturnType<typeof useGoLastLeft>;
function Hub() {
  useKeepTrail();
  last = useGoLastLeft();
  way = useWayBack();
  const { path } = useSyncExternalStore(nav.listen, nav.now, nav.now);
  return <Page key={path} path={path} />;
}
const names = () => way.back.map((p) => p.name);

describe('a thing that is gone', () => {
  beforeEach(() => { gone.clear(); });
  it('is passed on the way back and on the way forward, and leaves the list', () => {
    nav.push('/home');
    render(<Hub />);
    act(() => nav.push('/files'));
    act(() => nav.push('/mail'));
    expect(names()).toEqual(['files', 'home']);
    gone.add('/files');
    act(() => way.go(way.back[0]!));
    expect(nav.now().path).toBe('/home');
    expect(way.back).toEqual([]);
    expect(way.ahead.map((p) => p.name)).toEqual(['mail']);
    act(() => way.go(way.ahead[0]!));
    expect(nav.now().path).toBe('/mail');
    expect(names()).toEqual(['home']);
  });
  it('stays on the page when a link led to it: only a step of the way back moves on', () => {
    gone.add('/notes');
    act(() => nav.push('/home'));
    render(<Hub />);
    act(() => nav.push('/notes'));
    expect(nav.now().path).toBe('/notes');
  });
});

describe("a computer's program", () => {
  it('leads back to the Board when it was opened there, and to the computer when it was opened there', () => {
    act(() => nav.push('/home'));
    render(<Hub />);
    act(() => nav.push('/board'));
    act(() => nav.push('/board/open/atlas.00a1/terminal-1'));
    expect([way.back[0]!.path, way.back[0]!.to]).toEqual(['board', '/board']);
    act(() => nav.push('/computers?sel=m1'));
    act(() => nav.push('/board/open/atlas.00a1/terminal-1'));
    expect(way.back[0]!.path).toBe('computers');
    act(() => nav.push('/files'));
    expect(way.back[0]!.to).toBe('/board/open/atlas.00a1/terminal-1');
  });
});

describe('a page below another page', () => {
  it('is a place of its own, so the way leads back to the page above it', () => {
    act(() => nav.push('/home'));
    render(<Hub />);
    act(() => nav.push('/computers'));
    act(() => nav.push('/computers/servers'));
    expect(way.back[0]!.to).toBe('/computers');
    act(() => nav.push('/computers'));
    expect(way.back[0]!.to).toBe('/computers/servers');
  });
});

describe('a link that chooses its computer before it leads away', () => {
  it('leaves the place it came from on its own computer', () => {
    data.computerId = 'atlas';
    act(() => nav.push('/home'));
    const { rerender } = render(<Hub />);
    data.computerId = 'ember';
    rerender(<Hub />);
    act(() => nav.push('/files'));
    expect([way.back[0]!.computer, way.here!.computer]).toEqual(['atlas', 'ember']);
    data.computerId = undefined;
  });
});

describe('a step back to a place about another computer', () => {
  it('asks for it when the list has more pages than were read, and leaves it when the list is whole', () => {
    for (const [more, asked] of [[true, ['late']], [false, []]] as const) {
      const set: string[] = [];
      Object.assign(data, { computerId: 'late', computers: [{ id: 'one', name: 'one' }], computersMore: more, setComputer: (id: string) => set.push(id) });
      act(() => nav.push('/home'));
      const { rerender, unmount } = render(<Hub />);
      act(() => nav.push('/files'));
      data.computerId = 'one';
      rerender(<Hub />);
      act(() => nav.push('/mail'));
      act(() => way.go(way.back[0]!));
      expect(set).toEqual(asked);
      unmount();
    }
    Object.assign(data, { computerId: undefined, computers: [], computersMore: undefined, setComputer: undefined });
  });
});

describe('a thing that stands in place of its list', () => {
  beforeEach(() => { gone.clear(); whole.clear(); });
  it('leads back to the list, and the list to where one was before', () => {
    whole.add('/mail?sel=m1');
    act(() => nav.push('/home'));
    render(<Hub />);
    act(() => nav.push('/mail'));
    const before = way.back.length;
    act(() => nav.push('/mail?sel=m1'));
    expect(way.back.length).toBe(before + 1);
    expect(way.back[0]!.path).toBe('mail');
    act(() => way.go(way.back[0]!));
    expect(nav.now().path).toBe('/mail');
    expect(way.back[0]!.path).toBe('home');
    act(() => way.go(way.ahead[0]!));
    act(() => nav.push('/mail'));
    expect(way.back.map((p) => p.path).slice(0, 2)).toEqual(['mail', 'mail']);
  });
  it('is no jump while both stand side by side', () => {
    act(() => nav.push('/files'));
    render(<Hub />);
    act(() => nav.push('/mail'));
    act(() => nav.push('/mail?sel=m1'));
    expect(way.back[0]!.path).toBe('files');
  });
});

describe('the place left last', () => {
  it('is one press away, and so is the way back from it', () => {
    act(() => nav.push('/home'));
    render(<Hub />);
    act(() => nav.push('/files'));
    act(() => nav.push('/notes/x'));
    const seen = [1, 2, 3].map(() => { act(() => { last(); }); return nav.now().path; });
    expect(seen).toEqual(['/files', '/notes/x', '/files']);
  });
});

describe('an arrow back inside a page', () => {
  // The list and the thing opened from it are one page: '?sel=m1' is the thing.
  const box = () => document.querySelector<HTMLElement>('#box')!;
  const scrollTo = (top: number) => { box().scrollTop = top; box().dispatchEvent(new Event('scroll')); };
  const press = (id: string) => document.getElementById(id)!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  beforeEach(() => {
    document.getElementById('hub-main')?.remove();
    document.body.insertAdjacentHTML('beforeend', '<main id="hub-main"><button id="arrow"><svg data-icon-back=""></svg></button><button id="other"></button><div id="box"></div></main>');
    let top = 0;
    Object.defineProperties(box(), { scrollHeight: { value: 2000 }, clientHeight: { value: 400 }, scrollTop: { get: () => top, set: (v: number) => { top = v; } } });
    act(() => nav.push('/home'));
    restored.mockClear();
  });

  it.each([
    ['a new entry', () => nav.push('/apps')],
    ['the same entry, replaced', () => { nav.entries[nav.i] = { path: '/apps', key: 'replaced' }; nav.tell(); }],
  ])('puts the list back where it was left (%s); any other way opens it at its top', (_, close) => {
    render(<Hub />);
    act(() => nav.push('/apps'));
    scrollTo(340);
    act(() => nav.push('/apps?sel=m1'));
    scrollTo(0);
    press('arrow');
    act(close);
    expect(restored).toHaveBeenCalledTimes(1);
    expect(restored.mock.calls[0]![0]).toEqual({ '/2': 340 });
    restored.mockClear();
    act(() => nav.push('/apps?sel=m1'));
    press('other');
    act(() => nav.push('/apps'));
    expect(restored).not.toHaveBeenCalled();
  });

  it.each(['page', 'docpage'])('is no way back between two pages of a long table (?%s=)', (param) => {
    render(<Hub />);
    act(() => nav.push('/scripts'));
    scrollTo(700);
    act(() => nav.push(`/scripts?${param}=2`));
    press('arrow');
    act(() => nav.push('/scripts'));
    expect(restored).not.toHaveBeenCalled();
  });

  it('does not give the list of one computer the place of another one\'s', () => {
    data.computerId = 'atlas';
    const { rerender } = render(<Hub />);
    act(() => nav.push('/scripts'));
    scrollTo(340);
    act(() => nav.push('/home'));
    data.computerId = 'ember';
    rerender(<Hub />);
    act(() => nav.push('/scripts?sel=m1'));
    press('arrow');
    act(() => nav.push('/scripts'));
    expect(restored).not.toHaveBeenCalled();
    data.computerId = undefined;
  });

  it('keeps the place for the computer that was left, when a link chose another one just before it led away', () => {
    data.computerId = 'juno';
    const { rerender } = render(<Hub />);
    act(() => nav.push('/schedules'));
    scrollTo(340);
    data.computerId = 'opal';
    rerender(<Hub />);
    act(() => nav.push('/schedules?sel=m1'));
    press('arrow');
    act(() => nav.push('/schedules'));
    expect(restored).not.toHaveBeenCalled();
    // On the computer that was left its list still has its place.
    act(() => nav.push('/home'));
    data.computerId = 'juno';
    rerender(<Hub />);
    act(() => nav.push('/schedules?sel=m1'));
    press('arrow');
    act(() => nav.push('/schedules'));
    expect(restored.mock.calls.at(-1)?.[0]).toEqual({ '/2': 340 });
    data.computerId = undefined;
  });

  it('is no way back between two things of the page', () => {
    render(<Hub />);
    act(() => nav.push('/mail/a'));
    scrollTo(500);
    act(() => nav.push('/mail/b'));
    press('arrow');
    act(() => nav.push('/mail/a'));
    expect(restored).not.toHaveBeenCalled();
  });

  it('opens a thing at its top from a list that was scrolled; a filter, and a step back, leave the place alone', () => {
    const main = document.getElementById('hub-main')!;
    render(<Hub />);
    act(() => nav.push('/apps'));
    main.scrollTop = 380;
    act(() => nav.push('/apps?page=2'));
    expect(main.scrollTop).toBe(380);
    act(() => nav.push('/apps?sel=m1'));
    expect(main.scrollTop).toBe(0);
    main.scrollTop = 120;
    act(() => nav.go(-1));
    expect(main.scrollTop).toBe(120);
    act(() => nav.push('/mail/a'));
    // A window over the page that names a thing (keepScroll): the page behind it stays.
    act(() => nav.push('/apps'));
    main.scrollTop = 380;
    nav.keeps = true;
    act(() => nav.push('/apps?sel=m1'));
    expect(main.scrollTop).toBe(380);
    act(() => nav.push('/apps'));
    expect(main.scrollTop).toBe(380);
    nav.keeps = false;
    // A thing that opens in its own row replaces the entry, and so does its closing: the list stays.
    const replace = (path: string) => act(() => { nav.entries[nav.i] = { path, key: `r-${path}` }; nav.tell(); });
    replace('/apps?sel=m1');
    expect(main.scrollTop).toBe(380);
    replace('/apps');
    expect(main.scrollTop).toBe(380);
    act(() => nav.push('/mail/a'));
    main.scrollTop = 500;
    act(() => nav.push('/mail/b'));
    expect(main.scrollTop).toBe(0);
  });
});
