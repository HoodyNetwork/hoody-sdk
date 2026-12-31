// The Live bar inside an open overlay: the overlay's root says so itself (`data-away-bar`), so the overlay's header or dialog
// keeps room for the bar (broadcast.module.css) and no stylesheet has to look for the bar with an open :has(), which made
// every hover on the page restyle all of it (app/conformance.openhas.test.ts). The mark goes when the bar does.
import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Drawer } from '@kit';
import { BroadcastView, type BroadcastViewProps } from './Broadcast';
import { goLive, rig } from './test/rig';

vi.mock('../../computers/linkWho', () => ({ useLinkWho: () => 'who' }));

function phoneViewport(phone: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (q: string) =>
      ({ matches: phone && q.includes('width < 600px'), media: q, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }) as MediaQueryList,
  );
}
afterEach(() => { vi.restoreAllMocks(); });

const marked = () => [...document.querySelectorAll('[data-away-bar]')];
const bar = () => document.querySelector('[role="group"][data-react-aria-top-layer="true"]');

async function live(phone: boolean) {
  phoneViewport(phone);
  const r = rig();
  await act(async () => { await goLive(r); });
  const props = {
    why: null, b: r.b, state: r.b.state, aliases: { data: null, isSuccess: true, isError: false, refetch: () => undefined }, computers: [], chosen: undefined,
    onPick: () => undefined, area: null, Guard: () => null,
    useRemove: (() => ({ mutate: () => undefined, readBack: () => undefined, data: undefined, isPending: false, held: () => false })) as unknown as BroadcastViewProps['useRemove'],
    useRenew: (() => ({ readBack: () => undefined, held: () => false })) as unknown as BroadcastViewProps['useRenew'],
  } satisfies BroadcastViewProps;
  const page = (shown: boolean, sheet: boolean) => (
    <>
      <BroadcastView {...props} shown={shown} />
      <Drawer resizeKey="t-away-bar" isOpen={sheet} onOpenChange={() => undefined} title="A sheet">body</Drawer>
    </>
  );
  const view = render(page(false, true));
  await act(async () => { await Promise.resolve(); });
  return { show: async (shown: boolean, sheet: boolean) => { view.rerender(page(shown, sheet)); await act(async () => { await Promise.resolve(); }); } };
}

describe('the Live bar in an open overlay', () => {
  it('on a phone the overlay that holds the bar and its header is marked, and only that one', async () => {
    await live(true);
    expect(bar(), 'the bar is drawn').not.toBeNull();
    expect(marked()).toEqual([bar()!.parentElement]);
    expect(marked()[0]!.getAttribute('data-away-bar')).toBe('phone');
    expect(marked()[0]!.querySelector('header')).not.toBeNull();
  });

  it('on a wide screen with too little room beside the panel, the overlay says the bar is at the bottom', async () => {
    await live(false); // jsdom gives every box the size 0, so there is no room at the start
    expect(bar()!.hasAttribute('data-at-bottom')).toBe(true);
    expect(marked()).toEqual([bar()!.parentElement]);
    expect(marked()[0]!.getAttribute('data-away-bar')).toBe('bottom');
    expect(marked()[0]!.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('the mark goes when the strip is back on screen, with the overlay still open', async () => {
    const { show } = await live(true);
    expect(marked()).toHaveLength(1);
    await show(true, true);
    expect(bar()).toBeNull();
    expect(marked()).toEqual([]);
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('with no overlay open nothing on the page is marked', async () => {
    const { show } = await live(true);
    await show(false, false);
    await vi.waitFor(() => { expect(marked()).toEqual([]); });
    expect(bar(), 'the bar is still drawn, in the page').not.toBeNull();
  });
});
