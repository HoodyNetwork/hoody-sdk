// drawn: a press that begins on one price and ends on another passes through the button's own mouse, touch and key events
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Button } from './Button';
import { Form } from '../forms/Form';
import { useQuotePress } from './useQuotePress';

it('a form submit after keydown checks the original quote and rejects repeats even at a steady price', () => {
  const send = vi.fn();
  function Order({ total }: { total: number }) {
    const order = useQuotePress(String(total), total, false, () => true, send);
    return <Form ref={order.formRef} onSubmit={order.submit}><input /></Form>;
  }
  const { rerender } = render(<Order total={3500} />);
  const field = screen.getByRole('textbox');
  const form = field.closest('form')!;
  fireEvent.keyDown(field, { key: 'Enter' });
  rerender(<Order total={3900} />);
  fireEvent.submit(form);
  expect(send).not.toHaveBeenCalled();
  fireEvent.keyUp(field, { key: 'Enter' });
  fireEvent.keyDown(field, { key: 'Enter' });
  fireEvent.submit(form);
  fireEvent.keyDown(field, { key: 'Enter', repeat: true });
  fireEvent.submit(form);
  expect(send.mock.calls).toEqual([[3900]]);
});

it('a form submit without keydown still checks the gate', () => {
  const send = vi.fn();
  const { result, rerender } = renderHook((ready) => useQuotePress('month', 3500, false, () => ready, send), { initialProps: false });
  result.current.submit();
  expect(send).not.toHaveBeenCalled();
  rerender(true);
  result.current.submit();
  expect(send.mock.calls).toEqual([[3500]]);
});

it.each(['Space', 'Enter'])('%s agrees to the price on key down', async (key) => {
  const send = vi.fn();
  function Order({ total }: { total: number }) {
    const order = useQuotePress(String(total), total, false, () => true, send);
    return <Button {...order.button}>Order</Button>;
  }
  const user = userEvent.setup();
  const { rerender } = render(<Order total={3500} />);
  screen.getByRole('button').focus();
  await user.keyboard('[' + key + '>]');
  rerender(<Order total={3000} />);
  await user.keyboard('[/' + key + ']');
  expect(send).not.toHaveBeenCalled();
  await user.keyboard('[' + key + ']');
  expect(send.mock.calls).toEqual([[3000]]);
});

it('let go beside a button the new price moved: nothing is sent and the change is said, and the line stands still under the next press', async () => {
  const send = vi.fn();
  function Order({ total }: { total: number }) {
    const order = useQuotePress(String(total), total, false, () => true, send);
    const said = order.change && order.change !== 'terms' ? `${order.change.from} to ${order.change.to}` : '';
    return <><p>beside</p><output>{said}</output><Button {...order.button}>Order</Button></>;
  }
  const user = userEvent.setup();
  const { rerender } = render(<Order total={3500} />);
  const go = screen.getByRole('button');
  await user.pointer({ target: go, keys: '[MouseLeft>]' });
  rerender(<Order total={3000} />);
  await user.pointer([{ target: screen.getByText('beside') }, { keys: '[/MouseLeft]', target: screen.getByText('beside') }]);
  expect(send).not.toHaveBeenCalled();
  expect(screen.getByRole('status')).toHaveTextContent('3500 to 3000');
  await user.pointer({ target: go, keys: '[MouseLeft>]' });
  expect(screen.getByRole('status')).toHaveTextContent('3500 to 3000');
  await user.pointer({ target: go, keys: '[/MouseLeft]' });
  expect(send.mock.calls).toEqual([[3000]]);
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  // The pointer let go elsewhere at a steady price is a press taken back, and a price that moves later is not its change.
  await user.pointer([{ target: go, keys: '[MouseLeft>]' }, { target: screen.getByText('beside') }, { keys: '[/MouseLeft]', target: screen.getByText('beside') }]);
  rerender(<Order total={2500} />);
  await user.click(screen.getByText('beside'));
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  expect(send).toHaveBeenCalledTimes(1);
});

it('a host with no press event sends the displayed total once', () => {
  const send = vi.fn();
  const { result } = renderHook(() => useQuotePress('month', 3500, false, () => true, send));
  const press = result.current.button.onPress as () => void;
  press();
  expect(send.mock.calls).toEqual([[3500]]);
});
