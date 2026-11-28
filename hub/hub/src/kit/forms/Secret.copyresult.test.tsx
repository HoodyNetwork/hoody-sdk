// SecretField copy results: onCopy runs only once the clipboard took the value, on every copy path (the
// shown box, the unread `load` box), never on a refusal; in `load` mode the lines and primary buttons show the copy's
// own result.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { type ReactElement, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { capture, holdSecret, type HeldSecret } from '@core';
import { boot } from '@core/test/env';
import { SecretField, type CopyAttempt } from './Secret';
import strings from './forms.strings.en.json';

const VALUE = 'example-secret-value';
let refuse = false;

beforeEach(async () => {
  await new Promise((r) => setTimeout(r, 5));
  boot();
  refuse = false;
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: () => (refuse ? Promise.reject(new Error('denied')) : Promise.resolve()) },
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});

async function inRouter(Component: () => ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: Component }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}
const press = async (el: Element) => {
  await act(async () => {
    fireEvent.click(el);
  });
};
const flush = () => act(async () => new Promise((r) => setTimeout(r, 0)));
const hold = (v: string): HeldSecret => holdSecret(v, capture())!;

describe('SecretField onCopy follows the clipboard', () => {
  it('a shown-box copy calls onCopy only after the write succeeded, never on a refusal', async () => {
    const onCopy = vi.fn();
    await inRouter(() => <SecretField label="Key" value={VALUE} onCopy={onCopy} />);
    refuse = true;
    const copyButton = screen.getByRole('button', { name: strings['secret.copy'] });
    await press(copyButton);
    await flush();
    expect(onCopy).not.toHaveBeenCalled();
    refuse = false;
    await press(copyButton);
    await flush();
    expect(onCopy).toHaveBeenCalledTimes(1);
  });

  it('the unread load box calls onCopy for a written copy and not for a refused one', async () => {
    const onCopy = vi.fn();
    let answer: CopyAttempt = { wrote: true };
    await inRouter(() => (
      <SecretField label="Value" held={null} once={false} onRead={() => {}} onReadCopy={async () => answer} onCopy={onCopy} copyLabel="Copy value" showLabel="Show value" />
    ));
    const copyButton = screen.getByRole('button', { name: 'Copy value' });
    await press(copyButton);
    await flush();
    expect(onCopy).toHaveBeenCalledTimes(1);
    answer = { wrote: false, reason: 'refused' };
    await press(copyButton);
    await flush();
    expect(onCopy).toHaveBeenCalledTimes(1);
  });

  it('a loaded copy of codes shows its own result on the button', async () => {
    function Page() {
      const [held, setHeld] = useState<HeldSecret | null>(null);
      return <SecretField label="Codes" held={held} format="lines" once={false} onRead={() => setHeld(hold('aaaa-1111\nbbbb-2222'))} onReadCopy={async () => ({ wrote: true })} showLabel="Show value" />;
    }
    await inRouter(() => <Page />);
    await press(screen.getByRole('button', { name: 'Show value' }));
    await press(screen.getByRole('button', { name: strings['secret.copyCodes'] }));
    await flush();
    expect(screen.getByRole('button', { name: strings['secret.copied'] })).toBeInTheDocument();
  });
});
