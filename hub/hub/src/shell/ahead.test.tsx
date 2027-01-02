// Vitest: resting on a link loads its page and lets that page read ahead, once; passing over it, a link elsewhere and the page one is on
// load nothing; a read ahead that breaks breaks nothing.
import { act, fireEvent, render, screen } from '@app/testing';
import { boot } from '@core/test/env';
import type { PageManifest } from '@kit/page';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { KEEP_MS, LinkAhead, PlansAhead, REST_MS } from './ahead';
import { ShellDataProvider, type ShellData } from './context';

const read = vi.fn<(hash: string) => void>();
function pagesOf(ahead: (hash: string) => void = read) {
  const View = () => null;
  View.Ahead = ({ hash }: { hash: string }) => { ahead(hash); return <i data-testid="ahead" />; };
  const load = vi.fn(() => Promise.resolve({ default: View }));
  return { load, pages: [{ id: 'bots', path: '/bots', load }] as unknown as readonly PageManifest[] };
}
const show = (pages: readonly PageManifest[]) => render(<><LinkAhead pages={pages} /><a href="#/bots?sel=a"><b>Chief</b></a><a href="https://example.com/">Elsewhere</a><p>Words</p></>);
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => { boot(); vi.useFakeTimers(); read.mockClear(); window.location.hash = '#/'; });
afterEach(() => { vi.useRealTimers(); window.location.hash = ''; });

it('resting on a link loads its page and reads ahead for that address, and stops after a while', async () => {
  const { load, pages } = pagesOf();
  show(pages);
  fireEvent.pointerOver(screen.getByText('Chief'));
  await pass(REST_MS - 10);
  expect(load).not.toHaveBeenCalled();
  await pass(20);
  expect(load).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledWith('#/bots?sel=a');
  await pass(KEEP_MS + 10);
  expect(screen.queryByTestId('ahead')).toBeNull();
});

it('a pointer that only passes over it, and a link that leads elsewhere, load nothing', async () => {
  const { load, pages } = pagesOf();
  show(pages);
  fireEvent.pointerOver(screen.getByText('Chief'));
  await pass(20);
  fireEvent.pointerOver(screen.getByText('Words'));
  await pass(500);
  fireEvent.pointerOver(screen.getByText('Elsewhere'));
  await pass(500);
  expect(load).not.toHaveBeenCalled();
});

it('a press that starts counts at once; the page one is on is not read again', async () => {
  const { load, pages } = pagesOf();
  show(pages);
  fireEvent.pointerDown(screen.getByText('Chief'));
  await pass(0);
  expect(load).toHaveBeenCalledTimes(1);
  read.mockClear();
  window.location.hash = '#/bots?sel=a';
  fireEvent.pointerDown(screen.getByText('Chief'));
  await pass(500);
  expect(load).toHaveBeenCalledTimes(1);
});

it('a read ahead that fails leaves everything standing', async () => {
  const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { pages } = pagesOf(() => { throw new Error('no'); });
  show(pages);
  fireEvent.pointerDown(screen.getByText('Chief'));
  await pass(10);
  expect(screen.getByText('Chief')).toBeInTheDocument();
  said.mockRestore();
});

// Whoever has no computer goes on from the first page to the plans: their files come while the first page still asks.
const none = { realms: [], realmId: 'all', computers: [] } as ShellData;
const plansAt = (hash: string, data: ShellData) => {
  window.location.hash = hash;
  const home = vi.fn(() => Promise.resolve({ default: () => null })), plans = vi.fn(() => Promise.resolve({ default: () => null }));
  const pages = [{ id: 'home', path: '/', load: home }, { id: 'plans', path: '/plans', load: plans }] as unknown as readonly PageManifest[];
  render(<ShellDataProvider value={data}><PlansAhead pages={pages} /></ShellDataProvider>);
  return plans;
};

it('no computer at all, on the first page: the plans are loaded ahead, once', async () => {
  const plans = plansAt('#/', none);
  await pass(10);
  expect(plans).toHaveBeenCalledTimes(1);
});

it.each<[string, string, Partial<ShellData>]>([
  ['the computers are still being read', '#/', { computersRead: 'loading' }],
  ['they could not be read', '#/', { computersRead: 'unknown' }],
  ['more computers are to come', '#/', { computersMore: true }],
  ['there is a computer', '#/', { computers: [{ id: 'a', name: 'atlas' }] as ShellData['computers'] }],
  ['another page is open', '#/mail', {}],
])('the plans are not loaded ahead: %s', async (_, hash, data) => {
  const plans = plansAt(hash, { ...none, ...data });
  await pass(10);
  expect(plans).not.toHaveBeenCalled();
});

it.each([{ saveData: true, effectiveType: '4g' }, { effectiveType: '2g' }])('the plans are not loaded ahead where data is saved or the line is very slow: %o', async (connection) => {
  Object.defineProperty(navigator, 'connection', { configurable: true, value: connection });
  try {
    const plans = plansAt('#/', none);
    await pass(10);
    expect(plans).not.toHaveBeenCalled();
  } finally {
    Reflect.deleteProperty(navigator, 'connection');
  }
});
