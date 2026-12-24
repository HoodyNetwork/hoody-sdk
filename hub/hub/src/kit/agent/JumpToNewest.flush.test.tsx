// Vitest: JumpToNewest and NeedsBar `flush` (a host's dock that sets the gaps between its rows: the Bot chat on the web).
// Flush, the row has no inset of its own and Jump starts at the column's start; `rule` adds the hairline that ends the
// transcript (the host leaves it out when the Waiting bar is right above). Not flush: as before. The press is the same.
import { fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { JumpToNewest } from './JumpToNewest';
import { NeedsBar } from './NeedsBar';
import type { GateEntry } from './source';
import js from './JumpToNewest.module.css';
import ns from './NeedsBar.module.css';

const gate = { key: 'g1', ref: { id: 'g1', generation: 1 }, gate: { kind: 'confirm', risk: '', tool: 'bash', params: { command: 'ls' } }, helper: false, addressing: false, held: null, decision: null } as unknown as GateEntry;
const css = (f: string) => readFileSync(path.join(__dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('JumpToNewest flush', () => {
  it('not flush: the row as before; flush: its own class, the rule only when asked', () => {
    const { container, rerender } = render(<JumpToNewest onPress={() => undefined} />);
    const row = () => container.firstElementChild as HTMLElement;
    expect(row().className).toBe(js.row);
    rerender(<JumpToNewest onPress={() => undefined} flush />);
    expect(row().classList.contains(js.flush as string)).toBe(true);
    expect(row().classList.contains(js.rule as string)).toBe(false);
    rerender(<JumpToNewest onPress={() => undefined} flush rule />);
    expect(row().classList.contains(js.rule as string)).toBe(true);
    // A rule without flush is not drawn: the shared row keeps its own look.
    rerender(<JumpToNewest onPress={() => undefined} rule />);
    expect(row().className).toBe(js.row);
  });

  it('the press is the same in every form', () => {
    const onPress = vi.fn();
    render(<JumpToNewest onPress={onPress} flush rule />);
    fireEvent.click(screen.getByRole('button', { name: 'Jump to newest' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('flush is at the start with no inset; the rule is a hairline with --sp-2 above the button', () => {
    const c = css('JumpToNewest.module.css');
    expect(c).toMatch(/\.flush \{\s*justify-content: flex-start;\s*padding: 0;\s*\}/);
    expect(c).toMatch(/\.rule \{\s*padding-block-start: var\(--sp-2\);\s*border-block-start: var\(--bw\) solid var\(--hx-line\);\s*\}/);
  });
});

describe('NeedsBar flush', () => {
  it('flush adds its class to the bar; the region and its name are the same', () => {
    const { container, rerender } = render(<NeedsBar gates={[gate]} onShow={() => undefined} />);
    const bar = () => container.querySelector('[data-needs-bar]') as HTMLElement;
    expect(bar().classList.contains(ns.flush as string)).toBe(false);
    rerender(<NeedsBar gates={[gate]} onShow={() => undefined} flush />);
    expect(bar().classList.contains(ns.flush as string)).toBe(true);
    expect(bar().getAttribute('role')).toBe('region');
  });

  it('flush keeps the bar\'s width cap (the host\'s column rule and this one may come in either order in a bundle)', () => {
    const body = /\.flush \{([^}]*)\}/.exec(css('NeedsBar.module.css'))?.[1] ?? '';
    expect(body).toMatch(/width: 100%;/);
    expect(body).toMatch(/margin: 0;/);
    expect(body).not.toMatch(/max-width/);
  });

  it('flush: the label at a card\'s content inset; a narrow bar puts the label over the request, Show beside them', () => {
    const c = css('NeedsBar.module.css');
    const body = /\.flush \{([^}]*)\}/.exec(c)?.[1] ?? '';
    expect(body).toMatch(/padding-inline-start: var\(--sp-4\);/);
    expect(body).toMatch(/container: needs-bar \/ inline-size;/);
    // The narrow conversation's own breakpoint (--bp-phone, written canonically: app/conformance.std "one phone breakpoint").
    expect(c).toMatch(/@container needs-bar \(width < 600px\) \{\s*\.text \{\s*flex-direction: column;\s*align-items: stretch;\s*\}\s*\}/);
  });
});
