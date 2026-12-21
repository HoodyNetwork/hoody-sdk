// Vitest: a lazyPanel whose code failed to arrive once is tried again on the next open or preload. React keeps a lazy
// component's rejection for good, so the panel makes a new lazy component after a failure. A deploy's stale chunk has
// the shell's Reload; this is the transient network failure.
import { act, Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, test, vi } from 'vitest';
import { lazyPanel } from './lazyPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? <p>failed</p> : this.props.children;
  }
}

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 10)); });
afterEach(() => vi.restoreAllMocks());

function failingOnce() {
  let calls = 0;
  return vi.fn(() => {
    calls++;
    return calls === 1 ? Promise.reject(new Error('Failed to fetch dynamically imported module')) : Promise.resolve({ Panel: () => <p>panel</p> });
  });
}

test('after a failed load, the next open calls load() again and draws the panel', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const load = failingOnce();
  const Panel = lazyPanel(load, 'Panel');
  const host = document.createElement('div');
  const root = createRoot(host);
  await act(async () => root.render(<Boundary key="a"><Panel /></Boundary>));
  await settle();
  expect(host.textContent).toBe('failed');
  // Opened again (a fresh boundary, as a drawer opened again).
  await act(async () => root.render(<Boundary key="b"><Panel /></Boundary>));
  await settle();
  expect(load).toHaveBeenCalledTimes(2);
  expect(host.textContent).toBe('panel');
  root.unmount();
});

test('a preload after a failed load makes the next open draw the panel', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const load = failingOnce();
  const Panel = lazyPanel(load, 'Panel');
  const host = document.createElement('div');
  const root = createRoot(host);
  await act(async () => root.render(<Boundary key="a"><Panel /></Boundary>));
  await settle();
  expect(host.textContent).toBe('failed');
  await Panel.preload();
  await act(async () => root.render(<Boundary key="b"><Panel /></Boundary>));
  await settle();
  expect(load).toHaveBeenCalledTimes(2);
  expect(host.textContent).toBe('panel');
  root.unmount();
});

test('a load that worked is not repeated', async () => {
  const load = vi.fn(() => Promise.resolve({ Panel: () => <p>panel</p> }));
  const Panel = lazyPanel(load, 'Panel');
  const host = document.createElement('div');
  const root = createRoot(host);
  await act(async () => root.render(<Panel key="a" />));
  await settle();
  await act(async () => root.render(<Panel key="b" />));
  await settle();
  expect(load).toHaveBeenCalledTimes(1);
  expect(host.textContent).toBe('panel');
  root.unmount();
});
