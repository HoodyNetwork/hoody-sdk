// Vitest: "Use with your agent" on a page about a computer. It always stands there, unless a finished read of this visit said
// that the account has no computer in any realm. It never goes while the person looks at the page: the next page leaves it
// out. While the list is read it stays as it was drawn last, and a computer the Hub or the page knows always brings it.
// drawn: whether the button goes or stays while the page stands is only known from one drawing to the next
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { AgentHint } from './AgentHint';
import hint from './AgentHint.strings.en.json';
import { AGENT_HINT_REACH, type AgentHintFacts, type AgentHintPage } from './agentHints';

const session = vi.hoisted(() => ({ own: true }));
vi.mock('@core', async (orig) => ({ ...(await orig<typeof Core>()), useCan: () => session.own }));

const NONE: Partial<ShellData> = {};
const ONE: Partial<ShellData> = { computers: [{ id: 'c1', name: 'atlas' }] };
const NOWHERE: AgentHintFacts = { realm: null, computer: null };
const pages = (reach: string) => (Object.keys(AGENT_HINT_REACH) as AgentHintPage[]).filter((p) => AGENT_HINT_REACH[p] === reach);
const view = (d: Partial<ShellData>, page: AgentHintPage, facts: AgentHintFacts) => (
  <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], ...d }}><AgentHint page={page} facts={facts} /></ShellDataProvider>
);
const button = () => screen.queryByRole('button', { name: hint['hint.label'] });
/** A page opened with this shell; `then` is the same page with a later one. */
function open(d: Partial<ShellData>, page: AgentHintPage = 'programs', facts = NOWHERE) {
  const r = render(view(d, page, facts));
  return { then: (next: Partial<ShellData>, f = facts) => r.rerender(view(next, page, f)), leave: r.unmount };
}
const offered = (d: Partial<ShellData>, page?: AgentHintPage, facts?: AgentHintFacts) => {
  const p = open(d, page, facts);
  const there = button() !== null;
  p.leave();
  return there;
};

// Every test starts in an account whose computer is known.
beforeEach(() => { session.own = true; offered(ONE); });
afterEach(() => { session.own = true; });

describe('an account without a computer', () => {
  it('every page about a computer leaves it out, a page about the account keeps it', () => {
    expect(pages('computer')).toEqual(expect.arrayContaining(['notes', 'programs', 'vms', 'files', 'schedules', 'logs', 'tunnels', 'scripts', 'bots']));
    for (const page of pages('computer')) expect(offered(NONE, page), page).toBe(false);
    const others = (Object.keys(AGENT_HINT_REACH) as AgentHintPage[]).filter((p) => AGENT_HINT_REACH[p] !== 'computer');
    expect(others.length).toBeGreaterThan(0);
    for (const page of others) expect(offered(NONE, page), page).toBe(true);
  });

  it('never under the person\'s eyes: read while the page stands, it goes with the next page only', () => {
    const page = open({ computersRead: 'loading' });
    expect(button()).toBeInTheDocument();
    page.then(NONE);
    expect(button()).toBeInTheDocument();
    page.leave();
    expect(offered(NONE, 'logs')).toBe(false);
  });

  it('an open drawer stays open', () => {
    const page = open({ computersRead: 'loading' });
    fireEvent.click(button()!);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    page.then(NONE);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('while the list is read, or was not read', () => {
  it.each(['loading', 'unknown'] as const)('%s: as it was drawn last, there or not', (computersRead) => {
    expect(offered({ computersRead })).toBe(true);
    const page = open(NONE);
    page.then({ computersRead });
    expect(button()).toBeNull();
    page.leave();
    expect(offered({ computersRead }, 'logs')).toBe(false);
    offered(ONE);
    expect(offered({ computersRead }, 'logs')).toBe(true);
  });
});

describe('a known computer always wins', () => {
  it('one the list names, one the top bar shows, one the page itself names', () => {
    expect(offered(ONE)).toBe(true);
    expect(offered({ computerId: 'c1' })).toBe(true);
    expect(offered(NONE, 'programs', { realm: null, computer: { computer: { name: 'atlas' }, realm: null } as unknown as AgentHintFacts['computer'] })).toBe(true);
  });

  it('one that comes while the page stands brings it', () => {
    const page = open(NONE);
    expect(button()).toBeNull();
    page.then(ONE);
    expect(button()).toBeInTheDocument();
  });
});

describe('what says nothing of the whole account', () => {
  it.each<[string, Partial<ShellData>, boolean]>([
    ['one empty realm', { realmId: 'r1' }, true],
    ['a session that sees only a part of the account', NONE, false],
  ])('%s: it stays', (_, d, own) => {
    session.own = own;
    expect(offered(d)).toBe(true);
  });

  it('a page drawn without a shell', () => {
    render(<AgentHint page="programs" facts={NOWHERE} />);
    expect(button()).toBeInTheDocument();
  });
});
