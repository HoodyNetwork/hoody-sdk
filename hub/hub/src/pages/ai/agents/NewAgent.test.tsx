// New agent says what is being made and shows what goes in each box before anything is typed: an example in every field, the
// name's rule under it from the start, what "All tools" means one press away. Create sends the one call it always sent, and the
// agent it made is handed to the page, which opens it. On real core (fixture transport).
import { answers, bootFixtureCore, queryClient, reply, type FixtureRequest, type Target } from '@core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../routes';
import { agentCreateRoute } from './create';
import { NewAgent } from './NewAgent';
import { mount } from './routed';
import strings from './strings.en.json';

const T: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 's1' } };
const R = '0123456789abcdef01234567';
let sent: FixtureRequest[] = [];

async function show(taken: readonly string[] = []) {
  sent = [];
  bootFixtureCore({
    rules: [
      reply(routes.agents, () => answers.ok({ items: [] })),
      reply(agentCreateRoute, (r) => {
        sent.push(r);
        return answers.ok({ status: 'ok', path: `/home/ada/.hoody/agents/${(r.body as { name: string }).name}.md` });
      }),
    ],
  });
  const onCreated = vi.fn();
  const onClose = vi.fn();
  await mount(<NewAgent target={T} realm={R} taken={taken} onClose={onClose} onCreated={onCreated} onRefresh={vi.fn()} />);
  return { onCreated, onClose, dialog: await screen.findByRole('dialog', { name: strings['create.open'] }) };
}
afterEach(() => { cleanup(); queryClient.clear(); });

const field = (d: HTMLElement, key: 'create.name' | 'create.description' | 'create.instructions') => within(d).getByRole('textbox', { name: new RegExp(`^${strings[key]}`) });

describe('New agent', () => {
  it('says what it makes, with an example in every box and the rule of the name before any mistake', async () => {
    const { dialog } = await show();
    expect(within(dialog).getByText(strings['create.subtitle'])).toBeInTheDocument();
    expect(field(dialog, 'create.name')).toHaveAttribute('placeholder', strings['create.nameExample']);
    expect(field(dialog, 'create.description')).toHaveAttribute('placeholder', strings['create.descriptionExample']);
    expect(field(dialog, 'create.instructions')).toHaveAttribute('placeholder', strings['create.instructionsExample']);
    expect(within(dialog).getByText(strings['create.nameHelp'])).toBeInTheDocument();
    // The example is a name the rule takes.
    expect(strings['create.nameExample']).toMatch(/^[a-z0-9][a-z0-9_-]*$/);
    // Nothing is wrong yet: the button is off and the footer says the one thing that is missing.
    expect(within(dialog).queryByText(strings['create.nameRule'])).toBeNull();
    expect(within(dialog).getByText(strings['create.enterName'])).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: strings['create.submit'] })).toBeDisabled();
  });

  it('Tools stand as "All tools", with what that means in a tip', async () => {
    const { dialog } = await show();
    expect(within(dialog).getByText(strings['create.allTools'])).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: `About ${strings['create.tools']}` }));
    expect(await screen.findByText(strings['create.toolsHelp'])).toBeInTheDocument();
  });

  it('a name the rule refuses, and one that is taken, are said at the field', async () => {
    const { dialog } = await show(['reviewer']);
    await userEvent.type(field(dialog, 'create.name'), 'My Agent');
    expect(within(dialog).getAllByText(strings['create.nameRule']).length).toBeGreaterThan(0);
    await userEvent.clear(field(dialog, 'create.name'));
    await userEvent.type(field(dialog, 'create.name'), 'reviewer');
    expect(within(dialog).getAllByText(strings['create.nameTaken']).length).toBeGreaterThan(0);
    expect(sent).toEqual([]);
  });

  it('Create sends one call with what was typed and hands the made agent to the page', async () => {
    const { dialog, onCreated } = await show();
    await userEvent.type(field(dialog, 'create.name'), 'team-notes');
    await userEvent.type(field(dialog, 'create.description'), 'Sums up our notes');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['create.submit'] }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(onCreated).toHaveBeenCalledWith('team-notes');
    expect(sent.map((r) => r.body)).toEqual([{ name: 'team-notes', frontmatter: { description: 'Sums up our notes' }, system_prompt: '' }]);
  });
});
