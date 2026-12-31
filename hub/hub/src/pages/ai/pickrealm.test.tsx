// Under All realms, a page about a computer in several realms asks which one, and the answers stand right there: a button for each
// realm the computer is in, none for another realm (it would leave the computer). One press shows that realm, by the shell's own
// switch. Where this sign-in cannot switch, the page's own words stand and nothing can be pressed.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import pickStrings from '@app/PickRealm.strings.en.json';
import { fixtureWorld } from '@core';
import { setRealm as coreSetRealm } from '@core/ctx';
import type { ShellData } from '@kit';
import page from './page';
import agentStrings from './agents/strings.en.json';
import todoStrings from './auto/todos/List.strings.en.json';
import wfStrings from './auto/workflows/strings.en.json';
import instructionStrings from './knowledge/instructions/strings.en.json';
import memoryStrings from './knowledge/memory/Memory.strings.en.json';
import skillStrings from './knowledge/skills/strings.en.json';
import { computerRealms } from './realmRules.testing';

const SLOW = { timeout: 5000 };
const ATLAS = fixtureWorld.computers[0]!.id;
const [FIRST, SECOND, OTHER] = fixtureWorld.realms as unknown as { id: string; name: string }[];
const SEVERAL = [computerRealms(ATLAS, [FIRST!.id, SECOND!.id])];
const shell = (setRealm?: (id: string) => void): ShellData => ({ realms: [], realmId: 'all', computers: [], ...(setRealm ? { setRealm } : {}) });

const PAGES = [
  { path: '/ai/agents', title: agentStrings['allRealms.title'], body: agentStrings['allRealms.body'] },
  { path: '/ai/auto/todos', title: todoStrings['allRealms.title'], body: todoStrings['allRealms.body'] },
  { path: '/ai/auto/workflows', title: wfStrings['wf.allRealms.title'], body: wfStrings['wf.allRealms.body'] },
  { path: '/ai/knowledge/instructions', title: instructionStrings['allRealms.title'], body: instructionStrings['allRealms.body'] },
  { path: '/ai/knowledge/memory', title: memoryStrings['allRealms.title'], body: memoryStrings['allRealms.body'] },
  { path: '/ai/knowledge/skills', title: skillStrings['allRealms.title'], body: skillStrings['allRealms.body'] },
];

beforeAll(async () => { await import('./view'); }, 120_000);

describe('a page with more than one box that needs a realm asks once', () => {
  it('Connections: GitHub accounts asks, MCP servers says "above"; one press fills both', async () => {
    const setRealm = vi.fn((id: string) => { act(() => coreSetRealm(id)); });
    await renderPage(page, { path: '/ai/connections', realm: 'all', rules: SEVERAL, shell: shell(setRealm) });
    const group = await screen.findByRole('group', { name: pickStrings.pick }, SLOW);
    expect(await screen.findByText(pickStrings.above, {}, SLOW)).toBeInTheDocument();
    expect(screen.getAllByRole('group', { name: pickStrings.pick })).toHaveLength(1);
    expect(group.compareDocumentPosition(screen.getByText(pickStrings.above)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(within(group).getByRole('button', { name: FIRST!.name }));
    await waitFor(() => expect(screen.queryByText(pickStrings.above)).toBeNull(), SLOW);
    expect(screen.queryByRole('group', { name: pickStrings.pick })).toBeNull();
  });

  it('Models & keys: the realms stand once', async () => {
    // This view's own example world names the computer's realms: `noRealm` is a computer in two of them with none chosen.
    await renderPage(page, { path: '/ai/models', state: 'noRealm', realm: 'all', rules: SEVERAL, shell: shell(vi.fn()) });
    await screen.findByRole('group', { name: pickStrings.pick }, { timeout: 15_000 });
    // The settings of Claude and of Google, both mounted under Accounts, only point to it.
    await waitFor(() => expect(screen.getAllByText(pickStrings.above)).toHaveLength(2), { timeout: 15_000 });
    expect(screen.getAllByRole('group', { name: pickStrings.pick })).toHaveLength(1);
  }, 40_000);
});

describe('the question which realm has its answers beside it', () => {
  for (const p of PAGES) {
    it(`${p.path}: a button for each realm of the computer; one press shows that realm and the question goes`, async () => {
      const setRealm = vi.fn((id: string) => { act(() => coreSetRealm(id)); });
      await renderPage(page, { path: p.path, realm: 'all', rules: SEVERAL, shell: shell(setRealm) });
      const group = await screen.findByRole('group', { name: pickStrings.pick }, SLOW);
      await waitFor(() => expect(within(group).getAllByRole('button').map((b) => b.textContent?.trim())).toEqual([FIRST!.name, SECOND!.name]), SLOW);
      expect(within(group).queryByRole('button', { name: OTHER!.name })).toBeNull();
      expect(screen.getByText(p.title)).toBeInTheDocument();
      expect(screen.getByText(pickStrings.body)).toBeInTheDocument();
      await userEvent.click(within(group).getByRole('button', { name: FIRST!.name }));
      expect(setRealm.mock.calls).toEqual([[FIRST!.id]]);
      await waitFor(() => expect(screen.queryByRole('group', { name: pickStrings.pick })).toBeNull(), SLOW);
    });

    it(`${p.path}: no switch in this sign-in: the page's own words, and nothing to press`, async () => {
      await renderPage(page, { path: p.path, realm: 'all', rules: SEVERAL, shell: shell() });
      expect(await screen.findByText(p.title, {}, SLOW)).toBeInTheDocument();
      expect(screen.getByText(p.body)).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: pickStrings.pick })).toBeNull();
    });
  }
});
