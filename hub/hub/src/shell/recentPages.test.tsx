// The pages last visited stay loaded, at rest, so the way back shows them at once as they were left (useKeepPage('recent')).
// What must hold: nothing of another account or realm, no secret, no window left open and no discarded work comes back;
// a page at rest runs nothing and asks nothing; its content stands there before any answer.
// drawn: rest and return are the work of React's own Activity and of the router together, which only a drawn page has
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Fragment, type ReactElement, type ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '@kit/controls/Button';
import { SecretInput } from '@kit/forms/Secret';
import { LeaveGuard } from '@kit/overlays/LeaveGuard';
import { useNotKeptWhile } from '@kit/navhold';
import { useSubPath } from '@kit/nav';
import { definePage, type PageManifest } from '@kit/page';
import '../app/fixtures';
import { buildPageRouter } from '../app/pageRouter';
import type * as Host from './pageHost';
import { ShellView, useKeepPage } from './pageHost';
import { RECENT_MAX, RECENT_MS } from './recentPages';

/** What the router said at each draw: whether the page shown is a step behind the address. */
let waits: boolean[] = [];
vi.mock('./pageHost', async (own) => {
  const real = await own<typeof Host>();
  return { ...real, NavPending: ({ on }: { on: boolean }) => { waits.push(on); return real.NavPending({ on }); } };
});

let answers: ((v: string) => void)[] = [];
let mounts = 0;
let running = 0;
let draws = 0;
let extra: () => ReactNode = () => null;

/** A page with a read, typed text and a timer of its own. */
function List() {
  useKeepPage('recent');
  draws += 1;
  const { data } = useQuery({ queryKey: ['list'], queryFn: () => new Promise<string>((r) => answers.push(r)), staleTime: 0, refetchInterval: 20 });
  const [text, setText] = useState('');
  useState(() => (mounts += 1));
  useEffect(() => {
    running += 1;
    return () => { running -= 1; };
  }, []);
  return (
    <>
      <h1 data-hub-title tabIndex={-1}>List</h1>
      <p data-testid="list">{data ?? 'reading'}</p>
      <input aria-label="Words" value={text} onChange={(e) => setText(e.target.value)} />
      {extra()}
    </>
  );
}
const Sends = () => { useNotKeptWhile(() => true); return <p>sending</p>; };
const plain = (name: string, recent = false) => function Plain(): ReactElement {
  useKeepPage(recent ? 'recent' : false);
  return <h1 data-hub-title tabIndex={-1}>{name}</h1>;
};
function Two(): ReactElement {
  useKeepPage('recent');
  return <><h1 data-hub-title tabIndex={-1}>Two</h1><p>{useSubPath('/two').length > 0 ? 'the talk' : 'the list'}</p></>;
}
let ages = 0;
/** A page that says how long ago something was, worked out as it is drawn. */
function Ages(): ReactElement {
  useKeepPage('recent');
  ages += 1;
  return <><h1 data-hub-title tabIndex={-1}>Ages</h1><p data-testid="age">{Math.floor((Date.now() - SINCE) / 60_000)} minutes ago</p></>;
}
const SINCE = Date.now();
const strings = { title: 'Page' } as const;
const page =(id: string, component: () => ReactElement): PageManifest =>
  definePage({ id, path: `/${id}`, title: 'title', layout: 'settings', load: async () => ({ default: component }), status: 'ready', sensitive: false, strings });
const PAGES = [page('list', List), page('home', plain('Home')), page('one', plain('One', true)), page('two', Two), page('three', plain('Three', true)), page('ages', Ages)];

let switchTo: (who: string) => void = () => undefined;
let views: string[] = [];
const toView = (path: string) => { views.push(path); };
/** As the shell holds the pages: under a key of the account and realm shown. */
function Shell({ children }: { children: ReactNode }) {
  const [who, set] = useState('ann');
  switchTo = set;
  return <Fragment key={who}><ShellView value={toView}><main id="hub-main">{children}</main></ShellView></Fragment>;
}

async function open(path = '/list') {
  const client = new QueryClient();
  const router = buildPageRouter(PAGES, { queryClient: client, history: createMemoryHistory({ initialEntries: [path] }) }, (_pages, routed) => <Shell>{routed}</Shell>);
  await act(async () => {
    render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  /** The page is in sight and awake, and the one before it at rest or gone. */
  const stands = (id: string) => waitFor(() => {
    expect(slot(id)).not.toBeNull();
    expect(slot(id)).not.toHaveAttribute('data-hub-page-hidden');
    expect(document.querySelector('[data-hub-page-leaving]')).toBeNull();
  });
  await stands(path.slice(1));
  // Not awaited: a guard that asks holds the step until it is answered.
  return { stands, go: async (href: string) => { await act(async () => { void router.navigate({ href } as never); }); await stands(href.slice(1).split('/')[0]!); } };
}
/** The answers that wait arrive; the reads tell the page a moment later. */
const answer = (v: string) => act(async () => { for (const a of answers.splice(0)) a(v); await new Promise((r) => setTimeout(r, 20)); });
const slot = (id: string) => document.querySelector(`[data-hub-page="${id}"]`);

/** Long enough for a page that still asked to ask again, several times. */
const rounds = () => act(async () => { for (let i = 0; i < 8; i += 1) await new Promise((r) => setTimeout(r, 20)); });

beforeEach(() => { answers = []; mounts = 0; running = 0; draws = 0; extra = () => null; views = []; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.body.innerHTML = ''; });

describe('ages on a page that comes back', () => {
  it('are right again after a minute away, and a quick way back draws nothing for them', async () => {
    const { go } = await open('/ages');
    expect(screen.getByTestId('age')).toHaveTextContent('0 minutes ago');
    await go('/home');
    const drawn = ages;
    await go('/ages');
    expect(ages).toBe(drawn);
    await go('/home');
    const real = Date.now.bind(Date);
    vi.spyOn(Date, 'now').mockImplementation(() => real() + 5 * 60_000);
    await go('/ages');
    await waitFor(() => expect(screen.getByTestId('age')).toHaveTextContent('5 minutes ago'));
    expect(ages).toBe(drawn + 1);
  });

  it('are right again after a long stay on the page and a moment on another, and after many short hops', async () => {
    const { go } = await open('/ages');
    const real = Date.now.bind(Date);
    let later = 5 * 60_000;
    vi.spyOn(Date, 'now').mockImplementation(() => real() + later);
    await go('/home');
    await go('/ages');
    await waitFor(() => expect(screen.getByTestId('age')).toHaveTextContent('5 minutes ago'));
    // Never away for a whole minute, but the ages were drawn more than one ago.
    for (let i = 0; i < 2; i += 1) {
      later += 20_000;
      await go('/home');
      later += 20_000;
      await go('/ages');
    }
    await waitFor(() => expect(screen.getByTestId('age')).toHaveTextContent('6 minutes ago'));
  });
});

describe('the pages last visited', () => {
  it('the way back shows the page as it was, before any answer, with its typed text', async () => {
    const { go } = await open();
    await answer('eleven rows');
    fireEvent.change(screen.getByLabelText('Words'), { target: { value: 'half a sentence' } });
    await go('/home');
    expect(slot('list')).toHaveAttribute('data-hub-page-hidden');
    await go('/list');
    expect(slot('list')).not.toHaveAttribute('data-hub-page-hidden');
    expect(screen.getByTestId('list')).toBeVisible();
    expect(screen.getByTestId('list')).toHaveTextContent('eleven rows');
    expect(screen.getByLabelText('Words')).toHaveValue('half a sentence');
    expect(mounts).toBe(1);
    // Behind it, the page asks again, and the new answer takes the old one's place.
    await waitFor(() => expect(answers.length).toBeGreaterThan(0));
    await answer('twelve rows');
    expect(screen.getByTestId('list')).toHaveTextContent('twelve rows');
  });

  it('at rest it runs nothing, asks nothing and is not drawn', async () => {
    const { go } = await open();
    await answer('eleven rows');
    await go('/home');
    await waitFor(() => expect(running).toBe(0));
    answers = [];
    const before = draws;
    await rounds();
    expect(answers).toHaveLength(0);
    expect(draws).toBe(before);
    await go('/list');
    await waitFor(() => expect(running).toBe(1));
  });

  it('the core view moves with every switch, also to a page that stood loaded', async () => {
    const { go } = await open();
    await go('/home');
    await go('/list');
    expect(views).toEqual(['/home', '/list']);
  });

  it('the way back shows at once; a move inside the page answers the press first and is built after it', async () => {
    const { go } = await open('/two');
    await go('/home');
    waits = [];
    await go('/two');
    expect(waits).not.toContain(true);
    await go('/two/deep');
    expect(screen.getByText('the talk')).toBeVisible();
    expect(waits).toContain(true);
  });

  it('back to a page that stands loaded, but at another address than it was left at: that is built behind the page shown', async () => {
    const { go } = await open('/two');
    await go('/home');
    waits = [];
    await go('/two/deep');
    expect(screen.getByText('the talk')).toBeVisible();
    expect(waits).toContain(true);
    await go('/home');
    waits = [];
    await go('/two/deep');
    expect(waits).not.toContain(true);
  });

  it('another account or realm: nothing of the pages before is left, shown or hidden', async () => {
    const { go, stands } = await open();
    await answer("ann's rows");
    fireEvent.change(screen.getByLabelText('Words'), { target: { value: "ann's words" } });
    await go('/one');
    expect(slot('list')).not.toBeNull();
    await act(async () => { switchTo('ben'); });
    expect(slot('list')).toBeNull();
    expect(document.body.innerHTML).not.toContain("ann's");
    await stands('one');
    await go('/list');
    expect(mounts).toBe(2);
    expect(screen.getByLabelText('Words')).toHaveValue('');
  });

  it.each([
    ['a place for a secret', () => <SecretInput label="Token" value="s3cret" onChange={() => undefined} />],
    ['a password field', () => <input type="password" aria-label="Password" defaultValue="s3cret" />],
    ['an open window', () => createPortal(<div role="dialog" aria-label="Window">open</div>, document.body)],
    ['an open menu', () => createPortal(<div role="menu" aria-label="Menu">open</div>, document.body)],
    ['a program', () => <iframe title="program" />],
    ['unsaved work that was discarded', () => <LeaveGuard active onBlock={(go) => { go(); }} />],
    ['something being sent', () => <Sends />],
    ['a button at work', () => <Button busy>Save</Button>],
  ])('with %s in it the page unloads as it is left', async (_what, part) => {
    extra = part;
    const { go } = await open();
    await go('/home');
    expect(slot('list')).toBeNull();
    expect(document.body.innerHTML).not.toContain('s3cret');
    extra = () => null;
    await go('/list');
    expect(mounts).toBe(2);
  });

  it('only the last ones stay, and none for ever', async () => {
    const { go } = await open();
    await go('/one');
    await go('/two');
    await go('/three');
    expect(slot('list')).not.toBeNull();
    await go('/home');
    expect(document.querySelectorAll('[data-hub-page-hidden]')).toHaveLength(RECENT_MAX);
    expect(slot('list')).toBeNull();
  });

  it('after its time at rest a page unloads', async () => {
    const real = window.setTimeout.bind(window), late: (() => void)[] = [];
    vi.spyOn(window, 'setTimeout').mockImplementation(((run: () => void, ms?: number) => (ms === RECENT_MS ? late.push(run) : real(run, ms))) as never);
    const { go } = await open();
    await go('/home');
    expect(slot('list')).not.toBeNull();
    expect(late).toHaveLength(1);
    act(() => { late[0]!(); });
    expect(slot('list')).toBeNull();
  });

  it('a page that stayed stands at its old place; one that is built anew opens at its top', async () => {
    const { go } = await open();
    const main = document.getElementById('hub-main')!;
    const scrolled = async (from: string, to: string) => {
      await go(from);
      main.scrollTop = 300;
      fireEvent.scroll(main);
      await go(to);
      expect(main.scrollTop).toBe(0);
      await go(from);
      return main.scrollTop;
    };
    expect(await scrolled('/list', '/home')).toBe(300);
    expect(await scrolled('/home', '/one')).toBe(0);
  });
});
