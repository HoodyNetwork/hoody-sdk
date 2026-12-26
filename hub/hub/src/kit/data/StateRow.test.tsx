// StateRow on the web: a name in another direction stays apart from the words beside it, empty facts leave nothing behind,
// a row without a state has no state mark, and only a row that brings an action has a press.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StateRow } from './StateRow';

describe('StateRow', () => {
  it('keeps a typed name apart and leaves empty facts out', () => {
    const { container } = render(<StateRow icon="key" name="Website" state="Active" tone="ok" facts={['From any address', '', null, false]} />);
    expect(screen.getByText('Website').tagName).toBe('BDI');
    expect(container.querySelector('[data-row-state]')!.textContent).toBe('Active');
    expect([...container.querySelector('[data-row-state]')!.parentElement!.children].map((e) => e.textContent)).toEqual(['Active', 'From any address']);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('has the icon beside all its lines as one block, so it stands in the middle of the row', () => {
    const { container } = render(<StateRow icon="key" name="Website" state="Active" why={['It waits for your answer.']}>An address</StateRow>);
    const row = container.firstElementChild!;
    expect([...row.children].map((e) => e.tagName.toLowerCase())).toEqual(['svg', 'span']);
    expect(row.lastElementChild!.textContent).toBe('WebsiteActiveIt waits for your answer.An address');
    const css = readFileSync(join(import.meta.dirname, 'StateRow.module.css'), 'utf8');
    expect(/\n\.row \{([^}]*)\}/.exec(css)?.[1]).toMatch(/align-items: center;/);
  });

  it('draws no empty line under a name that stands alone', () => {
    const { container } = render(<StateRow icon="key" name="Website" facts={['', null]} />);
    expect(container.querySelector('[data-row-state]')).toBeNull();
    expect(container.textContent).toBe('Website');
  });

  it('says what it waits on, and its one action does it', () => {
    const go = vi.fn();
    const { container } = render(<StateRow icon="key" name="Website" state="Waiting" tone="warn" waits why={['It waits for your answer.']} action={{ id: 'go', label: 'Review', name: 'Review Website', onPress: go }} />);
    expect(screen.getByText('It waits for your answer.')).toBeTruthy();
    // The warning sign, not the dot.
    const state = container.querySelector('[data-row-state]')!;
    expect(state.querySelector('svg')).not.toBeNull();
    expect(state.querySelector('[class*="dot"]')).toBeNull();
    screen.getByRole('button', { name: 'Review Website' }).click();
    expect(go).toHaveBeenCalledTimes(1);
  });
});
