// `data-key-within` stands on a box exactly while `:has([data-focus-visible])` would hold for it.
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from 'react-aria-components';
import { expect, it, vi } from 'vitest';
import { keyWithin } from './keyWithin';

const Box = ({ children }: { children?: ReactNode }) => (
  <>
    <Button>Before</Button>
    <div data-testid="box" {...keyWithin}>{children}</div>
    <Button>After</Button>
  </>
);
const box = () => screen.getByTestId('box');
const marked = () => box().hasAttribute('data-key-within');
/** What the CSS asked before. */
const ringInside = () => box().querySelector('[data-focus-visible]') !== null;
const settled = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

it('comes with the keyboard, stays from part to part, and goes with it', async () => {
  const user = userEvent.setup();
  render(<Box><Button>One</Button><Button>Two</Button></Box>);
  const seen: boolean[] = [];
  for (let i = 0; i < 4; i++) {
    await user.tab();
    await settled();
    expect(marked()).toBe(ringInside());
    seen.push(marked());
  }
  expect(seen).toEqual([false, true, true, false]);
});

it('a press with the mouse brings none; a key after it does, as the ring', async () => {
  const user = userEvent.setup();
  render(<Box><Button>One</Button></Box>);
  await user.click(screen.getByRole('button', { name: 'One' }));
  await settled();
  expect([marked(), ringInside()]).toEqual([false, false]);
  await user.keyboard('{ArrowDown}');
  await settled();
  expect([marked(), ringInside()]).toEqual([true, true]);
});

it('a plain field inside brings none', async () => {
  const user = userEvent.setup();
  render(<Box><input aria-label="Plain" /></Box>);
  await user.tab();
  await user.tab();
  await settled();
  expect(screen.getByRole('textbox', { name: 'Plain' })).toHaveFocus();
  expect(marked()).toBe(false);
});

it('goes when the part that has the focus is taken out, and comes again with the next one', async () => {
  const user = userEvent.setup();
  function Row() {
    const [there, setThere] = useState(true);
    return <Box>{there ? <Button onPress={() => setThere(false)}>Remove</Button> : null}<Button>Stay</Button></Box>;
  }
  render(<Row />);
  await user.tab();
  await user.tab();
  await settled();
  expect(marked()).toBe(true);
  await user.keyboard('{Enter}');
  await settled();
  expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
  expect(marked()).toBe(false);
  act(() => screen.getByRole('button', { name: 'Stay' }).focus());
  await settled();
  expect(marked()).toBe(ringInside());
  expect(marked()).toBe(true);
});

it('a new draw of the box keeps it', async () => {
  const user = userEvent.setup();
  const { rerender } = render(<Box><Button>One</Button></Box>);
  await user.tab();
  await user.tab();
  await settled();
  rerender(<Box><Button>One</Button><span>More</span></Box>);
  await settled();
  expect(marked()).toBe(true);
});

it('the focus in a menu that is drawn elsewhere is not in the box, and the box is not watched for it', async () => {
  const user = userEvent.setup();
  const watch = vi.spyOn(MutationObserver.prototype, 'observe');
  render(<Box>{createPortal(<Button>Away</Button>, document.body)}</Box>);
  act(() => screen.getByRole('button', { name: 'Away' }).focus());
  expect(screen.getByRole('button', { name: 'Away' })).toHaveFocus();
  expect(watch.mock.calls.filter(([node]) => node === box())).toEqual([]);
  watch.mockRestore();
  await user.keyboard('{ArrowDown}');
  await settled();
  expect([marked(), ringInside()]).toEqual([false, false]);
});

it('watches only while the focus is inside', async () => {
  const watch = vi.spyOn(MutationObserver.prototype, 'observe');
  const end = vi.spyOn(MutationObserver.prototype, 'disconnect');
  render(<Box><input aria-label="Plain" /></Box>);
  const field = screen.getByRole('textbox', { name: 'Plain' });
  const ours = () => watch.mock.calls.filter(([node]) => node === box()).length;
  expect(ours()).toBe(0);
  act(() => field.focus());
  expect(ours()).toBe(1);
  end.mockClear();
  act(() => field.blur());
  expect(end).toHaveBeenCalled();
  fireEvent.focus(field);
  expect(ours()).toBe(2);
  vi.restoreAllMocks();
});
