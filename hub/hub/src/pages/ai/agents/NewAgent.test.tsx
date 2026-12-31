// New role keeps everything it needs open: a start to pick, the name, what it should do and when to use it; the model and the tools are
// one row each. An example fills the fields and can be changed; the button pressed too early goes to the field that is missing. Create
// sends the one call it always sent, and the role it made is handed to the page, which opens it. On real core (fixture transport).
import { answers, bootFixtureCore, queryClient, reply, type FixtureRequest, type Target } from '@core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../routes';
import { agentCreateRoute } from './create';
import { toolsRoutes } from './toolsApi';
import { NewAgent } from './NewAgent';
import { asName, freeName } from './roleStarts';
import { mount } from './routed';
import { interpolate } from '@kit';
// eslint-disable-next-line no-restricted-imports -- provide the computer list in the test
import { ShellDataProvider } from '@shell/context';
import calm from '../calm.strings.en.json';
import strings from './strings.en.json';
import names from './toolNames.strings.en.json';

const T: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 's1' } };
const R = '0123456789abcdef01234567';
let sent: FixtureRequest[] = [];

const HAS = ['read_file', 'write_file', 'edit_file', 'bash', 'grep', 'glob_files'];
async function show(taken: readonly string[] = []) {
  sent = [];
  bootFixtureCore({
    rules: [
      reply(routes.agents, () => answers.ok({ items: [] })),
      reply(toolsRoutes.catalogue, () => answers.ok({ items: HAS.map((name) => ({ name, description: '', read_only: !/write|edit|bash/.test(name) })), meta: { total: HAS.length } })),
      reply(agentCreateRoute, (r) => {
        sent.push(r);
        return answers.ok({ status: 'ok', path: `/home/ada/.hoody/agents/${(r.body as { name: string }).name}.md` });
      }),
    ],
  });
  const onCreated = vi.fn();
  const onClose = vi.fn();
  await mount(<ShellDataProvider value={{ realms: [], realmId: R, computers: [{ id: T.container.id, name: 'atlas' }] }}>
    <NewAgent target={T} realm={R} taken={taken} onClose={onClose} onCreated={onCreated} onRefresh={vi.fn()} />
  </ShellDataProvider>);
  return { onCreated, onClose, dialog: await screen.findByRole('dialog', { name: strings['create.open'] }) };
}
afterEach(() => { cleanup(); queryClient.clear(); });

const field = (d: HTMLElement, label: string) => within(d).getByRole('textbox', { name: (n) => n.startsWith(label) });
const start = (d: HTMLElement, id: 'none' | 'notes' | 'review' | 'bugs') => within(d).getByRole('radio', { name: strings[`create.start.${id}`] });
const submit = (d: HTMLElement) => within(d).getByRole('button', { name: strings['create.submit'] });
const NAME = strings['create.name'], WHAT = calm.what, WHEN = calm.when;

describe('New role', () => {
  it('shows its fields open, each with an example, and says what is still missing', async () => {
    const { dialog } = await show();
    expect(within(dialog).getAllByRole('textbox')).toEqual([field(dialog, NAME), field(dialog, WHAT), field(dialog, WHEN)]);
    expect(dialog).toHaveTextContent(interpolate(strings['create.subtitleOn'], { computer: 'atlas' }));
    expect(start(dialog, 'none')).toBeChecked();
    expect(field(dialog, NAME)).toHaveAttribute('placeholder', strings['create.nameExample']);
    expect(strings['create.nameExample']).toMatch(/^[a-z0-9][a-z0-9_-]*$/);
    expect(within(dialog).getByText(strings['create.nameHelp'])).toBeInTheDocument();
    expect(field(dialog, WHAT)).toHaveAttribute('placeholder', strings['create.instructionsExample']);
    expect(field(dialog, WHEN)).toHaveAttribute('placeholder', strings['create.descriptionExample']);
    expect(within(dialog).getByText(strings['ov.modelInherits'])).toBeInTheDocument();
    expect(within(dialog).getByText(calm.needWhat)).toBeInTheDocument();
    expect(within(dialog).queryByText(calm.none)).toBeNull();
  });

  it('pressed too early, the button goes to the field that is missing and sends nothing', async () => {
    const { dialog } = await show();
    await userEvent.type(field(dialog, NAME), 'team-notes');
    await userEvent.click(submit(dialog));
    expect(field(dialog, WHAT)).toHaveFocus();
    await userEvent.type(field(dialog, WHAT), 'a b c');
    await userEvent.clear(field(dialog, NAME));
    await userEvent.click(submit(dialog));
    expect(field(dialog, NAME)).toHaveFocus();
    expect(sent).toEqual([]);
  });

  it('an example fills everything and is sent as it stands', async () => {
    const { dialog, onCreated } = await show(['bug-finder']);
    await userEvent.click(start(dialog, 'bugs'));
    expect(field(dialog, NAME)).toHaveValue('bug-finder-2');
    expect(field(dialog, WHAT)).toHaveValue(strings['create.start.bugs.what']);
    await userEvent.click(submit(dialog));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('bug-finder-2'));
    expect(sent.map((r) => r.body)).toEqual([{ name: 'bug-finder-2', frontmatter: { description: strings['create.start.bugs.when'] }, system_prompt: strings['create.start.bugs.what'] }]);
  });

  it('the reviewer that changes nothing starts with reading and searching only, of the tools this computer has', async () => {
    const { dialog, onCreated } = await show();
    await userEvent.click(start(dialog, 'review'));
    const ticked = async () => (await within(dialog).findAllByRole('checkbox')).filter((x) => (x as HTMLInputElement).checked).length;
    expect(await ticked()).toBe(3);
    expect(within(dialog).getAllByRole('checkbox')).toHaveLength(HAS.length);
    await userEvent.click(submit(dialog));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('code-reviewer'));
    expect((sent[0]!.body as { frontmatter: { tools: string[] } }).frontmatter.tools).toEqual(['read_file', 'grep', 'glob_files']);
  });

  it('the tools changed under one start stay with it, and change no other', async () => {
    const { dialog } = await show();
    await userEvent.click(start(dialog, 'review'));
    await userEvent.click(await within(dialog).findByRole('checkbox', { name: names['name.bash'] }));
    await userEvent.click(start(dialog, 'bugs'));
    expect(within(dialog).queryByRole('checkbox')).toBeNull();
    await userEvent.click(start(dialog, 'review'));
    expect(await within(dialog).findByRole('checkbox', { name: names['name.bash'] })).toBeChecked();
  });

  it('what was typed under one start is still there after a look at another', async () => {
    const { dialog } = await show();
    await userEvent.type(field(dialog, WHAT), 'My own words');
    await userEvent.click(start(dialog, 'bugs'));
    expect(field(dialog, WHAT)).toHaveValue(strings['create.start.bugs.what']);
    await userEvent.click(start(dialog, 'none'));
    expect(field(dialog, WHAT)).toHaveValue('My own words');
  });

  it('a name is written as it may be, and one the rule refuses or that is taken is said at the field', async () => {
    const { dialog } = await show(['reviewer']);
    await userEvent.type(field(dialog, NAME), 'My Agent');
    expect(field(dialog, NAME)).toHaveValue('my-agent');
    await userEvent.type(field(dialog, NAME), '!');
    expect(within(dialog).getAllByText(strings['create.nameRule']).length).toBeGreaterThan(0);
    await userEvent.clear(field(dialog, NAME));
    await userEvent.type(field(dialog, NAME), 'reviewer');
    expect(within(dialog).getAllByText(strings['create.nameTaken']).length).toBeGreaterThan(0);
    expect(sent).toEqual([]);
  });

  it('left without a name it takes one from what was asked, shown in the field before anything is sent, never one in use', async () => {
    const { dialog, onCreated } = await show(['read-what-changed']);
    await userEvent.type(field(dialog, WHAT), 'Read what changed');
    expect(field(dialog, NAME)).toHaveAttribute('placeholder', 'read-what-changed-2');
    await userEvent.click(submit(dialog));
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(sent.map((r) => r.body)).toEqual([{ name: 'read-what-changed-2', frontmatter: {}, system_prompt: 'Read what changed' }]);
  });

  it('Create sends one call with what was typed and hands the made role to the page', async () => {
    const { dialog, onCreated } = await show();
    await userEvent.type(field(dialog, NAME), 'team-notes');
    await userEvent.type(field(dialog, WHAT), 'Sum up our notes.');
    await userEvent.type(field(dialog, WHEN), 'Sums up our notes');
    await userEvent.click(submit(dialog));
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(onCreated).toHaveBeenCalledWith('team-notes');
    expect(sent.map((r) => r.body)).toEqual([{ name: 'team-notes', frontmatter: { description: 'Sums up our notes' }, system_prompt: 'Sum up our notes.' }]);
  });

  it('all tools to begin with; "Choose tools" with none ticked is not sent', async () => {
    const { dialog } = await show();
    expect(within(dialog).getByText(strings['create.toolsAllHelp'])).toBeInTheDocument();
    await userEvent.type(field(dialog, WHAT), 'Read what changed');
    await userEvent.click(within(dialog).getByText(strings['create.chooseTools']));
    expect(within(dialog).getByText(strings['create.toolsSomeHelp'])).toBeInTheDocument();
    expect(within(dialog).getByText(strings['create.toolsNone'])).toBeInTheDocument();
    await userEvent.click(submit(dialog));
    expect(sent).toEqual([]);
  });

  it('the names it brings are free and follow the rule', () => {
    expect(freeName('bug-finder', ['bug-finder', 'bug-finder-2'])).toBe('bug-finder-3');
    expect(asName('Release  Notes')).toBe('release-notes');
  });
});
