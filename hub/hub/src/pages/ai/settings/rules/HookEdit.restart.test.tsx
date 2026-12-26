// Vitest: the hook editor offers a restart when the agent is too old for a step. The restarted agent has forgotten the settings
// session; the editor stays open over the list with everything typed in it.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, computerLifecycleRoute, fixtureWorld, reply, resetRestarts, versionRoute } from '@core';
import type { ShellData } from '@kit';
import { afterEach, expect, it } from 'vitest';
import { links } from '../../links';
import page from '../../page';
import { hooksListFor, RULES_BLOCK } from './fixtures';
import editor from './HookEdit.strings.en.json';
import { rulesRoutes } from './routes';

const atlas = fixtureWorld.current;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] };
const SLOW = { timeout: 20_000 };
const CAPS = ['turn_idempotency', 'session_state', 'gate_envelope', 'computer_binding'];
afterEach(() => resetRestarts());

it('what was typed is still there after the restart, though the agent lost the settings session', async () => {
  const sent: string[] = [];
  const asked = new Set<string>();
  let down = false;
  let back = false;
  let first = '';
  const list = hooksListFor(undefined);
  const live = { ...list.live, hooks: [...list.live.hooks, { source: list.files[0]!.path, event: 'Stop', matcher: '', command: './check.sh', label: 'Check tests', when: ['+edit_file'] }] };
  await renderPage(page, { path: links.rules, shell, rules: [
    reply(computerLifecycleRoute, (r) => {
      sent.push(r.path);
      down = true;
      setTimeout(() => { down = false; back = true; }, 7_000);
      return answers.ok({ status: 'success', data: {} });
    }),
    reply(versionRoute, () => (down ? answers.pending5xx() : answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, session_protocol_version: 3, capabilities: [...CAPS, ...(back ? ['call_when'] : [])].map((name) => ({ name, supported: true, available: true })) }))),
    reply(rulesRoutes.get, answers.ok({ rules: RULES_BLOCK })),
    reply(rulesRoutes.list, (r) => {
      const sid = String(r.query.session_id ?? '');
      first ||= sid;
      if (back) asked.add(sid === first ? 'lost' : 'new');
      return back && sid === first ? answers.refused(404, 'not_found') : answers.ok({ ...list, live, rules: RULES_BLOCK });
    }),
  ] });
  const row = (await screen.findByText('Check tests', undefined, SLOW)).closest('tr')!;
  await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(editor['row.edit'].replace('…', '')) }));
  const form = await screen.findByRole('dialog');
  const command = within(form).getByRole('textbox', { name: new RegExp(editor['field.command']) });
  await userEvent.clear(command);
  await userEvent.type(command, './check2.sh');
  await userEvent.type(within(form).getByRole('textbox', { name: new RegExp(editor['field.description']) }), 'Runs the tests');
  await userEvent.click(within(form).getByRole('button', { name: editor['save.replace'] }));
  await userEvent.click(await screen.findByRole('button', { name: 'Restart atlas' }, SLOW));
  await userEvent.click(within(await screen.findByRole('alertdialog', { name: 'Restart atlas?' })).getByRole('button', { name: 'Restart' }));
  await waitFor(() => expect(sent).toHaveLength(1), SLOW);
  // The list was refused on the old session and answered on a new one.
  await waitFor(() => expect([...asked].sort()).toEqual(['lost', 'new']), { timeout: 30_000 });
  await new Promise((done) => { setTimeout(done, 1_000); });
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Back to the form' }));
  expect(await screen.findByDisplayValue('Runs the tests')).toBeVisible();
  expect(screen.getByDisplayValue('./check2.sh')).toBeVisible();
}, 90_000);
