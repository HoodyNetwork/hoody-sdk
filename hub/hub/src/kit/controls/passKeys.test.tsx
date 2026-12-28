// Vitest: a kit control with a key handler of its own lets the keys go on that the handler does not take. React Aria stops
// every key at such a control, so a handler that knows one key (Enter sends, Alt+Arrow moves) also ate the Escape that
// closes the drawer around it. Enter, a cancelled key and a key of an input method stay with the control.
// drawn: React Aria itself stops the key, so only its real controls inside a real drawer show whether the key goes on
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Switch, TextField } from '../forms/fields';
import { ReasonButton } from '../layouts/anatomy/ReasonButton';
import { ActionMenu, Drawer } from '../overlays/Overlays';
import { Button, IconButton } from './Button';
import { SideTabs } from './SideTabs';

const nothing = () => undefined;
type Keys = (e: { key: string; preventDefault: () => void }) => void;
const given = (onKeyDown: Keys | undefined) => (onKeyDown ? { onKeyDown } : {});
const CONTROLS: readonly [name: string, role: string, draw: (onKeyDown?: Keys) => ReactNode][] = [
  ['TextField', 'textbox', (k) => <TextField label="It" defaultValue="" {...given(k)} />],
  ['a TextField of several lines', 'textbox', (k) => <TextField label="It" multiline defaultValue="" {...given(k)} />],
  ['a TextField with onEnter', 'textbox', (k) => <TextField label="It" defaultValue="" onEnter={nothing} {...given(k)} />],
  ['Switch', 'switch', (k) => <Switch label="It" {...given(k)} />],
  ['Button', 'button', (k) => <Button {...given(k)}>It</Button>],
  ['IconButton', 'button', (k) => <IconButton icon="arrow-up" label="It" {...given(k)} />],
];

function inDrawer(what: ReactNode) {
  const onOpenChange = vi.fn();
  const around = vi.fn();
  render(
    <Drawer resizeKey="t-pass-keys" isOpen onOpenChange={onOpenChange} title="A drawer">
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions -- stands for whatever listens around a control */}
      <div onKeyDown={(e) => around(e.key)}>{what}</div>
    </Drawer>,
  );
  return { onOpenChange, around };
}

describe('passKeys', () => {
  it.each(CONTROLS)('%s: an Escape its handler does not know closes the drawer', async (_name, role, draw) => {
    const own = vi.fn();
    const { onOpenChange } = inDrawer(draw((e) => own(e.key)));
    screen.getByRole(role, { name: 'It' }).focus();
    await userEvent.keyboard('{Escape}');
    expect(own).toHaveBeenCalledWith('Escape');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it.each(CONTROLS)('%s: an Escape its handler takes stays there', async (_name, role, draw) => {
    const { onOpenChange } = inDrawer(draw((e) => { if (e.key === 'Escape') e.preventDefault(); }));
    screen.getByRole(role, { name: 'It' }).focus();
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it.each(CONTROLS)('%s: Enter never goes on from a handler, cancelled or not, so nothing sends twice', (_name, role, draw) => {
    const own = vi.fn();
    const { around } = inDrawer(draw((e) => own(e.key)));
    const control = screen.getByRole(role, { name: 'It' });
    control.focus();
    fireEvent.keyDown(control, { key: 'Enter' });
    fireEvent.keyDown(control, { key: 'F2' });
    expect(own.mock.calls).toEqual([['Enter'], ['F2']]);
    expect(around.mock.calls).toEqual([['F2']]);
  });

  it.each(CONTROLS)('%s: arrows, Home and End reach a row, tabs or a toolbar around it as they do without a handler', (_name, role, draw) => {
    const keys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];
    const heard = [draw(nothing), draw()].map((what) => {
      const { around } = inDrawer(what);
      const control = screen.getByRole(role, { name: 'It' });
      control.focus();
      for (const key of keys) fireEvent.keyDown(control, { key });
      cleanup();
      return around.mock.calls.flat();
    });
    expect(heard[0]).toEqual(keys);
    expect(heard[1]).toEqual(keys);
  });

  it.each([['isComposing', { isComposing: true }], ["Safari's keyCode 229", { keyCode: 229 }]])('an Escape that ends a composition stays in the field (%s)', (_name, how) => {
    const { onOpenChange, around } = inDrawer(<TextField label="It" defaultValue="" onKeyDown={nothing} />);
    const field = screen.getByRole('textbox', { name: 'It' });
    field.focus();
    fireEvent.keyDown(field, { key: 'Escape', ...how });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(around).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('a menu inside the drawer: the first Escape closes the menu only, the second the drawer', async () => {
    const { onOpenChange } = inDrawer(<ActionMenu label="More" items={[{ id: 'one', label: 'One', onAction: nothing }]} />);
    await userEvent.click(screen.getByRole('button', { name: 'More' }));
    await screen.findByRole('menuitem', { name: 'One' });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menuitem')).toBeNull());
    expect(onOpenChange).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('SideTabs: Escape on a row closes the drawer, an arrow moves and stays', async () => {
    const onChange = vi.fn();
    const { onOpenChange, around } = inDrawer(<SideTabs label="Parts" items={[{ id: 'a', label: 'One' }, { id: 'b', label: 'Two' }]} value="a" onChange={onChange} />);
    screen.getByRole('button', { name: 'One' }).focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(onChange).toHaveBeenCalledWith('b');
    expect(around).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('a reason on screen: the first Escape closes the reason only, the second the drawer', async () => {
    const { onOpenChange } = inDrawer(<ReasonButton reason="The computer is off.">Start</ReasonButton>);
    screen.getByRole('button', { name: 'Start' }).focus();
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).not.toHaveBeenCalled();
    await userEvent.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
