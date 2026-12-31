// Vitest: a toast's button belongs to the account and realm it was shown for (ToastAction `from`). After a switch away from them
// the words stay and the button is gone; a press that comes first runs nothing. A change of computer alone takes nothing away.
// drawn: whether the button stands on the screen is the point, and it goes while the message stands.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bump, capture, setIdentity, setRealm, setTarget } from '@core/ctx';
import { OTHER, R1, R2, boot, deferred } from '@core/test/env';
import { Toaster } from './Toast';
import { TOAST_MAX_VISIBLE, runToastAction, showToast, toastActionOf, toastQueue, type ToastAction, type ToastContentData } from './Toast.store';
import strings from './strings.en.json';

const TITLE = 'Deleting plan.txt may have gone through';
const LABEL = 'Check again';
const NO_ANSWER = strings['toast.noAnswer'];

const button = () => screen.queryByRole('button', { name: LABEL });
const contentOf = (title: string): ToastContentData => {
  const x = toastQueue().visibleToasts.find((v) => v.content.title === title);
  if (!x) throw new Error(`no toast "${title}"`);
  return x.content;
};
const show = (action: Partial<ToastAction> = {}, title = TITLE) => {
  const onAction = vi.fn(action.onAction ?? (() => undefined));
  act(() => { showToast({ title, tone: 'unknown', action: { label: LABEL, ...action, onAction } }); });
  return onAction;
};
/** A press handed to the store itself, as one that was on its way before the drawing followed the switch. */
const pressStore = (title = TITLE) => {
  const hooks = { close: vi.fn(), setBusy: vi.fn(), setNoAnswer: vi.fn() };
  act(() => runToastAction(contentOf(title), false, hooks));
  return hooks;
};
const switchRealm = () => act(() => { setRealm(R2); bump('switch'); });
const switchAccount = () => act(() => { setIdentity({ id: OTHER, banned: false }); bump('account'); });

beforeEach(() => { boot({ realm: R1 }); });
afterEach(() => {
  const q = toastQueue();
  act(() => { for (let i = 0; i < 50 && q.visibleToasts[0]; i++) q.close(q.visibleToasts[0].key); });
});

describe('a toast after a switch', () => {
  it.each([
    ['another realm', switchRealm],
    ['another account', switchAccount],
  ])('%s: the words stay, the button is gone, and a press runs nothing', (_, leave) => {
    render(<Toaster />);
    const ran = show();
    expect(button()).toBeInTheDocument();
    leave();
    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(button()).toBeNull();
    const hooks = pressStore();
    expect(ran).not.toHaveBeenCalled();
    expect(hooks.close).not.toHaveBeenCalled();
    expect(hooks.setBusy).not.toHaveBeenCalled();
    expect(hooks.setNoAnswer).not.toHaveBeenCalled();
  });

  it('back in the first realm the button does not come again: that was another visit', () => {
    render(<Toaster />);
    show();
    switchRealm();
    act(() => { setRealm(R1); bump('switch'); });
    expect(button()).toBeNull();
  });

  it('another computer of the same realm: the button stays and runs', async () => {
    render(<Toaster />);
    const ran = show();
    act(() => setTarget({ project: { id: 'p1' }, container: { id: 'c2', server_name: 'sv2' } }));
    await userEvent.click(button()!);
    expect(ran).toHaveBeenCalledTimes(1);
  });

  it("from: 'any' (the action checks by itself, or is right everywhere): the button stays and runs", async () => {
    render(<Toaster />);
    const ran = show({ from: 'any' });
    switchRealm();
    await userEvent.click(button()!);
    expect(ran).toHaveBeenCalledTimes(1);
  });

  it('a toast shown after the switch, for a press made before it, has no button from the start', () => {
    render(<Toaster />);
    const from = capture();
    switchRealm();
    const ran = show({ from });
    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(button()).toBeNull();
    pressStore();
    expect(ran).not.toHaveBeenCalled();
  });

  it('a toast shown after the switch, for the realm shown now, has its button', () => {
    render(<Toaster />);
    switchRealm();
    show();
    expect(button()).toBeInTheDocument();
  });

  it('a toast that waited unseen comes up without its button', () => {
    render(<Toaster />);
    show({}, 'The first one');
    for (let i = 0; i < TOAST_MAX_VISIBLE; i++) act(() => { showToast({ title: `Later ${i}`, tone: 'error' }); });
    expect(screen.queryByText('The first one')).toBeNull();
    switchRealm();
    act(() => toastQueue().close(toastQueue().visibleToasts[0]!.key));
    expect(screen.getByText('The first one')).toBeInTheDocument();
    expect(button()).toBeNull();
    expect(toastActionOf(contentOf('The first one'))).toBeUndefined();
  });
});

describe('good news of the realm left', () => {
  const GOOD = 'Snapshot of atlas taken';
  const tell = (action: Partial<ToastAction> = {}) => {
    let key = '';
    act(() => { key = showToast({ title: GOOD, action: { label: 'Undo', onAction: () => undefined, ...action } }, 60_000); });
    return key;
  };

  it('goes at the switch, also while it waits for its turn', () => {
    render(<Toaster />);
    tell();
    expect(screen.getByText(GOOD)).toBeInTheDocument();
    switchRealm();
    expect(screen.queryByText(GOOD)).toBeNull();
    tell();
    for (let i = 0; i < TOAST_MAX_VISIBLE; i++) act(() => { showToast({ title: `Later ${i}`, tone: 'error' }); });
    act(() => { setRealm(R1); bump('switch'); });
    act(() => toastQueue().close(toastQueue().visibleToasts[0]!.key));
    expect(screen.queryByText(GOOD)).toBeNull();
    expect(screen.getByText('Later 0')).toBeInTheDocument();
  });

  it('is not shown when it comes only after the switch', () => {
    render(<Toaster />);
    const from = capture();
    switchRealm();
    expect(tell({ from })).toBe('');
    expect(screen.queryByText(GOOD)).toBeNull();
  });

  it("stays with from: 'any', and at a change of computer", () => {
    render(<Toaster />);
    tell({ from: 'any' });
    switchRealm();
    expect(screen.getByText(GOOD)).toBeInTheDocument();
    act(() => { for (const x of toastQueue().visibleToasts) toastQueue().close(x.key); });
    tell();
    act(() => setTarget({ project: { id: 'p1' }, container: { id: 'c2', server_name: 'sv2' } }));
    expect(screen.getByText(GOOD)).toBeInTheDocument();
  });
});

describe('an action that runs while the person switches', () => {
  it('is not broken off: its proof still closes the toast', async () => {
    render(<Toaster />);
    const answer = deferred<boolean>();
    const ran = show({ onAction: () => answer.p });
    await userEvent.click(button()!);
    expect(ran).toHaveBeenCalledTimes(1);
    switchRealm();
    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(button()).toBeNull();
    await act(async () => { answer.res(true); await answer.p; });
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('without a proof the words stay, and no line tells to press a button that is gone', async () => {
    render(<Toaster />);
    const answer = deferred<boolean>();
    show({ onAction: () => answer.p });
    await userEvent.click(button()!);
    switchRealm();
    await act(async () => { answer.res(false); await answer.p; });
    expect(screen.getByText(TITLE)).toBeInTheDocument();
    expect(screen.queryByText(NO_ANSWER)).toBeNull();
    expect(button()).toBeNull();
  });
});
