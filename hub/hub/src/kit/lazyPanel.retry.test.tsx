// Vitest: a lazyPanel whose code does not arrive (offline for a moment, a deploy) never takes the page around it down.
// Closed, it says nothing and loads again when it is opened; open, only the panel says that it didn't load, with Try
// again: in a drawer of its own when the person can close it, else in its place. React keeps a lazy component's rejection
// for good, so the panel makes a new lazy component after a failure. An error of the panel's own code goes on to the page.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Component, type ReactNode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { lazyPanel, type LazyPanelOptions } from './lazyPanel';
import own from './lazyPanel.strings.en.json';

class Page extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? <p>the page is gone</p> : <><p>the page</p>{this.props.children}</>;
  }
}

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

const FAILED = "This didn't load";
interface PanelProps { open?: boolean; section?: string; onClose?: () => void; note?: string }
/** Loads that fail `times` times, then bring the panel. */
function failing(times: number, Panel: (p: PanelProps) => ReactNode = (p) => (p.open === false ? null : <p>panel {p.note}</p>)) {
  let calls = 0;
  return vi.fn(() => (++calls <= times ? Promise.reject(new TypeError('Failed to fetch dynamically imported module: /x.js')) : Promise.resolve({ Panel })));
}
const made = (times: number, options?: LazyPanelOptions) => {
  const load = failing(times);
  return { load, Panel: lazyPanel(load, 'Panel', options) };
};
const settled = (load: { mock: { calls: unknown[] } }, times: number) => waitFor(() => expect(load.mock.calls.length).toBe(times));
const quiet = () => new Promise((r) => setTimeout(r, 20));

test('drawn while closed: the page stays and nothing is said; opened, it loads again and comes', async () => {
  const { load, Panel } = made(1);
  const { rerender } = render(<Page><Panel open={false} onClose={() => {}} /></Page>);
  await settled(load, 1);
  await quiet();
  expect(screen.getByText('the page')).toBeInTheDocument();
  expect(screen.queryByText(FAILED)).toBeNull();
  rerender(<Page><Panel open onClose={() => {}} note="opened" /></Page>);
  expect(await screen.findByText('panel opened')).toBeInTheDocument();
  expect(load).toHaveBeenCalledTimes(2);
});

test('open: a drawer of its own says it, Try again brings the panel, and Close goes to the page', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const { load, Panel } = made(2);
  const onClose = vi.fn();
  render(<Page><Panel open onClose={onClose} /></Page>);
  expect(await screen.findByRole('dialog', { name: FAILED })).toBeInTheDocument();
  expect(screen.getByText('the page')).toBeInTheDocument();
  // Still offline: the drawer stays, ready for another try.
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await settled(load, 2);
  await quiet();
  expect(screen.getByRole('dialog', { name: FAILED })).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]!);
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('panel')).toBeInTheDocument();
  expect(screen.queryByRole('dialog', { name: FAILED })).toBeNull();
});

test('a part nobody can close says it in its place, with Try again', async () => {
  const { Panel } = made(1);
  render(<Page><Panel /></Page>);
  expect(await screen.findByText(FAILED)).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('panel')).toBeInTheDocument();
  expect(screen.getByText('the page')).toBeInTheDocument();
});

for (const place of ['a drawer', 'its place'] as const) test(`another try that fails too, not offline: the same button offers a reload, in ${place}`, async () => {
  const { load, Panel } = made(9);
  render(<Page><Panel open {...(place === 'a drawer' ? { onClose: () => {} } : {})} /></Page>);
  const button = await screen.findByRole('button', { name: 'Try again' });
  fireEvent.click(button);
  expect(await screen.findByText(own.failed)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: own.reload }), 'the button that has the focus stays').toBe(button);
  expect(load).toHaveBeenCalledTimes(2);
  expect(screen.getByText('the page')).toBeInTheDocument();
});

test('a style file that failed: a reload is offered at once, and the panel is never drawn without its look', async () => {
  let calls = 0;
  const load = vi.fn(() => (++calls === 1 ? Promise.reject(new Error('Unable to preload CSS for /assets/x.css')) : Promise.resolve({ Panel: (_: PanelProps) => <p>panel without its look</p> })));
  const Panel = lazyPanel(load, 'Panel');
  const { rerender } = render(<Page><Panel open={false} onClose={() => {}} /></Page>);
  await settled(load, 1);
  rerender(<Page><Panel open onClose={() => {}} /></Page>);
  expect(await screen.findByRole('button', { name: own.reload })).toBeInTheDocument();
  await Panel.preload().catch(() => {});
  expect(screen.queryByText('panel without its look')).toBeNull();
  expect(load).toHaveBeenCalledTimes(1);
});

test('a panel with another word for closed, and a part the page is whole without', async () => {
  const drawer = made(1, { closed: (p) => p.section === undefined });
  const offer = made(1, { failed: 'nothing' });
  render(<Page><drawer.Panel onClose={() => {}} /><offer.Panel /></Page>);
  await settled(drawer.load, 1);
  await settled(offer.load, 1);
  await quiet();
  expect(screen.getByText('the page')).toBeInTheDocument();
  expect(screen.queryByText(FAILED)).toBeNull();
});

test("an error of the panel's own code is not called a failed load: it goes on to the page", async () => {
  const Panel = lazyPanel(failing(0, () => { throw new Error('a fault in the panel'); }), 'Panel');
  render(<Page><Panel open onClose={() => {}} /></Page>);
  expect(await screen.findByText('the page is gone')).toBeInTheDocument();
});

for (const fault of [new ReferenceError('x is not defined'), new TypeError("Cannot read properties of undefined (reading 'x')")]) test(`a panel whose file came and failed while it ran (${fault.name}): the page gets the error, also from a closed panel`, async () => {
  const Panel = lazyPanel((): Promise<{ Panel: (p: PanelProps) => ReactNode }> => Promise.reject(fault), 'Panel');
  render(<Page><Panel open={false} onClose={() => {}} /></Page>);
  expect(await screen.findByText('the page is gone')).toBeInTheDocument();
});

test('another try brings the file, and its own code fails while it runs: the page gets the error, no reload is offered', async () => {
  let calls = 0;
  const Panel = lazyPanel((): Promise<{ Panel: (p: PanelProps) => ReactNode }> => Promise.reject(++calls === 1 ? new TypeError('Failed to fetch dynamically imported module: /x.js') : new ReferenceError('x is not defined')), 'Panel');
  render(<Page><Panel open onClose={() => {}} /></Page>);
  fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('the page is gone')).toBeInTheDocument();
  expect(calls, 'one press, one load').toBe(2);
});

// What Chrome, Firefox and Safari say when the file itself did not come: a TypeError too.
for (const words of ['Failed to fetch dynamically imported module: https://hub/x.js', 'error loading dynamically imported module: https://hub/x.js', 'Importing a module script failed.', "'text/html' is not a valid JavaScript MIME type."]) test(`a file that did not come ("${words.slice(0, 40)}") is no error of the page`, async () => {
  const Panel = lazyPanel((): Promise<{ Panel: (p: PanelProps) => ReactNode }> => Promise.reject(new TypeError(words)), 'Panel');
  render(<Page><Panel open onClose={() => {}} /></Page>);
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(screen.queryByText('the page is gone')).toBeNull();
});

test('drawn anew after a failed load, it loads again; a preload in between is enough', async () => {
  const one = made(1);
  const first = render(<Page><one.Panel /></Page>);
  await screen.findByText(FAILED);
  first.unmount();
  await one.Panel.preload();
  render(<Page><one.Panel /></Page>);
  expect(await screen.findByText('panel')).toBeInTheDocument();
  expect(one.load).toHaveBeenCalledTimes(2);
});

test('a load that worked is not repeated', async () => {
  const { load, Panel } = made(0);
  const { rerender } = render(<Panel key="a" />);
  await screen.findByText('panel');
  rerender(<Panel key="b" />);
  await screen.findByText('panel');
  expect(load).toHaveBeenCalledTimes(1);
});
