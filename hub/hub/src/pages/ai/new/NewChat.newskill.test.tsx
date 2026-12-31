// New chat: a skill from the "/" list, on real core (fixture transport) through the tab. "New skill" opens the Skills page's own
// form beside the message with the typed words as its name; saved, the message is "/name " and nothing was sent; closed, the list
// is there again with the draft as typed. A skill that is not trusted says what that means and is trusted right there; one that
// cannot be read is listed and opens. "Manage skills" leads to the page, which leads back to the message.
// drawn: the way there and back runs through the page's message, the panel over it and the router, so no logic test shows it
import { bootFixtureCore, chooseComputer, fixtureWorld, queryClient, type FixtureRequest, type FixtureRule } from '@core';
import type { ShellData } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab's routes, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import kc from '@kit/agent/Conversation.strings.en.json';
import fixtures from '../fixtures';
import AiTab from '../tab';
import calm from '../calm.strings.en.json';
import conv from '../parts/Conversation.strings.en.json';
import { skillRules, type SkillOpts } from '../knowledge/skills/fixtures';
import made from '../knowledge/skills/new.strings.en.json';
import list from '../knowledge/skills/strings.en.json';
import trust from '../knowledge/skills/trust.strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const REALM = fixtureWorld.realms[0]!.id;
const shell: ShellData = { realms: [], realmId: REALM, computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };
let sent: FixtureRequest[] = [];
const posts = (path: string) => sent.filter((r) => r.method !== 'GET' && r.path.endsWith(path));
const fill = (t: string, v: Record<string, string>) => t.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');

configure({ asyncUtilTimeout: 20000 });
// The panel is a chunk of its own: loaded before the first test, so no test waits for it.
beforeAll(async () => { await import('../knowledge/skills/Beside'); }, 60_000);
afterEach(() => { cleanup(); queryClient.clear(); });

async function open(o: SkillOpts = {}) {
  sent = [];
  const usual = (fixtures.default as { rules?: FixtureRule[] }).rules ?? [];
  bootFixtureCore({ realm: REALM, rules: [...skillRules({ ...o, onSend: (r) => sent.push(r) }), ...usual] });
  act(() => chooseComputer(atlas));
  const router = createRouter({ routeTree: createRootRoute({ component: AiTab }), history: createMemoryHistory({ initialEntries: ['/ai/new'] }) });
  await act(async () => {
    render(<ShellDataProvider value={shell}><main id="hub-main"><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></main></ShellDataProvider>);
    await router.load();
  });
  await waitFor(() => expect(box()).toBeTruthy());
  return router;
}
const box = () => screen.getByRole('textbox', { name: kc['agent.composer'], hidden: true }) as HTMLTextAreaElement;
const menu = () => screen.queryByRole('listbox', { name: kc['agent.slashList'], hidden: true });
const option = (name: string | RegExp) => within(menu()!).getByRole('option', { name, hidden: true });
async function type(v: string) {
  await userEvent.clear(box());
  await userEvent.type(box(), v);
}
const panel = (title: string) => screen.findByRole('dialog', { name: title });
const field = (name: string) => screen.getByRole('textbox', { name: new RegExp('^' + name) });
/** The instructions are the form's first question; the name and what it is for stand under them. */
const instructions = () => screen.getByRole('textbox', { name: calm['skill.what'] });
async function fillForm() {
  await userEvent.type(field(made.about), 'Check a release');
  await userEvent.type(instructions(), 'Run the tests.');
}
const save = () => userEvent.click(screen.getByRole('button', { name: made.save }));

describe('New skill, from the "/" list', () => {
  it('takes the typed words as the name, saves it in two calls and comes back with it in the message, not sent', async () => {
    await open();
    await type('/release-check');
    await waitFor(() => expect(option(fill(conv['slash.newNamed'], { name: 'release-check' }))).toHaveAttribute('aria-selected', 'true'));
    await userEvent.keyboard('{Enter}');
    await panel(made.title);
    expect(box().value, 'the message stays').toBe('/release-check');
    expect(field(made.name)).toHaveValue('release-check');
    await fillForm();
    await save();
    await waitFor(() => expect(box().value).toBe('/release-check '));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(posts('/skills').map((r) => r.body)).toEqual([{ name: 'release-check' }]);
    const write = posts('/skills/source');
    expect(write).toHaveLength(1);
    expect(write[0]!.body).toMatchObject({
      root_dir: '/home/ada/.hoody/skills', rel_dir: 'release-check', base_gen: 1,
      content: '---\nname: "release-check"\ndescription: "Check a release"\n---\n\nRun the tests.\n',
    });
    // The list knows it at once.
    await type('/release-c');
    await waitFor(() => expect(option(/^\/release-check/)).toBeTruthy());
  });

  it('closed with nothing written, the list is there again and the draft is as it was', async () => {
    await open();
    await type('/release-check');
    await waitFor(() => expect(menu()).not.toBeNull());
    await waitFor(() => expect(option(fill(conv['slash.newNamed'], { name: 'release-check' }))).toHaveAttribute('aria-selected', 'true'));
    await userEvent.keyboard('{Enter}');
    await panel(made.title);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(menu()).not.toBeNull());
    expect(box().value).toBe('/release-check');
  });

  it('a name that is taken says so and opens that skill, with the switch that was missing', async () => {
    await open();
    await type('/pdf-tools');
    await waitFor(() => expect(option(fill(conv['slash.newNamed'], { name: 'pdf-tools' }))).toHaveAttribute('aria-selected', 'true'));
    await userEvent.keyboard('{Enter}');
    await panel(made.title);
    expect(await screen.findByText(made.nameTaken)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: fill(made.openTaken, { name: 'pdf-tools' }) }));
    await panel('pdf-tools');
    const put = () => screen.getByRole('button', { name: made['look.put'] });
    expect(put()).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(screen.getByRole('switch', { name: list['use.switch'] }));
    await waitFor(() => expect(put()).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(put());
    await waitFor(() => expect(box().value).toBe('/pdf-tools '));
  });

  it('a lost answer to the first call is held: nothing is sent again, the words stay', async () => {
    await open({ create: 'lost' });
    await type('/release-check');
    await waitFor(() => expect(option(fill(conv['slash.newNamed'], { name: 'release-check' }))).toHaveAttribute('aria-selected', 'true'));
    await userEvent.keyboard('{Enter}');
    await panel(made.title);
    await fillForm();
    await save();
    expect(await screen.findByText(new RegExp(fill(made.heldMake, { name: 'release-check' }).slice(0, 30)))).toBeTruthy();
    expect(screen.queryByRole('button', { name: made.save })).toBeNull();
    expect(posts('/skills')).toHaveLength(1);
    expect(posts('/skills/source')).toHaveLength(0);
    expect(instructions()).toHaveValue('Run the tests.');
  });

  it('made without its text, the panel says so and the next press writes the text alone', async () => {
    let changed = true;
    await open({ write: () => (changed ? 'conflict' : undefined) });
    await type('/release-check');
    await waitFor(() => expect(option(fill(conv['slash.newNamed'], { name: 'release-check' }))).toHaveAttribute('aria-selected', 'true'));
    await userEvent.keyboard('{Enter}');
    await panel(made.title);
    await fillForm();
    await save();
    expect(await screen.findByText(made.changed)).toBeTruthy();
    changed = false;
    await userEvent.click(screen.getByRole('button', { name: made.saveText }));
    await waitFor(() => expect(box().value).toBe('/release-check '));
    expect(posts('/skills')).toHaveLength(1);
    expect(posts('/skills/source')).toHaveLength(2);
  });
});

describe('a skill that cannot simply be used', () => {
  it('not trusted: the row says what it means, and it is looked at and trusted right there', async () => {
    await open();
    await type('/deploy');
    await waitFor(() => expect(option(/^\/deploy-check/)).toBeTruthy());
    expect(option(/^\/deploy-check/).textContent).toContain(conv['slash.why.untrusted']);
    expect(option(/^\/deploy-check/).textContent).not.toContain('[');
    await userEvent.keyboard('{Enter}');
    await panel('deploy-check');
    expect(box().value).toBe('/deploy');
    await userEvent.click(screen.getByRole('button', { name: trust['grant.open'] }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: trust['grant.confirm'] }));
    await waitFor(() => expect(posts('/skills/trust')).toHaveLength(1));
    await userEvent.click(await screen.findByRole('button', { name: made['look.put'] }));
    await waitFor(() => expect(box().value).toBe('/deploy-check '));
  });

  it('one that cannot be read is listed, says so and opens', async () => {
    await open();
    await type('/bro');
    await waitFor(() => expect(option(/^\/broken/)).toBeTruthy());
    expect(option(/^\/broken/).textContent).toContain(conv['slash.why.broken']);
    fireEvent.click(option(/^\/broken/));
    await panel('broken');
    expect(screen.getByText(list['use.broken'])).toBeTruthy();
    expect(screen.getByRole('button', { name: made['look.put'] })).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('Manage skills', () => {
  it('leads to all skills and back to the message, with the draft still there', async () => {
    const router = await open();
    await type('/re');
    await waitFor(() => expect(option(conv['slash.manage'])).toBeTruthy());
    fireEvent.click(option(conv['slash.manage']));
    await waitFor(() => expect(router.state.location.pathname).toBe('/ai/knowledge/skills'));
    await userEvent.click(await screen.findByRole('button', { name: made.back }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/ai/new'));
    await waitFor(() => expect(box().value).toBe('/re'));
  });
});
