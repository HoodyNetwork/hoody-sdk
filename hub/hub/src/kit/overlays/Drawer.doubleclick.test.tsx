// Vitest: a drawer opened by the first click of a double click stays open: the second click lands on the scrim beside
// it, and is not a press meant to close it. The next press beside it closes the drawer as ever.
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { Drawer } from './Overlays';

function Page() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>notes.txt</button>
      <Drawer resizeKey="t-double" isOpen={open} onOpenChange={setOpen} title="Preview">
        body
      </Drawer>
    </>
  );
}
/** One press on the scrim, as the browser reports it: `detail` counts the clicks made in a row. */
function pressBeside(detail: number) {
  const scrim = screen.getByRole('dialog').parentElement!.parentElement!;
  fireEvent.pointerDown(scrim, { button: 0 });
  fireEvent.pointerUp(scrim, { button: 0 });
  fireEvent.click(scrim, { button: 0, detail });
}

describe('Drawer and a double click', () => {
  it('stays open on the second click of the double click that opened it, and closes on the next press', () => {
    render(<Page />);
    fireEvent.click(screen.getByText('notes.txt'), { detail: 1 });
    pressBeside(2);
    expect(screen.queryByRole('dialog')).not.toBeNull();
    pressBeside(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a single press beside an open drawer closes it', () => {
    render(<Page />);
    fireEvent.click(screen.getByText('notes.txt'), { detail: 1 });
    pressBeside(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
