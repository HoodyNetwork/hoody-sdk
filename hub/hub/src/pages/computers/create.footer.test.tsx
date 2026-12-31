// Get computer's footer around the moments the form cannot send from:
// - right after New project: while POST /projects is out, Get computer says the project is being made; while the list
//   does not hold the new project yet, it waits, with the reason as its description (focusable, Enter sends nothing). The
//   new project is the one the answer names by id, never a same-named one another owner shares, and it is the selection
//   in the very render the list first holds it. A read that answers without it ends the wait (pick a project); a failed
//   one shows with Try again;
// - a held create (it may have gone through): the held band speaks, never a draft reason or "Unsaved changes" beside it,
//   and closing asks nothing, on a phone (where the plate scrolls with the form) as wide.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import formStrings from '@kit/forms/forms.strings.en.json';
import ov from '@kit/overlays/strings.en.json';
import type * as Pick from '../../kit/pick';
import type * as Data from './data';
import type * as Runner from './parts/runner';
import { createdRead, held, projectSends } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const st = vi.hoisted(() => ({
  calls: [] as { project: string; body: Record<string, unknown> }[],
  empty: false,
  // A held computer create, shown to every runner of the lock: set() re-renders them (as core's store would).
  held: { v: undefined as Record<string, unknown> | undefined, n: 0, subs: new Set<() => void>() },
  // Presses Get computer from the layout effect of the first commit whose project list holds `name`: before any
  // passive effect of that commit runs.
  race: { name: '', go: '', armed: false, pressed: false, off: undefined as boolean | undefined },
}));
const setHeld = (v: Record<string, unknown> | undefined) => act(() => {
  st.held.v = v;
  st.held.n++;
  for (const f of st.held.subs) f();
});
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  return {
    ...real,
    useCreate: () => ({ ...real.useCreate(), mutateAsync: (v: { project: string; body: Record<string, unknown> }) => (st.calls.push(v), Promise.resolve({ outcome: 'done' as const })) }),
    useProjects: () => { const q = real.useProjects(); return st.empty ? { ...q, data: [] } : q; },
  };
});
vi.mock('./parts/runner', async (orig) => {
  const real = await orig<typeof Runner>();
  const React = await import('react');
  const subscribe = (f: () => void) => { st.held.subs.add(f); return () => { st.held.subs.delete(f); }; };
  const useRunner: typeof real.useRunner = (m, h) => {
    const r = real.useRunner(m, h);
    React.useSyncExternalStore(subscribe, () => st.held.n);
    if (h?.lock !== 'computer.create' || !st.held.v) return r;
    return { ...r, held: st.held.v, hold: 'h1', busy: false, outcome: undefined, check: () => Promise.resolve(false) } as unknown as ReturnType<typeof real.useRunner>;
  };
  return { ...real, useRunner };
});
// The web's project field (kit/pick), the one Get computer draws.
vi.mock('../../kit/pick', async (orig) => {
  const real = await orig<typeof Pick>();
  const React = await import('react');
  function ProjectPick(props: Parameters<typeof real.ProjectPick>[0]) {
    React.useLayoutEffect(() => {
      const r = st.race;
      if (!r.armed || r.pressed || !(props.projects ?? []).some((p) => p.name === r.name)) return;
      r.pressed = true;
      const go = [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent?.trim() === r.go) as HTMLButtonElement | undefined;
      r.off = go ? go.disabled || go.getAttribute('aria-disabled') === 'true' : undefined;
      go?.click();
    });
    return React.createElement(real.ProjectPick, props);
  }
  return { ...real, ProjectPick };
});
const mm = (pred: (q: string) => boolean) => vi.fn((q: string) => ({ matches: pred(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, onchange: null, dispatchEvent: () => false }));

const T = { timeout: 8000 };
const openCreate = async (state?: string) => {
  await renderPage(page, { path: '/computers', ...(state ? { state } : {}) });
  await userEvent.click((await screen.findAllByRole('button', { name: strings['action.get'] }, T))[0] as HTMLElement);
  return screen.findByRole('dialog', { name: strings['create.title'] }, T);
};
const offer = (d: HTMLElement) => within(d).findByRole('button', { name: new RegExp(`^(${strings['create.newProject']}|${strings['proj.new']})$`) }, T);
const projectButton = (d: HTMLElement) => within(d).getByRole('button', { name: new RegExp(`${strings['field.project']}$`) });
const goOf = (d: HTMLElement) => within(d).getByRole('button', { name: strings['create.go'] });
const footerOf = (d: HTMLElement) => { const f = d.querySelector('footer'); expect(f).not.toBeNull(); return f as HTMLElement; };
/** The words an element's aria-describedby points at. */
const described = (el: Element) => (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
const posts = () => projectSends.filter((x) => x.method === 'POST');
/** The id the fixture gives the first project made here (its POST answer and listAddsCreated). */
const E0 = `e${'0'.repeat(23)}`;
const settle = () => new Promise((r) => setTimeout(r, 200));

/** Opens Get a computer in `state` and makes a project named `name` (the POST is sent). */
async function makeProject(state: string, name = 'Night jobs') {
  const d = await openCreate(state);
  await waitFor(() => expect(within(d).queryByText(strings['create.waitProjects'])).toBeNull(), T);
  const before = projectButton(d).textContent ?? '';
  await userEvent.click(await offer(d));
  await userEvent.type(within(d).getByRole('textbox', { name: strings['newp.name'] }), name);
  await userEvent.click(within(d).getByRole('button', { name: strings['newp.make'] }));
  await waitFor(() => expect(posts()).toHaveLength(1));
  return { d, before };
}
/** Picks the project called `name` in the Project row's picker. */
async function pickProject(d: HTMLElement, name: string) {
  await userEvent.click(projectButton(d));
  await userEvent.click(within(await screen.findByRole('dialog', { name: strings['field.project'] }, T)).getByText(name));
}

beforeEach(() => {
  st.calls = [];
  st.held.v = undefined;
  st.empty = false;
  Object.assign(st.race, { name: '', go: '', armed: false, pressed: false, off: undefined });
  projectSends.length = 0;
  createdRead.fail = true;
  held.release();
});
afterEach(() => { held.release(); st.race.armed = false; vi.unstubAllGlobals(); });

describe('Get computer waits for a project made here', () => {
  it('while the list does not hold it, Get computer is off, focusable, with the reason as its description; Enter on it sends nothing; then it sends to the new one', async () => {
    const { d, before } = await makeProject('projectCreateListHeld');
    await waitFor(() => expect(held.waiting).toBeGreaterThan(0), T);
    await waitFor(() => expect(within(d).queryByRole('textbox', { name: strings['newp.name'] })).toBeNull(), T);
    // The list read is held: the picker still shows the project from before.
    expect(projectButton(d).textContent).toBe(before);
    const go = goOf(d);
    expect(isOff(go)).toBe(true);
    expect(footerOf(d)).toHaveTextContent(strings['create.waitProjects']);
    go.focus();
    expect(document.activeElement).toBe(go);
    expect(described(go)).toContain(strings['create.waitProjects']);
    await userEvent.keyboard('{Enter}');
    await userEvent.click(go);
    await settle();
    expect(st.calls).toEqual([]);
    // The list lands with the new project: it is picked, and Get computer sends to it.
    held.release();
    await waitFor(() => expect(projectButton(d)).toHaveTextContent('Night jobs'), T);
    await waitFor(() => expect(goOf(d)).toBeEnabled(), T);
    expect(goOf(d)).not.toHaveAttribute('aria-disabled', 'true');
    expect(footerOf(d)).not.toHaveTextContent(strings['create.waitProjects']);
    await userEvent.click(goOf(d));
    await waitFor(() => expect(st.calls).toHaveLength(1), T);
    expect(st.calls[0]!.project).toBe(E0);
  }, 40000);

  it('pressed in the very render the list first holds the new project, Get computer sends to the new project, never the one shown before', async () => {
    const { d } = await makeProject('projectCreateListHeld');
    await waitFor(() => expect(held.waiting).toBeGreaterThan(0), T);
    await waitFor(() => expect(within(d).queryByRole('textbox', { name: strings['newp.name'] })).toBeNull(), T);
    Object.assign(st.race, { name: 'Night jobs', go: strings['create.go'], armed: true });
    held.release();
    await waitFor(() => expect(st.race.pressed).toBe(true), T);
    await settle();
    // Sent from that render (the drawer then closes), or not sent at all: never to another project.
    expect(st.calls.map((c) => c.project).filter((p) => p !== E0)).toEqual([]);
    if (st.calls.length === 0) {
      await waitFor(() => expect(projectButton(d)).toHaveTextContent('Night jobs'), T);
      await userEvent.click(goOf(d));
    }
    await waitFor(() => expect(st.calls).toHaveLength(1), T);
    expect(st.calls[0]!.project).toBe(E0);
  }, 40000);

  it('another owner shares a project of the same name, listed first: the one the answer names (its id) is picked and sent to', async () => {
    const { d } = await makeProject('projectCreateTwin');
    await waitFor(() => expect(held.waiting).toBeGreaterThan(0), T);
    held.release();
    await waitFor(() => expect(projectButton(d)).toHaveTextContent('Night jobs'), T);
    await waitFor(() => expect(goOf(d)).toBeEnabled(), T);
    await userEvent.click(goOf(d));
    await waitFor(() => expect(st.calls).toHaveLength(1), T);
    expect(st.calls[0]!.project).toBe(E0);
  }, 40000);

  it('a read that answers without the new project ends the wait: the row asks for a pick, and the project shown before can be picked again', async () => {
    const { d, before } = await makeProject('projectCreateUnlisted');
    await waitFor(() => expect(within(d).getByText(strings['create.error.projectGone'])).toBeInTheDocument(), T);
    expect(footerOf(d)).not.toHaveTextContent(strings['create.waitProjects']);
    expect(isOff(goOf(d))).toBe(true);
    const shown = (await import('@core')).fixtureWorld.projects.map((p) => p.name).find((x) => before.includes(x))!;
    await pickProject(d, shown);
    await waitFor(() => expect(goOf(d)).toBeEnabled(), T);
    await userEvent.click(goOf(d));
    await waitFor(() => expect(st.calls).toHaveLength(1), T);
    const id = (await import('@core')).fixtureWorld.projects.find((p) => p.name === shown)!.id;
    expect(st.calls[0]!.project).toBe(id);
  }, 40000);

  it('a failed read over the cached rows shows the failure with Try again, never "reading"; Try again reads it and picks the new project', async () => {
    const { d } = await makeProject('projectCreateReadFails');
    const retry = await within(d).findByRole('button', { name: kitStrings['action.retry'] }, T);
    await waitFor(() => expect(footerOf(d)).toHaveTextContent(strings['create.sum.projectsUnread']), T);
    expect(footerOf(d)).not.toHaveTextContent(strings['create.waitProjects']);
    expect(isOff(goOf(d))).toBe(true);
    expect(described(goOf(d))).toContain(strings['create.sum.projectsUnread']);
    createdRead.fail = false;
    await userEvent.click(retry);
    await waitFor(() => expect(projectButton(d)).toHaveTextContent('Night jobs'), T);
    await waitFor(() => expect(goOf(d)).toBeEnabled(), T);
    await userEvent.click(goOf(d));
    await waitFor(() => expect(st.calls).toHaveLength(1), T);
    expect(st.calls[0]!.project).toBe(E0);
  }, 40000);

  it('while POST /projects is out, Get computer says the project is being made; then that the list is read; then it sends to the new one', async () => {
    const { d } = await makeProject('projectCreatePostHeld');
    await waitFor(() => expect(held.waiting).toBeGreaterThan(0), T);
    await waitFor(() => expect(footerOf(d)).toHaveTextContent(strings['create.makingProject']), T);
    expect(footerOf(d)).not.toHaveTextContent(formStrings['form.unsaved']);
    const go = goOf(d);
    expect(isOff(go)).toBe(true);
    expect(described(go)).toContain(strings['create.makingProject']);
    go.focus();
    await userEvent.keyboard('{Enter}');
    await settle();
    expect(st.calls).toEqual([]);
    // The answer comes back: the list read for it is held next.
    held.release();
    await waitFor(() => expect(footerOf(d)).toHaveTextContent(strings['create.waitProjects']), T);
    expect(footerOf(d)).not.toHaveTextContent(strings['create.makingProject']);
    await waitFor(() => expect(held.waiting).toBeGreaterThan(0), T);
    held.release();
    await waitFor(() => expect(projectButton(d)).toHaveTextContent('Night jobs'), T);
    await waitFor(() => expect(goOf(d)).toBeEnabled(), T);
    await userEvent.click(goOf(d));
    await waitFor(() => expect(st.calls).toHaveLength(1), T);
    expect(st.calls[0]!.project).toBe(E0);
  }, 40000);
});

describe('a held create: no draft reason, no unsaved changes', () => {
  for (const [name, pred] of [['phone', (q: string) => /width\s*<\s*600px/.test(q)], ['wide', () => false]] as const) {
    it(`no project listed, ${name}: once the create is held, the footer says nothing of what is missing`, async () => {
      st.empty = true;
      vi.stubGlobal('matchMedia', mm(pred));
      const d = await openCreate();
      // The servers and projects are in: the form says what is missing (the plate, and on a phone the footer too).
      await waitFor(() => expect(d.textContent).toContain(strings['create.needProject']), T);
      expect(d.textContent).not.toContain(strings['create.waitServers']);
      await setHeld({ project: 'p1', name: 'birch' });
      await within(d).findByRole('button', { name: strings['held.check'] }, T);
      const footer = footerOf(d);
      expect(within(d).queryByRole('button', { name: strings['create.go'] })).toBeNull();
      for (const words of [strings['create.needProject'], strings['create.waitServers'], formStrings['form.unsaved']]) {
        expect(footer).not.toHaveTextContent(words);
      }
    }, 40000);
  }

  it('an edited form whose create is then held: no "Unsaved changes", and closing asks nothing', async () => {
    const d = await openCreate();
    const field = within(d).getByRole('textbox', { name: strings['field.name'] }) as HTMLInputElement;
    await userEvent.clear(field);
    await userEvent.type(field, 'typed-name');
    await waitFor(() => expect(footerOf(d)).toHaveTextContent(formStrings['form.unsaved']), T);
    await setHeld({ project: 'p1', name: 'typed-name' });
    await within(d).findByRole('button', { name: strings['held.check'] }, T);
    expect(footerOf(d)).not.toHaveTextContent(formStrings['form.unsaved']);
    await userEvent.click(within(footerOf(d)).getByRole('button', { name: new RegExp(`^(${formStrings['form.cancel']}|${formStrings['form.close']})$`) }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['create.title'] })).toBeNull(), T);
    expect(screen.queryByText(ov['discardAsk'])).toBeNull();
  }, 40000);

  it('New project open with a typed name when the create is held: no "make or cancel the new project first", and closing asks nothing', async () => {
    const d = await openCreate();
    await userEvent.click(await offer(d));
    await userEvent.type(within(d).getByRole('textbox', { name: strings['newp.name'] }), 'Half typed');
    await waitFor(() => expect(footerOf(d)).toHaveTextContent(strings['create.newProjectOpen']), T);
    await setHeld({ project: 'p1', name: 'birch' });
    await within(d).findByRole('button', { name: strings['held.check'] }, T);
    expect(footerOf(d)).not.toHaveTextContent(strings['create.newProjectOpen']);
    expect(footerOf(d)).not.toHaveTextContent(formStrings['form.unsaved']);
    expect(within(d).queryByRole('button', { name: strings['create.go'] })).toBeNull();
    await userEvent.click(within(footerOf(d)).getByRole('button', { name: new RegExp(`^(${formStrings['form.cancel']}|${formStrings['form.close']})$`) }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['create.title'] })).toBeNull(), T);
    expect(screen.queryByText(ov['discardAsk'])).toBeNull();
  }, 40000);
});
