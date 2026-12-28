// Whoever picks from a list can also add to it, right there (AddRow, useAdding, Beside): a form in a drawer with something typed,
// a picker whose thing does not exist yet, "New ..." as its last line, the real form over the first one, and back in the first
// one with every word still there and the new thing picked. By mouse and by keyboard; Escape and Back go one step.
// drawn: two real drawers, the list between them and the browser's Back only meet when all are drawn
import { createBrowserHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TextField } from '../forms/fields';
import { Select } from '../forms/more';
import { Beside } from '../overlays/Drawer.shared';
import { Drawer } from '../overlays/Overlays';
import { ComputerPicker, type ComputerChoice } from './ComputerPicker';
import { ProjectPicker, type ProjectChoice } from './ProjectPicker';
import { useAdding } from './useAdding';

type Kind = 'computer' | 'project' | 'select';
interface Thing { id: string; name: string }

/** The real form of the thing: one field and Save. */
function NewThing({ close, save }: { close: () => void; save: (name: string) => void }) {
  const [name, setName] = useState('');
  return (
    <Drawer resizeKey="test-adding-new" isOpen onOpenChange={(o) => { if (!o) close(); }} title="New thing" dirty={name !== ''}
      primary={<button type="button" onClick={() => { close(); save(name); }}>Save thing</button>}>
      <TextField label="Thing name" value={name} onChange={setName} />
    </Drawer>
  );
}

function Form({ kind, start = [], can = true }: { kind: Kind; start?: Thing[]; can?: boolean }) {
  const [things, setThings] = useState(start);
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const [words, setWords] = useState('');
  const adding = useAdding({
    label: 'New thing', can,
    form: (close) => <NewThing close={close} save={(name) => { setThings((all) => [...all, { id: name, name }]); setPicked(name); }} />,
  });
  return (
    <>
      <Drawer resizeKey="test-adding" isOpen onOpenChange={() => undefined} title="The form" dirty={words !== ''}>
        <TextField label="Words" value={words} onChange={setWords} />
        {kind === 'computer' ? <ComputerPicker label="Where" computers={things as ComputerChoice[]} value={picked} onChange={setPicked} add={adding.add} />
          : kind === 'project' ? <ProjectPicker label="Where" projects={things as ProjectChoice[]} value={picked} onChange={setPicked} add={adding.add} />
          : <Select label="Where" options={things.map((x) => ({ value: x.id, label: x.name }))} value={picked} onChange={setPicked} add={adding.add} />}
      </Drawer>
      <Beside panel={adding.panel} />
    </>
  );
}

async function mount(ui: () => React.ReactNode) {
  // The browser's own history: a memory history never asks a blocker about Back.
  window.history.replaceState(null, '', '/before');
  const router = createRouter({ routeTree: createRootRoute({ component: ui }), history: createBrowserHistory(), defaultNotFoundComponent: () => null });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  await act(async () => { await router.navigate({ to: '/form' as never }); });
  return router;
}

const form = () => screen.getByRole('dialog', { name: 'The form' });
const field = () => within(form()).getByRole('button', { name: /Where/ });
const panel = () => screen.queryByRole('dialog', { name: 'New thing' });
const words = () => screen.getByLabelText<HTMLInputElement>('Words');

let said: string[] = [];
beforeEach(() => {
  said = [];
  vi.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { said.push(a.map(String).join(' ')); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe.each<Kind>(['computer', 'project', 'select'])('%s: add from the picker', (kind) => {
  it('nothing to pick: "New thing" is there, the form opens over the first one, and the made one is picked with the words kept', async () => {
    await mount(() => <Form kind={kind} />);
    await userEvent.type(words(), 'typed before');
    await userEvent.click(field());
    await userEvent.click(await screen.findByRole('button', { name: 'New thing' }));
    await waitFor(() => expect(panel()).not.toBeNull());
    expect(words().value).toBe('typed before');
    await userEvent.type(screen.getByLabelText('Thing name'), 'cedar');
    await userEvent.click(screen.getByRole('button', { name: 'Save thing' }));
    await waitFor(() => expect(panel()).toBeNull());
    expect(words().value).toBe('typed before');
    expect(field()).toHaveTextContent('cedar');
    // Two drawers at once are allowed only this way: the kit says nothing against it.
    expect(said.filter((x) => /drawer/i.test(x))).toEqual([]);
  }, 60000);

  it('by keyboard: the arrows reach the line, Enter opens the form, Escape closes only it, and the focus is back on the field', async () => {
    await mount(() => <Form kind={kind} start={[{ id: 'atlas', name: 'atlas' }]} />);
    await userEvent.type(words(), 'typed before');
    act(() => field().focus());
    await userEvent.keyboard('{Enter}');
    const line = await screen.findByRole('button', { name: 'New thing' });
    // The list takes the focus itself where it opens with a mouse; without one (as here) Tab goes to its first stop.
    if (!document.activeElement?.closest('input, [role="option"], [role="listbox"], [role="radio"]')) await userEvent.tab();
    for (let i = 0; i < 4 && document.activeElement !== line; i++) await userEvent.keyboard('{ArrowDown}');
    expect(line).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(panel()).not.toBeNull());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(panel()).toBeNull());
    expect(form()).toBeInTheDocument();
    expect(words().value).toBe('typed before');
    await waitFor(() => expect(field()).toHaveFocus());
  }, 60000);

  it('a login that may not make one sees no such line', async () => {
    await mount(() => <Form kind={kind} start={[{ id: 'atlas', name: 'atlas' }]} can={false} />);
    await userEvent.click(field());
    await screen.findByText('atlas');
    expect(screen.queryByRole('button', { name: 'New thing' })).toBeNull();
  }, 60000);
});

describe('leaving with the form on top', () => {
  it('Back closes the form on top and leaves the page and the first form alone', async () => {
    const router = await mount(() => <Form kind="computer" />);
    await userEvent.type(words(), 'typed before');
    await userEvent.click(field());
    await userEvent.click(await screen.findByRole('button', { name: 'New thing' }));
    await waitFor(() => expect(panel()).not.toBeNull());
    await act(async () => {
      const stepped = new Promise((r) => { window.addEventListener('popstate', r, { once: true }); });
      window.history.back();
      await stepped;
    });
    await waitFor(() => expect(panel()).toBeNull());
    await waitFor(() => expect(window.location.pathname).toBe('/form'));
    expect(router.state.location.pathname).toBe('/form');
    expect(words().value).toBe('typed before');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  }, 60000);

  it('words typed in the form on top are asked about before it closes, and only they', async () => {
    await mount(() => <Form kind="computer" />);
    await userEvent.type(words(), 'typed before');
    await userEvent.click(field());
    await userEvent.click(await screen.findByRole('button', { name: 'New thing' }));
    await userEvent.type(await screen.findByLabelText('Thing name'), 'ced');
    await userEvent.keyboard('{Escape}');
    // Asked, not gone.
    expect(panel()).not.toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>('Thing name').value).toBe('ced');
    expect(words().value).toBe('typed before');
  }, 60000);
});
