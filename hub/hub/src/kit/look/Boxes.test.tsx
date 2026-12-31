import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Box, Boxes } from './Boxes';
import { CardRows } from './CardRows';
import { FactLines } from './FactLines';
import { Gauge, GaugeRows, Gauges } from './Gauges';

const bar = (name: string) => screen.getByRole('meter', { name });

describe('Gauges and GaugeRows', () => {
  it('a box with a way is a link as a whole, one without is none', () => {
    render(
      <Gauges label="Use">
        <Gauge value="1,900" of="of 2,000" label="emails sent today" warns="Almost at the limit" share={95} says="1,900 of 2,000 emails sent today" href="#/mail" />
        <Gauge value="10 GB" of={undefined} label="storage" says="10 GB storage" />
      </Gauges>,
    );
    const [first, second] = within(screen.getByRole('list', { name: 'Use' })).getAllByRole('listitem');
    expect(within(first!).getByRole('link')).toHaveTextContent('1,900 of 2,000 emails sent today Almost at the limit');
    expect(within(second!).queryByRole('link')).toBeNull();
    // The used part is not known: no bar, never an empty one.
    expect(within(second!).queryByRole('meter')).toBeNull();
  });

  it('the bar is true to scale and takes the warning colour from 90 % on, unless being full is normal', () => {
    const row = (id: string, share: number, calm = false) => ({ id, name: id, amount: id, bar: { share, says: id, calm } });
    render(<GaugeRows label="Use" items={[row('little', 0.4), row('eighty', 80), row('high', 89), row('near', 90), row('full', 100), row('over', 140), row('cache', 100, true), row('none', 0)]} />);
    expect(bar('little').firstElementChild).toHaveStyle({ inlineSize: '0.4%' });
    for (const name of ['eighty', 'high', 'cache']) expect(bar(name), name).not.toHaveAttribute('data-tone');
    for (const name of ['near', 'full', 'over']) expect(bar(name), name).toHaveAttribute('data-tone', 'warn');
    expect(bar('over')).toHaveAttribute('aria-valuenow', '100');
    expect(bar('none').firstElementChild).toBeNull();
  });
});

describe('FactLines', () => {
  it('a fact with a way is a link as a whole line; a hover card gets the line', () => {
    render(<FactLines label="Facts" items={[{ label: 'Server', value: 'Swift Otter', href: '#/servers', hover: (line) => <div data-testid="card">{line}</div> }, { label: 'Free disk', value: '188 GB' }]} />);
    expect(within(screen.getByTestId('card')).getByRole('link')).toHaveTextContent('ServerSwift Otter');
    expect(screen.getByText('188 GB').closest('a')).toBeNull();
  });
});

describe('Boxes', () => {
  it('is a named list; the link carries the name alone, and its words stand beside it', () => {
    render(<Boxes label="Install from GitHub"><Box name="Ollama" line="Runs open AI models" href="#/apps?app=x"><i /></Box></Boxes>);
    const list = screen.getByRole('list', { name: 'Install from GitHub' });
    expect(within(list).getByRole('link', { name: 'Ollama' })).toHaveAttribute('href', '#/apps?app=x');
    expect(within(list).getByText('Runs open AI models')).toBeInTheDocument();
  });

  it('a full list shows three whole rows at every number of columns', () => {
    const css = readFileSync(path.join(__dirname, 'Boxes.module.css'), 'utf8');
    const columns = [...css.matchAll(/@container boxes \(width >= (\d+)px\) \{ \.boxes \{ --columns: (\d+); \} \}/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
    expect(columns.map((x) => x[1])).toEqual([2, 3, 4, 5, 6]);
    const hidden = new Map([...css.matchAll(/@container boxes \(width >= (\d+)px\) and \(width < (\d+)px\) \{ \.boxes\[data-full\] > :nth-child\(n \+ (\d+)\)/g)].map((m) => [Number(m[1]), [Number(m[2]), Number(m[3])] as const]));
    columns.slice(0, -1).forEach(([from, n], i) => expect(hidden.get(from), `${n} columns`).toEqual([columns[i + 1]![0], n * 3 + 1]));
    expect(css).toContain('.boxes[data-full] > :nth-child(n + 19) { display: none; }');
  });
});

describe('CardRows', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is a named list with the columns its width asks for', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1500);
    render(<CardRows least={285} most={480} count={8} label="Apps"><li>One</li></CardRows>);
    expect(screen.getByRole('list', { name: 'Apps' }).style.gridTemplateColumns).toBe('repeat(4, minmax(0, 1fr))');
  });

  it('counts with the gap the theme draws', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1500);
    // Five cards of 285 px fit with 12 px between them; with 24 px only four do.
    for (const [gap, across] of [['12px', 5], ['24px', 4]] as const) {
      vi.spyOn(window, 'getComputedStyle').mockReturnValue({ columnGap: gap } as CSSStyleDeclaration);
      const { container, unmount } = render(<CardRows least={285} most={480} count={5}><li>One</li></CardRows>);
      expect(container.querySelector('ul')!.style.gridTemplateColumns, gap).toBe(`repeat(${across}, minmax(0, 1fr))`);
      unmount();
    }
  });

  it('what only waits is not read out', () => {
    const { container } = render(<CardRows least={285} most={480} count={2} waiting><li>One</li></CardRows>);
    expect(container.querySelector('ul')).toHaveAttribute('aria-hidden', 'true');
  });
});
