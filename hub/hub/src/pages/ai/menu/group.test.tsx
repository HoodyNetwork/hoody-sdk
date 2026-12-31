// A group of the menu that folds: what it says folded, what stays in sight, and what the person chose is kept.
import { useState } from 'react';
import { AreaGroupPlain } from '@kit/layouts/AreaGroup';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { Group, GROUP_MAX } from './Group';

const rows = (n: number, open = -1) => Array.from({ length: n }, (_, i) => ({ open: i === open, row: <li key={i}>Row {i}</li> }));
const shown = () => screen.queryAllByRole('listitem').map((x) => x.textContent);
function Kept(o: Omit<Parameters<typeof Group>[0], 'flags' | 'id' | 'title'>) {
  const [marks, setMarks] = useState<readonly string[]>([]);
  return <><Group id="g" title="Working" {...o} flags={{ has: (id) => marks.includes(id), toggle: (id) => setMarks((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id])) }} /><output>{marks.join()}</output></>;
}
const head = () => screen.getByRole('button', { name: /^Working/ });
afterEach(cleanup);

describe('a group of the menu', () => {
  it('starts folded where asked, says how many it holds, and remembers a press', async () => {
    render(<Kept rows={rows(3)} folded />);
    expect(head()).toHaveTextContent('Working 3');
    expect(head().closest('[data-menu-title]')).not.toBeNull(); // the ground every title of the menu stands on
    expect(head()).toHaveAttribute('aria-expanded', 'false');
    expect(shown()).toEqual([]);
    await userEvent.click(head());
    expect(shown()).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveTextContent('open:g');
    await userEvent.click(head());
    expect(shown()).toEqual([]);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('folded, the open row alone stays', async () => {
    render(<Kept rows={rows(9, 7)} />);
    await userEvent.click(head());
    expect(shown()).toEqual(['Row 7']);
  });

  it('many rows: the first ones and the open one, the others behind one press', async () => {
    render(<Kept rows={rows(30, 20)} max={GROUP_MAX} />);
    expect(shown()).toHaveLength(GROUP_MAX + 1);
    await userEvent.click(screen.getByRole('button', { name: `${30 - GROUP_MAX - 1} more` }));
    expect(shown()).toHaveLength(30);
    await userEvent.click(screen.getByRole('button', { name: 'Show fewer' }));
    expect(shown()).toHaveLength(GROUP_MAX + 1);
  });

  it('with nothing in it there is nothing to fold, and its action stays', () => {
    render(<Kept rows={[]} folded end={<button type="button">Pause</button>} always={<p>Not read</p>} />);
    expect(screen.queryByRole('button', { name: /^Working/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    expect(screen.getByText('Not read')).toBeInTheDocument();
  });

  it('a head that opens a page: its words are the link, the arrow alone folds', async () => {
    const went: string[] = [];
    render(<Kept rows={rows(3)} to={{ href: '/overview', go: (href) => went.push(href) }} />);
    expect(screen.getByRole('heading', { name: 'Working 3' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Working 3' })).toHaveAttribute('href', '/overview');
    await userEvent.click(head());
    expect(shown()).toEqual([]);
    expect(went).toEqual([]);
    await userEvent.click(screen.getByRole('link', { name: 'Working 3' }));
    expect(went).toEqual(['/overview']);
    expect(shown()).toEqual([]);
  });

  it('the plain groups other pages draw in the menu mark their title the same way, and nothing where there is none', () => {
    const { container, rerender } = render(<AreaGroupPlain title="Today">{null}</AreaGroupPlain>);
    expect(screen.getByRole('heading', { name: 'Today' }).closest('[data-menu-title]')).not.toBeNull();
    rerender(<AreaGroupPlain>{null}</AreaGroupPlain>);
    expect(container.querySelector('[data-menu-title]')).toBeNull();
  });
});
