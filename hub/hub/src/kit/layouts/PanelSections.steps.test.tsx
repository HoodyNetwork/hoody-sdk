// Vitest: with `steps`, a narrow window shows the list alone, then the chosen section alone, and what was typed in a section stays.
// Beside each other in a wide window both stand. An entry with a fault says the fault in place of its value.
import { cleanup, render, screen, userEvent } from '@app/testing';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Media from '../media';
import { PanelSections } from './PanelSections';

const size = vi.hoisted(() => ({ narrow: true }));
vi.mock('../media', async (orig) => ({ ...(await orig<typeof Media>()), useContainerNarrow: () => size.narrow }));
afterEach(cleanup);

const told: boolean[] = [];
function Window() {
  const [at, setAt] = useState<'one' | 'two' | undefined>(undefined);
  return (
    <>
      <button onClick={() => setAt(undefined)}>Back</button>
      <PanelSections label="Places" compact="steps" selectedKey={at} onSelect={setAt} onSteps={(x) => told.push(x)}
        items={[{ id: 'one', label: 'One', state: 'Set' }, { id: 'two', label: 'Two', state: 'Not set', fault: 'Check two' }]}>
        <div hidden={at !== 'one'}><input aria-label="First" /></div>
        <div hidden={at !== 'two'}><input aria-label="Second" /></div>
      </PanelSections>
    </>
  );
}

describe('PanelSections: steps', () => {
  it('narrow: the list, then the section alone, and Back returns to the entry with everything typed kept', async () => {
    size.narrow = true;
    told.length = 0;
    render(<Window />);
    expect(told).toEqual([true]);
    expect(screen.getByRole('navigation', { name: 'Places' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'One' }));
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByRole('region', { name: 'One' })).toHaveFocus();
    await userEvent.type(screen.getByRole('textbox', { name: 'First' }), 'kept');
    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('button', { name: 'One' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'One' }));
    expect(screen.getByRole('textbox', { name: 'First' })).toHaveValue('kept');
  });

  it('wide: list and section stand beside each other', async () => {
    size.narrow = false;
    told.length = 0;
    render(<Window />);
    expect(told).toEqual([false]);
    // The focus stands on the whole as it opens: the next Tab reaches the list, not the section behind it.
    expect(screen.getByRole('group', { name: 'Places' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'One' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Two' }));
    expect(screen.getByRole('navigation', { name: 'Places' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Second' })).toBeInTheDocument();
  });

  it('a fault stands in place of the value', () => {
    render(<Window />);
    expect(screen.getByText('Check two')).toBeInTheDocument();
    expect(screen.queryByText('Not set')).toBeNull();
    expect(screen.getByText('Set')).toBeInTheDocument();
  });
});
