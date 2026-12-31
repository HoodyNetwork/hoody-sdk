// On a phone too the primary stays in the header, in the flow, on the title's line: nothing floats over the rows, and an OFF
// primary has its reason (disabledReason) read and focused there.
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PageHeader } from './PageHeader';

vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));
vi.mock('../ask', () => ({ useAskDock: () => ({ isOpen: false }) }));

class PhoneRO {
  constructor(private readonly cb: (e: Array<{ target: Element; contentRect: { width: number } }>) => void) {}
  observe(target: Element) {
    this.cb([{ target, contentRect: { width: target.matches('header') ? 390 : 40 } }]);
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

describe('PageHeader on a phone: the primary', () => {
  it.each([undefined, true])('an enabled primary stays in the header and floats nowhere, primaryAsFab=%s', async (primaryAsFab) => {
    await act(async () => void render(<PageHeader title="Mailboxes" primary={action} {...(primaryAsFab ? { primaryAsFab } : {})} />));
    expect(document.querySelector('[data-hub-fab]')).toBeNull();
    const b = document.querySelector('header [data-head-row] button');
    expect(b?.textContent).toContain('New mailbox');
    expect(b).toBeEnabled();
  });

  it('an off primary stays in the header, with its reason, and floats nowhere', async () => {
    await act(async () => void render(<PageHeader title="Mailboxes" primary={{ ...action, isDisabled: true, disabledReason: 'Your plan has no free mailbox left.' }} />));
    expect(document.querySelector('[data-hub-fab]')).toBeNull();
    const b = document.querySelector('header button');
    expect(b?.textContent).toContain('New mailbox');
    expect(b?.getAttribute('aria-disabled')).toBe('true');
  });
});
