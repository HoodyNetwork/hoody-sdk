// onPendingAddresses: the valid addresses typed and not a chip yet, so a caller counts and sends them; and
// an invalid chip's words say how to fix it (chips are not edited in place).
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AddressListField } from './AddressListField';
import strings from './AddressListField.strings.en.json';

function Holder({ log }: { log: (a: readonly string[]) => void }) {
  const [v, setV] = useState<string[]>([]);
  return <AddressListField label="To" value={v} onChange={setV} onPendingAddresses={log} />;
}

describe('AddressListField onPendingAddresses', () => {
  it('reports a valid typed address, none for an unfinished one, and none once it is a chip', () => {
    const log = vi.fn();
    render(<Holder log={log} />);
    const box = screen.getByRole('textbox', { name: 'To' });
    fireEvent.change(box, { target: { value: 'ada@hoody' } });
    expect(log).toHaveBeenLastCalledWith([]);
    fireEvent.change(box, { target: { value: 'ada@hoody.email' } });
    expect(log).toHaveBeenLastCalledWith(['ada@hoody.email']);
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(log).toHaveBeenLastCalledWith([]);
  });

  it('an invalid chip says to remove it and type it again', () => {
    render(<Holder log={() => undefined} />);
    const box = screen.getByRole('textbox', { name: 'To' });
    fireEvent.change(box, { target: { value: 'nope' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(screen.getByText(strings.invalid_one.replace('{{count}}', '1'))).toBeInTheDocument();
    expect(strings.invalid_one).toMatch(/type it again\.$/);
  });
});
