// Vitest: plain words in `subtitle` stand behind the header's info button; anything richer stays visible under the head, and nothing
// there is clamped or clipped, so a ContextLine (whose links' tap targets grow past the line) is whole in `subtitle` as in
// `context`, the quiet row after it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ContextLine } from '../data/Display';
import { PageHeader } from './PageHeader';

vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));
vi.mock('../ask', () => ({ useAskDock: () => ({ isOpen: false }) }));

const line = <ContextLine realm={{ name: 'Work', href: '/computers' }} computer={{ name: 'box-1', href: '/computers' }} />;
/** A page's own wrapper, as Home's HomeContext is. */
const Wrapped = () => line;

describe('PageHeader context row', () => {
  it('renders `context` after the subtitle, outside it and outside the head', () => {
    const { container } = render(<PageHeader title="Home" subtitle={<b>What it is</b>} context={line} />);
    const sub = container.querySelector('.subtitle');
    const row = container.querySelector('.context:not(p)');
    expect(sub?.textContent).toBe('What it is');
    expect(row?.querySelector('p.context a[href]')).not.toBeNull();
    expect(sub?.querySelector('p.context')).toBeNull();
    expect(sub?.previousElementSibling).toBe(container.querySelector('header'));
    expect(sub?.nextElementSibling).toBe(row);
  });

  it('plain words stand behind the info button, unless they have to be read first', () => {
    const { container, rerender } = render(<PageHeader title="Home" subtitle="What it is" context={line} />);
    expect(container.querySelector('.subtitle')).toBeNull();
    expect(screen.getByRole('button', { name: 'About Home' })).toBeInTheDocument();
    rerender(<PageHeader title="Home" subtitle="What it is" must context={line} />);
    expect(container.querySelector('.subtitle')?.textContent).toBe('What it is');
    expect(screen.queryByRole('button', { name: 'About Home' })).toBeNull();
  });

  it.each([['given as it is', line], ['inside a page component', <Wrapped key="w" />]])('a ContextLine in `subtitle`, %s, is drawn with its links', (_, subtitle) => {
    const { container } = render(<PageHeader title="Home" subtitle={subtitle} />);
    expect([...container.querySelectorAll('.subtitle a[href]')].map((a) => a.textContent)).toEqual(['Work', 'box-1']);
  });

  it('CSS: neither row cuts what stands in it', () => {
    const css = readFileSync(join(__dirname, 'PageHeader.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel]) => /(^|[\s,+>])\.(subtitle|context)\s*(,|$)/.test(sel!.trim()));
    expect(rules.length).toBeGreaterThanOrEqual(3);
    for (const [, sel, body] of rules) expect(body, sel).not.toMatch(/overflow:|line-clamp|white-space:|max-block-size|display: none/);
  });
});
