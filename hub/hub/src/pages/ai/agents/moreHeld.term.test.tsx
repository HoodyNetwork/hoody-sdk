// AI › Agents in the terminal: a save of an agent's file settings whose answer is lost, then another agent, then back. A closed
// fold builds nothing here, so the rows cannot say that a save is kept: More settings opens by itself for it, and the line with
// Check again is on the page (the web's twin: AgentsView.filesettings.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
import { answers, bootFixtureCore, reply } from '../../../core';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../../term/prim/semantics';
import { agentRules } from '../autoFixtures';
import { sourceRoutes } from './sourceApi';
import { resetFileSettingAttempts } from './FileSettings';
import fs from './FileSettings.strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; resetFileSettingAttempts(); });
type Role = Parameters<typeof queryAllByRole>[1];
const named = (role: Role, has: string): SemNode[] => queryAllByRole(semanticsOf(s!.renderer as never), role).filter((n) => (n.name ?? '').includes(has));
async function find(role: Role, has: string): Promise<SemNode> {
  for (let i = 0; i < 30 && named(role, has).length === 0; i++) await s!.settle();
  const at = named(role, has)[0];
  expect(at, `${role} ${has}\n${s!.frame}`).toBeDefined();
  return at!;
}
async function press(role: Role, has: string): Promise<void> {
  act(await find(role, has), 'press');
  await s!.settle();
}
const flat = (): string => s!.frame.replace(/[│┃▌▐█▀▄░]/g, ' ').replace(/\s+/g, ' ');
const UNSURE = fs.unsure.slice(0, 28);

test('a save with no answer: back on the agent, More settings is open and says it, with Check again', async () => {
  let puts = 0;
  s = await renderPage({
    page: 'ai', path: '/ai/agents/my-app-support', cols: 160, rows: 90, settleMs: 5000,
    afterBoot: () => {
      bootFixtureCore({
        keepStorage: true,
        rules: [
          reply(sourceRoutes.get, answers.ok({ path: '/a/my-app-support.md', content: '---\nname: my-app-support\ntemperature: 0.4\n---\nYou help.\n', revision: 'r1' })),
          reply(sourceRoutes.put, () => { puts += 1; return answers.pending5xx(503); }),
          ...agentRules(),
        ],
      });
    },
  });
  await press('button', strings['more.open']);
  // The first row is Temperature.
  await press('button', fs.edit);
  act(await find('textbox', fs['temperature.field']), 'setValue', '0.9');
  await s.settle();
  await press('button', 'Save');
  for (let i = 0; i < 30 && !flat().includes(UNSURE); i++) await s.settle();
  expect(flat(), s.frame).toContain(UNSURE);
  expect(puts).toBe(1);

  // Back to the list, then another agent, whose settings are opened (the page remembers one open fold: now that one), then back.
  await press('button', 'Back to Agent roles');
  await press('row', 'reviewer');
  await press('button', strings['more.open']);
  await find('button', fs.edit);
  expect(flat(), s.frame).not.toContain(UNSURE);
  await press('button', 'Back to Agent roles');
  await press('row', 'my-app-support');
  await find('button', strings['more.open']);
  for (let i = 0; i < 30 && !flat().includes(UNSURE); i++) await s.settle();
  expect(flat(), s.frame).toContain(UNSURE);
  expect(named('button', 'Check again').length, s.frame).toBeGreaterThan(0);
  expect(puts).toBe(1);
  expect(s.failures).toEqual([]);
}, 180_000);
