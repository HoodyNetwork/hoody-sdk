// New chat: a skill from a pasted link, on real core (fixture transport) through the tab. A link after the "/", as a new skill's name
// or in the link's own field leads to the same panel: the skill is read whole first, nothing is installed without "Add skill", then
// it is turned on (never trusted) and stands in the message. A link nothing can be got from says what to do.
// drawn: the way there and back runs through the page's message, the panel over it and the router, so no logic test shows it
import { bootFixtureCore, chooseComputer, fixtureWorld, queryClient, type FixtureRequest, type FixtureRule } from '@core';
import type { ShellData } from '@kit';
import kitStates from '@kit/states/strings.en.json';
// eslint-disable-next-line no-restricted-imports -- the shell's data provider, a test harness for the computer name, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- a router harness for the tab's routes, not page code
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { onlineManager, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import kc from '@kit/agent/Conversation.strings.en.json';
import { Toaster } from '@kit';
import fixtures from '../fixtures';
import AiTab from '../tab';
import calm from '../calm.strings.en.json';
import conv from '../parts/Conversation.strings.en.json';
import add from '../knowledge/skills/add.strings.en.json';
import { forgetPresses } from '../knowledge/skills/data';
import { skillRules, skillSeed, type SkillOpts } from '../knowledge/skills/fixtures';
import s from '../knowledge/skills/link.strings.en.json';
import made from '../knowledge/skills/new.strings.en.json';
import list from '../knowledge/skills/strings.en.json';

const atlas = fixtureWorld.computers[0]!;
const REALM = fixtureWorld.realms[0]!.id;
const shell: ShellData = { realms: [], realmId: REALM, computers: [{ id: atlas.id, name: 'atlas', running: true }] as ShellData['computers'] };
const FOLDER = 'https://github.com/atlas/skills/tree/main/skills/changelog';
let sent: FixtureRequest[] = [];
const posts = () => sent.filter((r) => r.method !== 'GET');
const previews = () => sent.filter((r) => r.path.endsWith('/skills/hub/preview'));
const fill = (t: string, v: Record<string, string>) => t.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');

configure({ asyncUtilTimeout: 20000 });
beforeAll(async () => { await import('../knowledge/skills/Beside'); }, 60_000);
afterEach(() => { act(() => onlineManager.setOnline(true)); cleanup(); forgetPresses(); queryClient.clear(); });

async function open(o: SkillOpts = {}, path = '/ai/new') {
  sent = [];
  const usual = (fixtures.default as { rules?: FixtureRule[] }).rules ?? [];
  bootFixtureCore({ realm: REALM, rules: [...skillRules({ ...o, onSend: (r) => sent.push(r) }), ...usual] });
  act(() => chooseComputer(atlas));
  // The windows of Knowledge stand in the address (?win=), so the page needs its own route.
  const root = createRootRoute();
  const tab = createRoute({ getParentRoute: () => root, path: '/ai/$', component: AiTab });
  const router = createRouter({ routeTree: root.addChildren([tab]), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<ShellDataProvider value={shell}><main id="hub-main"><QueryClientProvider client={queryClient}><RouterProvider router={router} /><Toaster /></QueryClientProvider></main></ShellDataProvider>);
    await router.load();
  });
  return router;
}
const box = () => screen.getByRole('textbox', { name: kc['agent.composer'], hidden: true }) as HTMLTextAreaElement;
const menu = () => screen.queryByRole('listbox', { name: kc['agent.slashList'], hidden: true });
/** Pastes the link after a "/" and takes the one thing the list offers. */
async function paste(link: string) {
  await waitFor(() => expect(box()).toBeTruthy());
  await userEvent.click(box());
  await userEvent.type(box(), '/');
  await userEvent.paste(link);
  await waitFor(() => expect(within(menu()!).getAllByRole('option', { hidden: true }).map((o) => o.textContent)).toEqual([conv['slash.link']]));
  await userEvent.keyboard('{Enter}');
  return panel();
}
const panel = () => screen.findByRole('dialog', { name: s.title });
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('a link after the "/"', () => {
  it('shows the skill whole, adds nothing before the press, then puts it into the message, on and not trusted', async () => {
    await open();
    const d = await paste(FOLDER);
    expect(await within(d).findByText(/Write a changelog entry from the merged changes\./)).toBeInTheDocument();
    expect(previews().map((r) => r.query)).toEqual([{ provider: 'skills.sh', source: 'atlas/skills', skill_id: 'changelog' }]);
    expect(within(d).getByText('template.md')).toBeInTheDocument();
    // Who published it, and beside that the computer it would be added to: here both are called atlas.
    expect(within(d).getByText(list['hub.filter.publisher'], { selector: 'dt' }).nextElementSibling).toHaveTextContent(/^atlas$/);
    expect(within(d).getAllByText('atlas').filter((x) => !x.closest('dl'))).toHaveLength(1);
    expect(within(d).getByText(s.help)).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
    expect(box().value).toBe('/' + FOLDER);
    await press(s.add);
    await waitFor(() => expect(box().value).toBe('/changelog '));
    expect(screen.queryByRole('dialog', { name: s.title })).toBeNull();
    expect(posts().map((r) => [r.path, r.body])).toEqual([
      ['/skills/hub/install', { package_digest: 'sha256:0000fixture0000changelog', overwrite: false }],
      ['/skills/toggle', { name: 'changelog', disabled: false }],
    ]);
    // Said beside it, with the way to trust it; the message stays as it is.
    expect(await screen.findByText(fill(conv['slash.added'], { name: 'changelog' }))).toBeInTheDocument();
    await userEvent.type(box(), 'for 2.4');
    await press(conv['slash.addedReview']);
    const look = await screen.findByRole('dialog', { name: 'changelog' });
    expect(within(look).getAllByText(list['trust.untrusted']).length).toBeGreaterThan(0);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(box().value).toBe('/changelog for 2.4');
  }, 60_000);

  it('closed without adding, the link is in the message as pasted and the list offers it again', async () => {
    await open();
    const d = await paste(FOLDER);
    await within(d).findByText('template.md');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(box().value).toBe('/' + FOLDER);
    await waitFor(() => expect(menu()).not.toBeNull());
    expect(posts()).toHaveLength(0);
  }, 60_000);

  it('a repository with several skills shows them to pick from; one alone is shown at once', async () => {
    await open();
    const d = await paste('https://github.com/atlas/skills');
    expect(await within(d).findByText(fill(s.pick, { source: 'atlas/skills' }))).toBeInTheDocument();
    await userEvent.click((await within(d).findByText('changelog')).closest('[data-row-opens]')!);
    await within(d).findByText('template.md');
    const field = within(d).getByRole('textbox', { name: calm['link.what'] });
    await userEvent.clear(field);
    await userEvent.paste('https://github.com/cinder/release-check');
    await press(s.show);
    await waitFor(() => expect(previews().at(-1)?.query).toMatchObject({ source: 'cinder/release-check', skill_id: 'release-check' }));
    await within(d).findByText('template.md');
    expect(posts()).toHaveLength(0);
  }, 60_000);

  it('a folder the Skill Hub knows under another name says so and shows what it has from there', async () => {
    await open();
    const d = await paste('https://github.com/atlas/skills/tree/main/skills/change-log');
    expect(await within(d).findByText(fill(s.missing, { name: 'change-log', source: 'atlas/skills' }))).toBeInTheDocument();
    await userEvent.click((await within(d).findByText('changelog')).closest('[data-row-opens]')!);
    expect(await within(d).findByRole('button', { name: s.add })).toBeInTheDocument();
  }, 60_000);

  it('a repository without a skill, a wrong page and another host say what to do; nothing is asked for the last two', async () => {
    await open();
    const d = await paste('https://github.com/atlas/empty');
    expect(await within(d).findByText(fill(s.none, { source: 'atlas/empty' }))).toBeInTheDocument();
    const before = sent.length;
    const field = within(d).getByRole('textbox', { name: calm['link.what'] });
    for (const [link, words] of [
      ['https://github.com/atlas/skills/blob/main/README.md', s['bad.file']],
      ['https://gitlab.com/atlas/skills', fill(s['bad.host'], { host: 'gitlab.com' })],
      ['release-check', s['bad.none']],
    ] as const) {
      await userEvent.clear(field);
      await userEvent.paste(link);
      // Under the field, and as the reason the button waits.
      expect(within(d).getAllByText(words).length).toBeGreaterThan(0);
      expect(field).toHaveAccessibleDescription(expect.stringContaining(words));
      expect(within(d).getByRole('button', { name: s.show })).toHaveAttribute('aria-disabled', 'true');
    }
    expect(sent.slice(before).filter((r) => r.path.includes('/hub/'))).toHaveLength(0);
  }, 60_000);

  it('a branch that is not the usual one is said: the Skill Hub is not asked for it', async () => {
    await open();
    const d = await paste('https://github.com/atlas/skills/tree/next/skills/changelog');
    await within(d).findByText('template.md');
    expect(within(d).getByText(fill(s.branch, { branch: 'next' }))).toBeInTheDocument();
  }, 60_000);

  it.each(['archive_unsupported', 'too_large'] as const)('refused as %s: what it may be is said, with another try and what else is there', async (previewFails) => {
    await open({ previewFails });
    const d = await paste(FOLDER);
    expect(await within(d).findByText(fill(s.missing, { name: 'changelog', source: 'atlas/skills' }))).toBeInTheDocument();
    expect(await within(d).findByText(fill(s.pick, { source: 'atlas/skills' }))).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: s.add })).toBeNull();
    const before = previews().length;
    expect(within(d).getByText(s['missing.why'])).toBeInTheDocument();
    await userEvent.click(within(d).getByRole('button', { name: s.show }));
    await waitFor(() => expect(previews().length).toBe(before + 1));
  }, 60_000);

  it('without a connection it says so, and shows the skill once it is back', async () => {
    await open();
    await waitFor(() => expect(box()).toBeTruthy());
    act(() => onlineManager.setOnline(false));
    const d = await paste(FOLDER);
    expect(await within(d).findByText(s.offline)).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: s.add })).toBeNull();
    act(() => onlineManager.setOnline(true));
    expect(await within(d).findByText('template.md')).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  }, 60_000);

  it('a Skill Hub that does not answer is a failure with a way to try again', async () => {
    await open({ previewFails: 'unavailable' });
    const d = await paste(FOLDER);
    expect(await within(d).findByRole('button', { name: kitStates['state.retry'] })).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: s.add })).toBeNull();
    expect(posts()).toHaveLength(0);
  }, 60_000);

  it('a skill already in that folder is replaced only after a question', async () => {
    const seed = [...skillSeed(), { name: 'changelog', description: 'Mine.', root_id: 'user', root_dir: '/home/ada/.hoody/skills', rel_dir: 'changelog', dir: '/home/ada/.hoody/skills/changelog', realm: 'global' }];
    await open({ seed });
    const d = await paste(FOLDER);
    expect(await within(d).findByText(fill(list['hub.taken'], { folder: 'changelog' }))).toBeInTheDocument();
    await press(list['hub.replace']);
    const ask = await screen.findByRole('alertdialog');
    expect(within(ask).getByText(fill(s.replaceBody, { folder: 'changelog' }))).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
    await userEvent.click(within(ask).getByRole('button', { name: list['hub.replace'] }));
    await waitFor(() => expect(box().value).toBe('/changelog '));
    expect(posts()[0]!.body).toMatchObject({ overwrite: true });
  }, 60_000);

  it('a lost answer the list proves goes on by itself; nothing is sent again', async () => {
    await open({ install: 'lost' });
    const d = await paste(FOLDER);
    await within(d).findByText('template.md');
    await press(s.add);
    await waitFor(() => expect(box().value).toBe('/changelog '));
    expect(posts().filter((r) => r.path === '/skills/hub/install')).toHaveLength(1);
  }, 60_000);

  it('a lost answer nothing proves is held, and nothing is sent again', async () => {
    await open({ install: 'notApplied' });
    const d = await paste(FOLDER);
    await within(d).findByText('template.md');
    await press(s.add);
    expect(await within(d).findByText(fill(list['hub.held'], { name: 'changelog' }))).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
  }, 60_000);

  it('added, but not turned on: the skill opens, where its switch is', async () => {
    await open({ busy: true });
    const d = await paste(FOLDER);
    await within(d).findByText('template.md');
    await press(s.add);
    const look = await screen.findByRole('dialog', { name: 'changelog' });
    expect(within(look).getByRole('switch', { name: list['use.switch'] })).not.toBeChecked();
    expect(box().value).toBe('/' + FOLDER);
  }, 60_000);
});

describe('a link in the New skill form', () => {
  it('pasted as the name it is no wrong name: it leads to the skill, and back to the form', async () => {
    await open();
    await waitFor(() => expect(box()).toBeTruthy());
    await userEvent.type(box(), '/');
    await waitFor(() => expect(within(menu()!).getByRole('option', { name: conv['slash.new'], hidden: true })).toBeTruthy());
    fireEvent.click(within(menu()!).getByRole('option', { name: conv['slash.new'], hidden: true }));
    const form = await screen.findByRole('dialog', { name: made.title });
    // The line for it is the first of the finished ones.
    const ways = [s.way, add['way.hub'], add['way.import']].map((x) => within(form).getByRole('button', { name: x }));
    expect(ways[0]!.compareDocumentPosition(ways[1]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(within(form).getByRole('textbox', { name: new RegExp('^' + made.name) }));
    await userEvent.paste(FOLDER);
    expect(within(form).queryByText(made.nameRule)).toBeNull();
    await press(s.get);
    const d = await panel();
    await within(d).findByText('template.md');
    await userEvent.keyboard('{Escape}');
    await screen.findByRole('dialog', { name: made.title });
    await press(s.way);
    expect(within(await panel()).getByRole('textbox', { name: calm['link.what'] })).toHaveValue('');
  }, 60_000);
});

describe('Knowledge, Skills', () => {
  it('has the same field in its menu, and opens the added skill', async () => {
    const router = await open({}, '/ai/knowledge/skills');
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${add.add}`) }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(add['way.link']) }));
    const d = await panel();
    await userEvent.type(within(d).getByRole('textbox', { name: calm['link.what'] }), 'skills.sh/atlas/skills/changelog{Enter}');
    await within(d).findByText('template.md');
    await press(s.add);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: s.title })).toBeNull());
    // The address names its row (this harness has one route, so the page itself does not follow).
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sel: '/home/ada/.hoody/skills/changelog' }));
    expect(posts().map((r) => r.path)).toEqual(['/skills/hub/install', '/skills/toggle']);
  }, 60_000);
});
