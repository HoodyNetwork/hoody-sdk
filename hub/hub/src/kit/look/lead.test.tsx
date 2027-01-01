// The sentence of a page head on a phone: behind the "?", except the one that has to be known before anything is used.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '../controls/Button';
import { ConfirmDialog } from '../overlays/Dialog';
import { PageHeader } from '../layouts/PageHeader';
import { PageLead } from './parts';

const WHY = 'Everything here is paid from the wallet.';
let phone = true;

beforeEach(() => {
  phone = true;
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('width <') ? phone : q.includes('width >=') ? !phone : false, media: q, addEventListener: () => {}, removeEventListener: () => {},
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('a phone has the sentence behind the button beside the title', async () => {
  render(<PageLead title="Plans" why={WHY} />);
  expect(screen.queryByText(WHY)).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: /Plans/ }));
  expect((await screen.findAllByText(WHY)).length).toBeGreaterThan(0);
});

it('of a sentence with a link in it the words go behind the button; tags alone give none', async () => {
  const { rerender } = render(<PageLead title="Plans" why={<>{WHY} <a href="#x">Which wallet?</a></>} />);
  await userEvent.click(screen.getByRole('button', { name: /Plans/ }));
  expect((await screen.findAllByText(WHY)).length).toBeGreaterThan(0);
  expect(screen.queryByText(/Which wallet/)).toBeNull();
  rerender(<PageLead title="Plans" why={<><b>Current</b><b>SSH</b></>} />);
  expect(screen.queryByRole('button')).toBeNull();
});

it('a sentence that must be known stands there, without a button', () => {
  render(<PageLead title="Plans" why={WHY} must />);
  expect(screen.getByText(WHY)).toBeVisible();
  expect(screen.queryByRole('button')).toBeNull();
});

it('without a sentence there is no button', () => {
  render(<PageLead title="Plans" />);
  expect(screen.queryByRole('button')).toBeNull();
});

it('where the words of the main button do not fit, its short word is shown and its name stays', () => {
  // A row of 360 px: its content needs 400, and 340 with the short word.
  const width = (name: 'scrollWidth' | 'clientWidth', read: (el: HTMLElement) => number) =>
    vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) { return read(this); });
  const spies = [width('scrollWidth', (el) => (el.querySelector('[data-short]') ? 340 : 400)), width('clientWidth', () => 360)];
  try {
    const { container, rerender } = render(<PageLead title="Virtual machines" short="New" action={<Button variant="primary">New machine</Button>} />);
    expect(container.querySelector('[data-short]')).toHaveAttribute('data-short', 'New');
    expect(container.querySelector('[data-step]')).toHaveAttribute('data-step', '1');
    expect(screen.getByRole('button', { name: 'New machine' })).toBeVisible();
    rerender(<PageLead title="Virtual servers" action={<Button variant="primary">New machine</Button>} />);
    expect(container.querySelector('[data-short]')).toBeNull();
    expect(container.querySelector('[data-step]')).toHaveAttribute('data-step', '2');
  } finally {
    spies.forEach((s) => s.mockRestore());
  }
});

it('where nothing fits, a button with `shortStays` still has its short word, also while it is busy: the title gives way', () => {
  const spies = (['scrollWidth', 'clientWidth'] as const).map((name) => vi.spyOn(HTMLElement.prototype, name, 'get').mockReturnValue(name === 'scrollWidth' ? 400 : 360));
  try {
    const head = (busy: boolean, stays: boolean) => <PageLead title="staging-frankfurt-worker-2" short="Restart" shortStays={stays} action={<Button variant="primary" busy={busy}>Restart</Button>} />;
    const { container, rerender } = render(head(false, true));
    // The style leaves the word in sight on a row that says `data-keeps` (look.module.css).
    const kept = () => [container.querySelector('[data-step="2"]')?.hasAttribute('data-keeps'), container.querySelector('[data-short]')?.getAttribute('data-short')];
    expect(kept()).toEqual([true, 'Restart']);
    rerender(head(true, true));
    expect(kept()).toEqual([true, 'Restart']);
    // Any other button goes down to its sign.
    rerender(head(false, false));
    expect(kept()).toEqual([false, undefined]);
  } finally {
    spies.forEach((s) => s.mockRestore());
  }
});

describe('the buttons behind "..." on a phone', () => {
  let spies: { mockRestore: () => void }[] = [];
  beforeEach(() => {
    // A row whose content never fits: its quiet buttons go behind "...".
    const wide = (name: 'scrollWidth' | 'clientWidth' | 'offsetWidth', px: number) => vi.spyOn(HTMLElement.prototype, name, 'get').mockReturnValue(px);
    spies = [wide('scrollWidth', 400), wide('clientWidth', 360), wide('offsetWidth', 200)];
  });
  afterEach(() => spies.forEach((x) => x.mockRestore()));

  function Asks() {
    const [asked, setAsked] = useState(false);
    return <><Button onPress={() => setAsked(true)}>Remove</Button>{asked && <div role="alertdialog" aria-label="Remove it?" />}</>;
  }
  const head = (onEdit: () => void) => (
    <PageLead title="release" more={<><Button onPress={onEdit}>Edit source</Button><Button aria-haspopup="menu" onPress={() => {}}>Kinds</Button><Button isDisabled disabledReason="Not now." onPress={() => {}}>Share</Button><Asks /></>} />
  );
  const window = () => screen.queryByRole('dialog', { name: 'More actions' });
  const open = async () => { await userEvent.click(screen.getByRole('button', { name: 'More actions' })); expect(window()).not.toBeNull(); };
  const settle = () => act(() => new Promise<void>((done) => { setTimeout(done, 50); }));

  it('a press on one does its work and closes their window, by pointer and by key', async () => {
    const onEdit = vi.fn();
    render(head(onEdit));
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Edit source' }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(window()).toBeNull());
    await open();
    screen.getByRole('button', { name: 'Edit source' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(onEdit).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(window()).toBeNull());
    await open();
    screen.getByRole('button', { name: 'Edit source' }).focus();
    // Another key let go meanwhile is not the end of this press.
    const hands = userEvent.setup();
    await hands.keyboard('[Space>]{Control}');
    await settle();
    expect(window()).not.toBeNull();
    await hands.keyboard('[/Space]');
    expect(onEdit).toHaveBeenCalledTimes(3);
    await waitFor(() => expect(window()).toBeNull());
  });

  it('a question that opens as a tooltip goes keeps the window: it is another one, not one more', async () => {
    function Swaps() {
      const [asked, setAsked] = useState(false);
      return <><Button onPress={() => setAsked(true)}>Remove</Button>{asked ? <div key="ask" role="alertdialog" aria-label="Remove it?" /> : <div key="tip" role="tooltip">Takes it away</div>}</>;
    }
    render(<PageLead title="release" more={<><Button onPress={() => {}}>Edit source</Button><Swaps /></>} />);
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await settle();
    expect(screen.getByRole('alertdialog', { name: 'Remove it?' })).toBeInTheDocument();
  });

  it('it stays for one with a menu of its own, one that is off, and one that asks a question in it', async () => {
    render(head(() => {}));
    await open();
    await userEvent.click(screen.getByRole('button', { name: /Kinds/ }));
    await settle();
    expect(window()).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Share/ }));
    await settle();
    expect(window()).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await settle();
    expect(screen.getByRole('alertdialog', { name: 'Remove it?' })).toBeInTheDocument();
  });

  it('a real question stands over the window, which goes when the question is answered', async () => {
    function Real() {
      const [asked, setAsked] = useState(false);
      return <><Button onPress={() => setAsked(true)}>Remove</Button><ConfirmDialog overlayId="lead-test" isOpen={asked} onOpenChange={setAsked} title="Remove it?" body="It goes." confirmLabel="Yes" onConfirm={() => setAsked(false)} /></>;
    }
    render(<PageLead title="release" more={<><Button onPress={() => {}}>Edit source</Button><Real /></>} />);
    await open();
    const box = document.querySelector('[data-window-frame="popup"]')!;
    expect(box.className).not.toMatch(/underDialog/);
    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await screen.findByRole('button', { name: 'Yes' });
    await settle();
    expect(box).toBeInTheDocument();
    expect(box.className).toMatch(/underDialog/);
    await userEvent.click(screen.getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(box).not.toBeInTheDocument());
  });

  it('one that asks as soon as the key goes down keeps the window while the key is held', async () => {
    function Early() {
      const [asked, setAsked] = useState(false);
      return <><button type="button" onKeyDown={() => setAsked(true)}>Remove</button>{asked && <div role="alertdialog" aria-label="Remove it?" />}</>;
    }
    render(<PageLead title="release" more={<><Button onPress={() => {}}>Edit source</Button><Early /></>} />);
    await open();
    const it = screen.getByRole('button', { name: 'Remove' });
    fireEvent.keyDown(it, { key: ' ' });
    fireEvent.keyDown(it, { key: ' ', repeat: true });
    fireEvent.keyUp(it, { key: ' ' });
    await settle();
    expect(screen.getByRole('alertdialog', { name: 'Remove it?' })).toBeInTheDocument();
  });

  it('a key let go on a button whose tooltip came with the focus does nothing, also once the tooltip is gone', async () => {
    function Tips() {
      const [tip, setTip] = useState(false);
      return <><button type="button" onFocus={() => setTip(true)} onBlur={() => setTip(false)}>Why</button>{tip && <div role="tooltip">Not now.</div>}</>;
    }
    render(<PageLead title="release" more={<><Button onPress={() => {}}>Edit source</Button><Tips /></>} />);
    await open();
    const why = screen.getByRole('button', { name: 'Why' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Edit source' }), { key: ' ' });
    act(() => why.focus());
    expect(screen.getByText('Not now.')).toBeInTheDocument();
    fireEvent.keyUp(why, { key: ' ' });
    await settle();
    act(() => screen.getByRole('button', { name: 'Edit source' }).focus());
    await settle();
    expect(screen.queryByText('Not now.')).toBeNull();
    expect(window()).not.toBeNull();
  });

  it('a key let go outside the window, or in another program, does nothing', async () => {
    render(head(() => {}));
    await open();
    const edit = screen.getByRole('button', { name: 'Edit source' });
    fireEvent.keyDown(edit, { key: ' ' });
    fireEvent.keyUp(document.body, { key: ' ' });
    await settle();
    expect(window()).not.toBeNull();
    fireEvent.keyDown(edit, { key: ' ' });
    fireEvent.blur(globalThis.window);
    fireEvent.keyUp(edit, { key: ' ' });
    await settle();
    expect(window()).not.toBeNull();
  });

  it('a key let go on another button does nothing, and one held down counts once', async () => {
    render(head(() => {}));
    await open();
    screen.getByRole('button', { name: 'Edit source' }).focus();
    const hands = userEvent.setup();
    await hands.keyboard('[Space>]');
    act(() => screen.getByRole('button', { name: /Kinds/ }).focus());
    await hands.keyboard('[/Space]');
    await settle();
    expect(window()).not.toBeNull();
    screen.getByRole('button', { name: 'Remove' }).focus();
    await hands.keyboard('[Space>3/]');
    await settle();
    expect(screen.getByRole('alertdialog', { name: 'Remove it?' })).toBeInTheDocument();
  });
});

it('a wide page shows it once, with the mark and without', () => {
  phone = false;
  const { rerender } = render(<PageLead title="Plans" why={WHY} />);
  expect(screen.getByText(WHY)).toBeVisible();
  rerender(<PageLead title="Plans" why={WHY} must />);
  expect(screen.getByText(WHY)).toBeVisible();
});

it('the other head: the mark brings the sentence out from behind the button', () => {
  const { rerender } = render(<PageHeader title="Plans" subtitle={WHY} />);
  expect(screen.queryByText(WHY)).toBeNull();
  rerender(<PageHeader title="Plans" subtitle={WHY} must />);
  expect(screen.getByText(WHY)).toBeVisible();
  expect(screen.queryByRole('button')).toBeNull();
});
