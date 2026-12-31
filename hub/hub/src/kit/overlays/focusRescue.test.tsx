// A pressed button that goes away with its step (a save whose answer is lost turns the form into a message) must not leave
// focus on the window's close button: the next Enter would close the message before it is read. React Aria's focus trap
// does move focus there, in the next frame; the window's own rescue has to be ahead of it.
// drawn: where the focus rests after its button is gone is known only to a drawn window with its focus trap
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog, Drawer } from './Overlays';

// A browser sends focusout for a focused control that is taken out of the page, before it goes; jsdom sends none.
const going = (e: { currentTarget: Element }) => { e.currentTarget.dispatchEvent(new FocusEvent('focusout', { bubbles: true })); };

function phoneViewport(phone: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (q: string) =>
      ({ matches: phone && q.includes('width < 600px'), media: q, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }) as MediaQueryList,
  );
}

afterEach(() => { vi.restoreAllMocks(); });

/** Three frames: the focus trap moves in the next one, and what it set off is done in the one after. */
const frames = () => act(async () => { for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r)); });

function LostDrawer({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const [lost, setLost] = useState(false);
  return (
    <Drawer resizeKey="t-focus-lost" isOpen onOpenChange={onOpenChange} title="Buy a server">
      {lost ? <p role="alert">It may have gone through</p> : <button type="button" onClick={(e) => { going(e); setLost(true); }}>Buy</button>}
    </Drawer>
  );
}

function LostDialog({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const [lost, setLost] = useState(false);
  return (
    <Dialog isOpen onOpenChange={onOpenChange} title="Buy a server" primaryLabel="Close the order" onPrimary={() => undefined} {...(lost ? { outcome: { kind: 'pending' as const } } : {})}>
      {!lost && <button type="button" onClick={(e) => { going(e); setLost(true); }}>Buy</button>}
    </Dialog>
  );
}

const pressBuy = async () => {
  await frames();
  act(() => screen.getByRole('button', { name: 'Buy' }).focus());
  await userEvent.keyboard('{Enter}');
  await frames();
  expect(screen.queryByRole('button', { name: 'Buy' })).toBeNull();
};

describe('focus after the pressed button is gone', () => {
  // On a wide screen the first control is the resize handle, on a phone the arrow that closes: Enter closed the drawer there.
  it.each([false, true])('a drawer (phone %s): focus rests on the drawer, not on a control; Enter closes nothing and Escape still does', async (phone) => {
    phoneViewport(phone);
    const changes = vi.fn();
    render(<LostDrawer onOpenChange={changes} />);
    await pressBuy();
    const box = screen.getByRole('dialog');
    expect([box, box.querySelector('[data-drawer-body]')]).toContain(document.activeElement);
    await userEvent.keyboard('{Enter}');
    await frames();
    expect(changes).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(changes).toHaveBeenCalledWith(false);
  });

  it('a dialog: focus goes to the outcome, Enter closes nothing and Escape still does', async () => {
    const changes = vi.fn();
    render(<LostDialog onOpenChange={changes} />);
    await pressBuy();
    expect(document.activeElement?.closest('[data-dialog-outcome]')).not.toBeNull();
    await userEvent.keyboard('{Enter}');
    await frames();
    expect(changes).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(changes).toHaveBeenCalledWith(false);
  });
});
