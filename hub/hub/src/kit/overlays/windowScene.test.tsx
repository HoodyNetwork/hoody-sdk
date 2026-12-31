// drawn: whether a window has its picture depends on which windows are open in the same commit; only mounted effects show that.
// The picture in a window's head: a window that stands alone has it, also when it took the place of another one in the same step;
// a window over another window keeps the plain head.
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { boot } from '@core/test/env';
import { PageLead } from '../look/parts';
import { CanvasPage } from '../layouts/Layouts';
import { Dialog } from './Dialog';
import { Drawer } from './Drawer';

const noop = () => undefined;
const low = (name: string) => screen.getByRole('dialog', { name }).closest('[data-window-kind]')?.hasAttribute('data-window-low')
  ?? screen.getByRole('dialog', { name }).querySelector('[data-window-kind]')?.hasAttribute('data-window-low');
const drawn = async (el: React.ReactElement) => {
  const v = render(el);
  await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
  return async (next: React.ReactElement) => {
    v.rerender(next);
    await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
  };
};

beforeEach(() => { boot(); });

describe('the picture in the head of a window', () => {
  const Dialogs = ({ a, b }: { a: boolean; b: boolean }) => (
    <>
      <Dialog isOpen={a} onOpenChange={noop} title="First">One</Dialog>
      <Dialog isOpen={b} onOpenChange={noop} title="Second">Two</Dialog>
    </>
  );
  const Drawers = ({ a, b }: { a: boolean; b: boolean }) => (
    <>
      <Drawer resizeKey="t-one" isOpen={a} onOpenChange={noop} title="First">One</Drawer>
      <Drawer resizeKey="t-two" isOpen={b} onOpenChange={noop} title="Second">Two</Drawer>
    </>
  );

  it.each([['dialog', Dialogs], ['drawer', Drawers]] as const)('a %s alone has it, and so has the one that takes its place', async (_kind, Pair) => {
    const go = await drawn(<Pair a b={false} />);
    expect(low('First')).toBe(false);
    await go(<Pair a={false} b />);
    expect(low('Second')).toBe(false);
  });

  it('a dialog over a drawer keeps the plain head', async () => {
    const Over = ({ ask }: { ask: boolean }) => (
      <>
        <Drawer resizeKey="t-one-again" isOpen onOpenChange={noop} title="First">One</Drawer>
        <Dialog isOpen={ask} onOpenChange={noop} title="Second">Two</Dialog>
      </>
    );
    const go = await drawn(<Over ask={false} />);
    await go(<Over ask />);
    expect(low('Second')).toBe(true);
  });
});

describe('the name of a canvas page', () => {
  it('stands once: hidden without a page head, the head\'s own with one', async () => {
    const Page = ({ head }: { head: boolean }) => <CanvasPage title="Board">{head && <PageLead title="Board" />}<p>Body</p></CanvasPage>;
    const go = await drawn(<Page head />);
    expect(screen.getAllByRole('heading', { level: 1, name: 'Board' })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 }).closest('header')).not.toBeNull();
    await go(<Page head={false} />);
    expect(screen.getAllByRole('heading', { level: 1, name: 'Board' })).toHaveLength(1);
  });
});
