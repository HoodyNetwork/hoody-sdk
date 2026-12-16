// onPendingChange: true while typed text waits in the box, false once it is a chip, cleared, or the field leaves.
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AddressListField } from './AddressListField';

function Holder({ log }: { log: (p: boolean) => void }) {
  const [v, setV] = useState<string[]>([]);
  return <AddressListField label="To" value={v} onChange={setV} onPendingChange={log} />;
}

describe('AddressListField onPendingChange', () => {
  it('reports typed text, then none once Enter made it a chip', () => {
    const log = vi.fn();
    render(<Holder log={log} />);
    const box = screen.getByRole('textbox', { name: 'To' });
    fireEvent.change(box, { target: { value: 'ada@hoody' } });
    expect(log).toHaveBeenLastCalledWith(true);
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(log).toHaveBeenLastCalledWith(false);
  });

  it('text that is only spaces is not pending; clearing the box ends it', () => {
    const log = vi.fn();
    render(<Holder log={log} />);
    const box = screen.getByRole('textbox', { name: 'To' });
    fireEvent.change(box, { target: { value: '  ' } });
    expect(log).toHaveBeenLastCalledWith(false);
    fireEvent.change(box, { target: { value: 'x' } });
    expect(log).toHaveBeenLastCalledWith(true);
    fireEvent.change(box, { target: { value: '' } });
    expect(log).toHaveBeenLastCalledWith(false);
  });

  it('a field that unmounts with text in it ends the pending state', () => {
    const log = vi.fn();
    const { unmount } = render(<Holder log={log} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'To' }), { target: { value: 'ada@hoody' } });
    expect(log).toHaveBeenLastCalledWith(true);
    unmount();
    expect(log).toHaveBeenLastCalledWith(false);
  });
});
