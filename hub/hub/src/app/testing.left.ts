// Tests only: a toast that still stands after the person switched to another realm. Its button belongs to what was left, so it is
// gone, and a press that was already on its way runs nothing. The toasts are the real ones: a test that uses this draws the
// kit's own <Toaster /> beside its page and replaces no showToast.
import { act, waitFor, within } from '@testing-library/react';
import { expect, vi } from 'vitest';
import { bump } from '@core/ctx';
import { runToastAction, toastQueue, type ToastContentData } from '@kit/states/Toast.store';

/** The switch itself: every context captured before it is dead. */
export const switchAway = (): void => act(() => { bump('switch'); });

/** The toast with this title, once it stands. */
export async function standing(title: string): Promise<ToastContentData> {
  const found = () => toastQueue().visibleToasts.find((x) => x.content.title === title)?.content;
  await waitFor(() => expect(found()).toBeDefined(), { timeout: 8000 });
  return found()!;
}

const region = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-hub-toasts]');

/** The button of the drawn toasts with this label. */
export function toastButton(label: string): HTMLElement | null {
  const drawn = region();
  return drawn && within(drawn).queryByRole('button', { name: label, hidden: true });
}

/** The words stand, the button is gone, and a press of it that comes all the same runs nothing. */
export async function expectNoWayBack(toast: ToastContentData, label: string): Promise<void> {
  expect(region()?.textContent).toContain(toast.title);
  expect(toastButton(label)).toBeNull();
  const hooks = { close: vi.fn(), setBusy: vi.fn(), setNoAnswer: vi.fn() };
  await act(async () => { runToastAction(toast, false, hooks); });
  for (const f of Object.values(hooks)) expect(f).not.toHaveBeenCalled();
}

/** Closes every toast, those waiting for a place too: the queue outlives a test. */
export function clearToasts(): void {
  const q = toastQueue();
  act(() => { for (let i = 0; i < 50 && q.visibleToasts[0]; i++) q.close(q.visibleToasts[0].key); });
}
