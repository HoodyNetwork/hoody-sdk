// A Dialog that holds typed text (`dirty`) asks before it closes, as the side panel does: Cancel, the x and Esc each show
// "Discard changes?" in the footer, Keep editing keeps the text and the focus, Discard closes. Nothing typed: it closes at
// once. Sending or a pending outcome never asks. Browser Back asks too, and Keep editing leaves the address where it was.
// So does a link on the same page that changes a search value the dialog names (`guardParams`).
import { createBrowserHistory, createRootRoute, createRouter, RouterProvider, useRouter, useRouterState } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, useState } from 'react';
import { describe, expect, it } from 'vitest';
import strings from './strings.en.json';
import { ConfirmDialog, Dialog, Drawer } from './Overlays';

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 100)); });
const button = (name: string) => screen.getByRole('button', { name });

function Form({ log, start = '', busy, pending }: { log: string[]; start?: string; busy?: boolean; pending?: boolean }) {
  const [open, setOpen] = useState(true);
  const [text, setText] = useState(start);
  return (
    <Dialog
      isOpen={open}
      onOpenChange={(o) => { log.push(`open:${o}`); setOpen(o); }}
      title="Add a rule"
      primaryLabel="Add"
      onPrimary={() => log.push('add')}
      dirty={text !== ''}
      busy={busy}
      {...(pending ? { outcome: { kind: 'pending' as const } } : {})}
    >
      <input aria-label="Rule" value={text} onChange={(e) => setText(e.target.value)} />
    </Dialog>
  );
}

describe('Dialog: typed text', () => {
  it('nothing typed: Cancel closes at once, with no question', async () => {
    const log: string[] = [];
    render(<Form log={log} />);
    await userEvent.click(button(strings.cancel));
    expect(log).toEqual(['open:false']);
  });

  it.each(['Cancel', 'the x', 'Esc'])('%s asks first; Keep editing keeps the text, Discard closes', async (way) => {
    const log: string[] = [];
    render(<Form log={log} />);
    await userEvent.type(screen.getByRole('textbox', { name: 'Rule' }), 'Never delete');
    const close = async () => {
      if (way === 'Esc') await userEvent.keyboard('{Escape}');
      else await userEvent.click(button(way === 'Cancel' ? strings.cancel : strings.close));
    };
    await close();
    expect(log).toEqual([]);
    expect(screen.getByRole('alert')).toHaveTextContent(strings.discardAsk);
    expect(button(strings.keepEditing)).toHaveFocus();
    // The question stands in place of the buttons: the action cannot be pressed past it.
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
    await userEvent.click(button(strings.keepEditing));
    await settle();
    expect(screen.queryByText(strings.discardAsk)).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Rule' })).toHaveValue('Never delete');
    // Focus goes back to where it was: the field, or the x that was pressed (the side panel's rule, below). Cancel gave its
    // place to the question, so the field gets it.
    expect(way === 'the x' ? button(strings.close) : screen.getByRole('textbox', { name: 'Rule' })).toHaveFocus();
    await close();
    await userEvent.click(button(strings.discard));
    expect(log).toEqual(['open:false']);
  });

  // Two fields, the second one focused: "the first field" would be the wrong answer for Esc.
  it.each([['the x'], ['Esc']])('%s, then Keep editing: focus lands where the side panel puts it', async (way) => {
    const fields = <><input aria-label="Name" defaultValue="a" /><input aria-label="Rule" defaultValue="b" /></>;
    const focused: Record<string, string | null> = {};
    for (const kind of ['dialog', 'panel']) {
      const { unmount } = render(kind === 'dialog'
        ? <Dialog isOpen onOpenChange={() => undefined} title="Add a rule" primaryLabel="Add" dirty>{fields}</Dialog>
        : <Drawer resizeKey="test-dialog-dirty" isOpen onOpenChange={() => undefined} title="Add a rule" dirty>{fields}</Drawer>);
      await settle();
      await userEvent.click(screen.getByRole('textbox', { name: 'Rule' }));
      if (way === 'Esc') await userEvent.keyboard('{Escape}');
      else await userEvent.click(screen.getAllByRole('button', { name: strings.close }).at(-1)!);
      await settle();
      await userEvent.click(button(strings.keepEditing));
      await settle();
      focused[kind] = document.activeElement?.getAttribute('aria-label') ?? null;
      unmount();
    }
    expect(focused.dialog).toBe(way === 'Esc' ? 'Rule' : strings.close);
    expect(focused.dialog).toBe(focused.panel);
  });

  it('the question goes by itself once nothing typed is left', async () => {
    render(<Form log={[]} start="x" />);
    await userEvent.click(button(strings.cancel));
    expect(screen.getByRole('alert')).toHaveTextContent(strings.discardAsk);
    await userEvent.clear(screen.getByRole('textbox', { name: 'Rule' }));
    expect(screen.queryByText(strings.discardAsk)).toBeNull();
    expect(button('Add')).toBeInTheDocument();
  });

  it('a pending outcome closes with no question; a busy dialog refuses as before', async () => {
    const log: string[] = [];
    const { unmount } = render(<Form log={log} start="x" pending />);
    await userEvent.click(button(strings.cancel));
    expect(log).toEqual(['open:false']);
    unmount();
    render(<Form log={log} start="x" busy />);
    await userEvent.keyboard('{Escape}');
    expect(log).toEqual(['open:false']);
    expect(screen.queryByText(strings.discardAsk)).toBeNull();
  });

  it('a confirm with a note asks too', async () => {
    const log: string[] = [];
    render(<ConfirmDialog isOpen onOpenChange={(o) => log.push(`open:${o}`)} title="Report this email?" onConfirm={() => undefined} dirty><input aria-label="Note" defaultValue="x" /></ConfirmDialog>);
    await userEvent.click(button(strings.cancel));
    expect(log).toEqual([]);
    expect(screen.getByRole('alert')).toHaveTextContent(strings.discardAsk);
  });
});

describe('Dialog: typed text and browser Back', () => {
  const mount = async (Page: () => ReactElement) => {
    window.history.replaceState(null, '', '/rules');
    const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createBrowserHistory() });
    await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
    await act(async () => { await router.navigate({ to: '/rules' as never, search: { sel: 'a' } as never }); });
    return router;
  };
  const back = async () => { await act(async () => { window.history.back(); }); await settle(); };

  it('Back, then Keep editing: focus goes back to the field, not to an x pressed before', async () => {
    await mount(() => <Form log={[]} start="x" />);
    await userEvent.click(button(strings.close));
    await userEvent.click(button(strings.keepEditing));
    await settle();
    await userEvent.click(screen.getByRole('textbox', { name: 'Rule' }));
    await back();
    await userEvent.click(button(strings.keepEditing));
    await settle();
    expect(screen.getByRole('textbox', { name: 'Rule' })).toHaveFocus();
  });

  it('Back asks; Keep editing stays, and a later Back asks again; Discard goes back', async () => {
    const log: string[] = [];
    const router = await mount(() => <Form log={log} start="x" />);
    await back();
    expect(screen.getByRole('alert')).toHaveTextContent(strings.discardAsk);
    await userEvent.click(button(strings.keepEditing));
    await settle();
    expect(router.state.location.search).toEqual({ sel: 'a' });
    await back();
    expect(screen.getByRole('alert')).toHaveTextContent(strings.discardAsk);
    await userEvent.click(button(strings.discard));
    await settle();
    expect(router.state.location.search).toEqual({});
    expect(log).toEqual(['open:false']);
  });

  it('Back while it is sending is refused with the reason; once the send is refused, Back asks again', async () => {
    const log: string[] = [];
    let setBusy: (b: boolean) => void = () => undefined;
    const router = await mount(() => {
      const [busy, set] = useState(true);
      setBusy = set;
      return <Form log={log} start="x" busy={busy} />;
    });
    await back();
    expect(router.state.location.search).toEqual({ sel: 'a' });
    expect(screen.getByText(strings.busyLeave)).toBeInTheDocument();
    expect(screen.queryByText(strings.discardAsk)).toBeNull();
    await act(async () => { setBusy(false); });
    expect(screen.queryByText(strings.busyLeave)).toBeNull();
    expect(screen.getByRole('textbox', { name: 'Rule' })).toHaveValue('x');
    await back();
    expect(screen.getByRole('alert')).toHaveTextContent(strings.discardAsk);
    expect(log).toEqual([]);
  });

  it('a step on the same page: asks only where it changes a value the dialog names', async () => {
    // Typed once the page stands: a note there from the start would ask at the address `mount` itself opens.
    const Named = () => {
      const [note, setNote] = useState('');
      return (
        <ConfirmDialog isOpen onOpenChange={() => undefined} title="Report this email?" onConfirm={() => undefined} dirty={note !== ''} guardParams={['sel']}>
          <input aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
        </ConfirmDialog>
      );
    };
    const router = await mount(Named);
    await userEvent.type(screen.getByRole('textbox', { name: 'Note' }), 'x');
    const go = async (search: Record<string, string>) => {
      await act(async () => { void router.navigate({ to: '/rules' as never, search: search as never }); });
      await settle();
    };
    await go({ sel: 'a', q: 'b' });
    expect(router.state.location.search).toEqual({ sel: 'a', q: 'b' });
    expect(screen.queryByText(strings.discardAsk)).toBeNull();
    await go({ q: 'b' });
    expect(screen.getByRole('alert')).toHaveTextContent(strings.discardAsk);
    expect(router.state.location.search).toEqual({ sel: 'a', q: 'b' });
  });

  it.each([['dialog', 'at once'], ['dialog', 'after an answer'], ['panel', 'at once'], ['panel', 'after an answer']])('a %s kept in the address that empties itself and closes in one press (%s): it closes, with no question', async (kind, when) => {
    const Kept = () => {
      const router = useRouter();
      const open = 'win' in useRouterState({ select: (s) => s.location.search as Record<string, string> });
      const [name, setName] = useState('');
      const close = () => {
        setName('');
        void router.navigate({ to: '/rules' as never, search: {} as never, replace: true });
      };
      const save = () => { if (when === 'at once') close(); else setTimeout(close, 5); };
      const form = { isOpen: open, title: 'Save this view', dirty: name !== '', guardParams: ['win'], onOpenChange: (o: boolean) => { if (!o) close(); } };
      const field = <input aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} />;
      return kind === 'dialog'
        ? <Dialog {...form} primaryLabel="Save" onPrimary={save}>{field}</Dialog>
        : <Drawer {...form} resizeKey="kept-form" primary={<button type="button" onClick={save}>Save</button>}>{field}</Drawer>;
    };
    const router = await mount(Kept);
    const show = async () => {
      await act(async () => { await router.navigate({ to: '/rules' as never, search: { win: 'save' } as never }); });
      await userEvent.type(await screen.findByRole('textbox', { name: 'Name' }), 'Errors');
    };
    await show();
    await userEvent.click(button('Save'));
    await settle();
    expect(router.state.location.search).toEqual({});
    expect(screen.queryByText(strings.discardAsk)).toBeNull();
    // Discard empties and closes the same way.
    await show();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await screen.findByRole('button', { name: strings.discard }));
    await settle();
    expect(router.state.location.search).toEqual({});
    // A link that takes the value out is still asked about, and the words stay.
    await show();
    await act(async () => { void router.navigate({ to: '/rules' as never, search: {} as never }); });
    await settle();
    expect(screen.getByRole('alert')).toHaveTextContent(strings.discardAsk);
    expect(router.state.location.search).toEqual({ win: 'save' });
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Errors');
  });

  it('nothing typed, or a pending outcome: Back leaves with no word', async () => {
    for (const form of [<Form key="busy" log={[]} busy />, <Form key="pending" log={[]} start="x" pending />]) {
      const router = await mount(() => form);
      await back();
      expect(router.state.location.search).toEqual({});
      cleanup();
    }
  });
});
