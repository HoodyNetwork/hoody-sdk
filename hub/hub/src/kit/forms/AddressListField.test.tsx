// AddressListField: email addresses as chips. These hold:
//   - the shape check (isMailAddress) and the cut of typed or pasted text (splitAddresses, takeAddresses, addressRoom)
//   - a separator closes an address into a chip; Enter and leaving the field take the rest; a paste of many adds each
//   - no repeats; Backspace in an empty box removes the last chip; Remove removes its chip
//   - an invalid address is a marked chip and the field says how many; `mark` gives the warn mark and its reason once
//   - `max` and the shared `count` leave out what does not fit, and the field says how many
//   - chips show addresses as data, left to right
//   - read-only: the chips alone (no Remove, no entry box), a group named by the label; the empty live line takes no room
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AddressListField, type AddressListFieldProps } from './AddressListField';
import { addressRoom, isMailAddress, splitAddresses, takeAddresses } from './AddressListField.pure';

afterEach(cleanup);

describe('isMailAddress', () => {
  it.each([
    ['ada@hoody.com', true],
    ['ada.lovelace+news@mail.hoody.com', true],
    ["o'neil@example.co.uk", true],
    ['ada', false],
    ['ada@', false],
    ['@hoody.com', false],
    ['ada@hoody', false],
    ['ada@@hoody.com', false],
    ['a@b@hoody.com', false],
    ['ada@hoody.c', false],
    ['ada@-hoody.com', false],
    ['ada..x@hoody.com', false],
    ['.ada@hoody.com', false],
    ['ada@hoody.123', false],
    ['ada@example.xn--p1ai', true],
    ['ada@example.xn--', false],
    ['ada@[127.0.0.1]', false],
    ['ada lovelace@hoody.com', false],
    [`${'a'.repeat(65)}@hoody.com`, false],
    [`ada@${'a'.repeat(250)}.com`, false],
  ])('%s → %s', (address, ok) => expect(isMailAddress(address)).toBe(ok));
});

describe('splitAddresses / takeAddresses / addressRoom', () => {
  it('cuts at commas, semicolons, spaces and line ends, and reads "Name <address>"', () => {
    expect(splitAddresses('a@x.com, b@y.com;c@z.com\nd@w.com e@v.com')).toEqual(['a@x.com', 'b@y.com', 'c@z.com', 'd@w.com', 'e@v.com']);
    expect(splitAddresses('Ada Lovelace <ada@hoody.com>, "Acme client" <ops@acme.test>')).toEqual(['ada@hoody.com', 'ops@acme.test']);
    expect(splitAddresses('mailto:ada@hoody.com')).toEqual(['ada@hoody.com']);
    // A named address beside a bare one in one cut: both are kept, in the order written; a quoted name never is.
    expect(splitAddresses('Ada <ada@example.test> bob@example.test')).toEqual(['ada@example.test', 'bob@example.test']);
    expect(splitAddresses('bob@example.test "x@y.test" <ada@example.test>')).toEqual(['bob@example.test', 'ada@example.test']);
    expect(splitAddresses(' ,; \n')).toEqual([]);
    // A quoted name with escaped quotes, commas or semicolons stays one name; the address beside it is taken.
    expect(splitAddresses('"Ada \\"x@y.test\\" L" <ada@example.test>, bob@example.test')).toEqual(['ada@example.test', 'bob@example.test']);
    expect(splitAddresses('"Lovelace, Ada; Countess" <ada@example.test>')).toEqual(['ada@example.test']);
  });
  it('keeps the open end as the draft unless final; no repeats in any case', () => {
    expect(takeAddresses(['a@x.com'], 'A@X.com, b@y.com, c@', { final: false, room: Infinity })).toEqual({ next: ['a@x.com', 'b@y.com'], draft: 'c@', left: 0 });
    expect(takeAddresses([], 'b@y.com', { final: true, room: Infinity })).toEqual({ next: ['b@y.com'], draft: '', left: 0 });
    expect(takeAddresses([], 'Ada <ada@ho', { final: false, room: Infinity })).toEqual({ next: [], draft: 'Ada <ada@ho', left: 0 });
  });
  it('takes no more than the room and counts what was left out', () => {
    expect(takeAddresses([], 'a@x.com b@x.com c@x.com', { final: true, room: 2 })).toEqual({ next: ['a@x.com', 'b@x.com'], draft: '', left: 1 });
    expect(addressRoom(2, 5)).toBe(3);
    expect(addressRoom(2, 5, { used: 9, max: 10 })).toBe(1);
    expect(addressRoom(2, undefined, { used: 12, max: 10 })).toBe(0);
    expect(addressRoom(2)).toBe(Infinity);
  });
});

function Harness(props: Partial<AddressListFieldProps> & { start?: string[]; seen?: (v: string[]) => void }) {
  const { start = [], seen, ...rest } = props;
  const [value, setValue] = useState<string[]>(start);
  return <AddressListField label="To" value={value} onChange={(v) => { setValue(v); seen?.(v); }} {...rest} />;
}
const box = () => screen.getByLabelText('To', { selector: 'input' });
const chips = () => (screen.queryByRole('list', { name: 'To' }) ? within(screen.getByRole('list', { name: 'To' })).getAllByRole('listitem').map((li) => li.querySelector('[data-literal]')!.textContent) : []);
const type = (text: string) => fireEvent.change(box(), { target: { value: text } });
const paste = (text: string) => fireEvent.paste(box(), { clipboardData: { getData: () => text } });

describe('AddressListField', () => {
  it('a separator closes a chip; Enter and leaving take the rest', () => {
    render(<Harness />);
    type('ada@hoody.com,');
    expect(chips()).toEqual(['ada@hoody.com']);
    expect(box()).toHaveValue('');
    type('ops@acme.test');
    expect(chips()).toEqual(['ada@hoody.com']);
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(chips()).toEqual(['ada@hoody.com', 'ops@acme.test']);
    type('bob@hoody.com');
    fireEvent.blur(box());
    expect(chips()).toEqual(['ada@hoody.com', 'ops@acme.test', 'bob@hoody.com']);
  });

  it('a paste of many adds each, without repeats', () => {
    render(<Harness start={['ada@hoody.com']} />);
    paste('ADA@hoody.com; ops@acme.test\nAda Lovelace <lovelace@hoody.com>');
    expect(chips()).toEqual(['ada@hoody.com', 'ops@acme.test', 'lovelace@hoody.com']);
  });

  it('Remove removes its chip; Backspace in an empty box removes the last', () => {
    render(<Harness start={['ada@hoody.com', 'ops@acme.test', 'bob@hoody.com']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove ops@acme.test' }));
    expect(chips()).toEqual(['ada@hoody.com', 'bob@hoody.com']);
    fireEvent.keyDown(box(), { key: 'Backspace' });
    expect(chips()).toEqual(['ada@hoody.com']);
  });

  it('an invalid address is a marked chip, and the field says how many', () => {
    render(<Harness start={['ada@hoody.com', 'not-an-address', 'ops@acme']} />);
    const items = within(screen.getByRole('list', { name: 'To' })).getAllByRole('listitem');
    expect(items.map((li) => li.getAttribute('data-state'))).toEqual(['ok', 'invalid', 'invalid']);
    expect(items[1]).toHaveTextContent('Not a valid email address');
    expect(screen.getByText('2 addresses are not valid email addresses. Remove them and type them again.')).toBeInTheDocument();
    expect(box()).toHaveAttribute('aria-invalid', 'true');
  });

  it('`mark` gives a chip the warn mark, and its reason shows once', () => {
    const reason = 'Outside Hoody: these addresses get nothing while sending is limited to Hoody addresses.';
    render(<Harness start={['ada@hoody.com', 'ops@acme.test', 'x@acme.test']} mark={(a) => (a.endsWith('@hoody.com') ? undefined : 'warn')} markReason={reason} />);
    const items = within(screen.getByRole('list', { name: 'To' })).getAllByRole('listitem');
    expect(items.map((li) => li.getAttribute('data-state'))).toEqual(['ok', 'warn', 'warn']);
    expect(screen.getAllByText(reason).filter((n) => !n.closest('li'))).toHaveLength(1);
    expect(box().getAttribute('aria-describedby')).toContain(screen.getAllByText(reason).find((n) => !n.closest('li'))!.closest('p')!.id);
  });

  it('`max` and the shared `count` leave out what does not fit, and say so', () => {
    const { unmount } = render(<Harness max={2} />);
    paste('a@x.com b@x.com c@x.com');
    expect(chips()).toEqual(['a@x.com', 'b@x.com']);
    expect(screen.getByRole('status')).toHaveTextContent('1 address was left out: there is room for 2 in all.');
    unmount();
    render(<Harness count={{ used: 49, max: 50 }} />);
    paste('a@x.com b@x.com c@x.com');
    expect(chips()).toEqual(['a@x.com']);
    expect(screen.getByRole('status')).toHaveTextContent('2 addresses were left out: there is room for 50 in all.');
  });

  it('chips are data: written as given, left to right', () => {
    render(<Harness start={['Ada@Hoody.com']} />);
    const a = screen.getByText('Ada@Hoody.com');
    expect(a).toHaveAttribute('dir', 'ltr');
    expect(a).toHaveAttribute('data-literal');
  });

  it('disabled: no typing and no remove', () => {
    render(<Harness start={['ada@hoody.com']} isDisabled />);
    expect(box()).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Remove ada@hoody.com' })).toBeDisabled();
  });
  it('an empty box shows the sample address only while it can be typed in: off, it is blank (never read as a value)', () => {
    render(<Harness />);
    expect(box()).toHaveAttribute('placeholder');
    cleanup();
    render(<Harness isDisabled />);
    expect(box()).not.toHaveAttribute('placeholder');
  });
  it('read-only: the chips alone, no Remove and no entry box, in a group named by the label', () => {
    render(<AddressListField label="To" value={['ada@hoody.com', 'bob@example.test']} onChange={() => undefined} isReadOnly />);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    const group = screen.getByRole('group', { name: 'To' });
    expect(within(group).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['ada@hoody.com', 'bob@example.test']);
  });

  it('read-only: the group is described by the description, the mark reason and the error under it', () => {
    render(<AddressListField label="To" value={['ada@hoody.com']} onChange={() => undefined} isReadOnly description="Who gets it." errorMessage="Pick again." mark={() => 'warn'} markReason="Outside Hoody." />);
    const group = screen.getByRole('group', { name: 'To' });
    const ids = (group.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
    expect(ids.map((id) => document.getElementById(id)?.textContent)).toEqual(['Who gets it.', 'Outside Hoody.', 'Pick again.']);
  });

  it('the live line under the box is mounted but takes no room while it says nothing', () => {
    render(<Harness start={['ada@hoody.com']} />);
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');
    expect(status.className).toContain('hxSrOnly');
  });
});
