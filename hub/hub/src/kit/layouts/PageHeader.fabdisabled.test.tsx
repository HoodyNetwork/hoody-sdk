// A phone header floats its primary as the FAB; an OFF primary does not: it stays in the header, in the flow, where its
// reason (disabledReason) is read and focused and nothing hovers over the rows it cannot act on.
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PageHeader } from './PageHeader';

vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));
vi.mock('../ask', () => ({ useAskDock: () => ({ isOpen: false }) }));

class PhoneRO {
  constructor(private readonly cb: (e: Array<{ contentRect: { width: number } }>) => void) {}
  observe() {
    this.cb([{ contentRect: { width: 390 } }]);
  }
  unobserve() {}
  disconnect() {}
}
const real = globalThis.ResizeObserver;
beforeEach(() => {
  globalThis.ResizeObserver = PhoneRO as unknown as typeof ResizeObserver;
});
afterEach(() => {
  globalThis.ResizeObserver = real;
});

const action = { label: 'New mailbox', onPress: () => undefined };

describe('PageHeader on a phone: the floating primary', () => {
  it('an enabled primary floats as the FAB', async () => {
    await act(async () => void render(<PageHeader title="Mailboxes" primary={action} />));
    expect(document.querySelector('[data-hub-fab]')).not.toBeNull();
  });

  it('an off primary stays in the header, with its reason, and floats nowhere', async () => {
    await act(async () => void render(<PageHeader title="Mailboxes" primary={{ ...action, isDisabled: true, disabledReason: 'Your plan has no free mailbox left.' }} />));
    expect(document.querySelector('[data-hub-fab]')).toBeNull();
    const b = document.querySelector('header button');
    expect(b?.textContent).toContain('New mailbox');
    expect(b?.getAttribute('aria-disabled')).toBe('true');
  });
});
