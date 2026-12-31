// ConnectWindow: in the page one line and one button, the step itself in the one window; how it opens, closes and what it says to whom.
// drawn: when the window opens and closes by itself, and what stands in the page meanwhile, exists only in a drawn tree
import { act, render, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Core from '@core';
import { bootFixtureCore, fixtureWorld, type Target } from '@core';
import { useState, type ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Drawer } from '../overlays/Drawer';
import { PlanWindow, RowWindow } from './ConnectWindow';
import plan from './PlanSignIn.strings.en.json';

type View = Record<string, unknown>;
const idle: View = { at: 'idle', doing: null, why: null, url: null, code: 'open', note: null, term: null, doneAt: null, path: null, version: null };
const jobs = vi.hoisted(() => ({ of: new Map<string, { view: Record<string, unknown>; tell: Set<() => void>; starts: number }>(), watching: 0 }));
// The step itself has its own tests; here only when it is drawn, whether it starts, and what it hands back.
vi.mock('./RowSetup', () => ({ RowSetup: ({ started, onReady }: { started: boolean; onReady: (spec: string) => void }) => <button type="button" onClick={() => onReady('openai/ready')}>{started ? 'the step, started' : 'the step'}</button> }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  // One object per provider, as the real one keeps them.
  const kept = new Map<string, unknown>();
  const planJob = (_at: unknown, member: string) => kept.get(member) ?? kept.set(member, made(member)).get(member);
  const made = (member: string) => {
    const j = () => jobs.of.get(member)!;
    return {
      view: () => j().view, subscribe: (f: () => void) => { j().tell.add(f); return () => j().tell.delete(f); }, watch: () => { jobs.watching += 1; return () => { jobs.watching -= 1; }; }, drawn: () => undefined, heard: () => undefined, reset: () => undefined,
      start: () => { j().starts += 1; }, send: async () => 'taken', check: async () => true, drop: () => undefined,
    };
  };
  return { ...real, plan: { ...real.plan, planJob } };
});

const atlas = fixtureWorld.computers[0]!;
const target = { project: { id: atlas.project_id }, container: { id: atlas.id, server_name: atlas.server_name } } as unknown as Target;
const at = { target, realm: 'global', computer: 'atlas' };
const set = (member: string, view: View) => act(() => { const j = jobs.of.get(member)!; j.view = { ...idle, ...view }; j.tell.forEach((f) => f()); });
const starts = (member: string) => jobs.of.get(member)!.starts;
const watching = () => jobs.watching;
const open = (name: string) => screen.findByRole('dialog', { name });
const gone = (name: string) => waitFor(() => expect(screen.queryByRole('dialog', { name })).toBeNull());

beforeEach(() => {
  bootFixtureCore({ rules: [] });
  jobs.of.clear();
  jobs.watching = 0;
  for (const m of ['claude', 'antigravity']) jobs.of.set(m, { view: { ...idle }, tell: new Set(), starts: 0 });
});

describe('PlanWindow', () => {
  it('the page has one line and one button; the press opens the window and starts there', async () => {
    render(<PlanWindow {...at} member="claude" titled />);
    expect(screen.getByText(plan['needs.claude'])).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(starts('claude')).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: plan['sign.claude'] }));
    await open('Connect Claude');
    expect(starts('claude')).toBe(1);
  });

  it('a sign-in that another place started opens nothing here', () => {
    render(<PlanWindow {...at} member="claude" titled />);
    set('claude', { at: 'link', url: 'https://claude.ai/oauth/authorize?x=1' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closed while the sign-in runs: the button leads back to it, and starts no second one', async () => {
    render(<PlanWindow {...at} member="claude" titled />);
    await userEvent.click(screen.getByRole('button', { name: plan['sign.claude'] }));
    set('claude', { at: 'link', url: 'https://claude.ai/oauth/authorize?x=1' });
    await userEvent.click(within(await open('Connect Claude')).getByRole('button', { name: 'Close' }));
    await gone('Connect Claude');
    await userEvent.click(screen.getByRole('button', { name: plan['sign.claude'] }));
    expect(within(await open('Connect Claude')).getByLabelText(plan['code.claude'])).toBeInTheDocument();
    expect(starts('claude')).toBe(1);
  });

  it('signed in: the window closes by itself, the page says so, and is told once', async () => {
    const ready = vi.fn();
    render(<PlanWindow {...at} member="claude" titled onReady={ready} />);
    await userEvent.click(screen.getByRole('button', { name: plan['sign.claude'] }));
    await open('Connect Claude');
    set('claude', { at: 'done', doneAt: 5 });
    await gone('Connect Claude');
    expect(screen.getByText(plan['done.claude'])).toBeInTheDocument();
    expect(ready).toHaveBeenCalledOnce();
  });

  it('two, one after the other, in the same place: each has its own window and its own end', async () => {
    const ends: string[] = [];
    function Place() {
      const [member, setMember] = useState<'claude' | 'antigravity'>('claude');
      const [isOpen, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => { setMember('claude'); setOpen(true); }}>first</button>
          <button type="button" onClick={() => { setMember('antigravity'); setOpen(true); }}>second</button>
          <PlanWindow {...at} member={member} isOpen={isOpen} onOpenChange={(on, connected) => { setOpen(on); if (!on) ends.push(`${member} ${connected}`); }} />
        </>
      );
    }
    render(<Place />);
    await userEvent.click(screen.getByRole('button', { name: 'first' }));
    await open('Connect Claude');
    set('claude', { at: 'done', doneAt: 5 });
    await gone('Connect Claude');
    await userEvent.click(screen.getByRole('button', { name: 'second' }));
    await open('Connect Gemini');
    set('antigravity', { at: 'done', doneAt: 5 });
    await gone('Connect Gemini');
    expect(ends).toEqual(['claude true', 'antigravity true']);
  });

  it('back to one that was finished before: it is not told a second time', async () => {
    const ready = vi.fn();
    const { rerender } = render(<PlanWindow {...at} member="claude" titled onReady={ready} />);
    set('claude', { at: 'done', doneAt: 5 });
    rerender(<PlanWindow {...at} member="antigravity" titled onReady={ready} />);
    set('antigravity', { at: 'done', doneAt: 6 });
    rerender(<PlanWindow {...at} member="claude" titled onReady={ready} />);
    expect(ready).toHaveBeenCalledTimes(2);
  });

  it('connected, the button is gone: the keyboard goes to the text box beside it', async () => {
    render(<div><textarea aria-label="Message" /><PlanWindow {...at} member="claude" titled /></div>);
    await userEvent.click(screen.getByRole('button', { name: plan['sign.claude'] }));
    await open('Connect Claude');
    set('claude', { at: 'done', doneAt: 5 });
    await gone('Connect Claude');
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Message' })).toHaveFocus());
  });

  it('only a drawn sign-in watches the job, so it can pause once the window is closed', async () => {
    render(<PlanWindow {...at} member="claude" titled />);
    expect(watching()).toBe(0);
    await userEvent.click(screen.getByRole('button', { name: plan['sign.claude'] }));
    const w = await open('Connect Claude');
    expect(watching()).toBe(1);
    await userEvent.click(within(w).getByRole('button', { name: 'Close' }));
    await gone('Connect Claude');
    expect(watching()).toBe(0);
  });

  it('over a form of its own, the window closes alone and the form keeps its words', async () => {
    render(<Drawer sign="ai" title="New Bot" resizeKey="new-bot" isOpen onOpenChange={() => undefined}><input aria-label="Name" defaultValue="Ledger" /><PlanWindow {...at} member="claude" titled /></Drawer>);
    await userEvent.click(await screen.findByRole('button', { name: plan['sign.claude'] }));
    await open('Connect Claude');
    await userEvent.keyboard('{Escape}');
    await gone('Connect Claude');
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Ledger');
  });
});

describe('RowWindow', () => {
  const row = { connect: { provider: 'openai', how: 'signin' }, spec: 'openai/gpt', catalogue: {}, target, computer: 'atlas', label: 'OpenAI' } as unknown as Omit<ComponentProps<typeof RowWindow>, 'onReady'>;

  it('one button; the press opens the window and starts the step, and the model to use comes back once it closes', async () => {
    const ready = vi.fn(), change = vi.fn();
    render(<RowWindow {...row} onReady={ready} onOpenChange={change} />);
    expect(screen.queryByText(/the step/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Connect OpenAI' }));
    await userEvent.click(within(await open('Connect OpenAI')).getByRole('button', { name: 'the step, started' }));
    await gone('Connect OpenAI');
    expect(ready).toHaveBeenCalledExactlyOnceWith('openai/ready');
    expect(change.mock.calls).toEqual([[true, false], [false, true]]);
  });

  it('closed without connecting: it says so, and hands nothing back', async () => {
    const ready = vi.fn(), change = vi.fn();
    render(<RowWindow {...row} onReady={ready} onOpenChange={change} />);
    await userEvent.click(screen.getByRole('button', { name: 'Connect OpenAI' }));
    await userEvent.click(within(await open('Connect OpenAI')).getByRole('button', { name: 'Close' }));
    await gone('Connect OpenAI');
    expect(change).toHaveBeenLastCalledWith(false, false);
    expect(ready).not.toHaveBeenCalled();
  });
});
