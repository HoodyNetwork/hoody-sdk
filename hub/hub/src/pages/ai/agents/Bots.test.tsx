// "Bots" on an agent's page, on real core (fixture transport): which Bots of this computer in this realm may have a helper
// work as the agent, each with the way to its helper setting. A Bot whose row does not say is never called allowed or not
// allowed; a read that failed never reads as "no Bots"; a Bot of another realm is never named.
import { answers, bootFixtureCore, botKeyOf, botsListRoute, queryClient, reply, type FixtureRequest, type Target } from '@core';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { links as bots } from '../../bots/links';
import { AgentBots } from './Bots';
import { agentsOf } from './logic';
import { mount } from './routed';
import strings from './strings.en.json';

const R = '0123456789abcdef01234567';
const OTHER_REALM = 'fedcba9876543210fedcba98';
const T: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 's1' } };
const row = (id: string, more: Record<string, unknown> = {}) => ({ id, name: id[0]!.toUpperCase() + id.slice(1), realm: R, ...more });

let asked: FixtureRequest[] = [];
async function show(items: unknown, o: { status?: number; isDefault?: boolean } = {}) {
  asked = [];
  bootFixtureCore({
    rules: [reply(botsListRoute, (r) => {
      asked.push(r);
      return o.status ? answers.refused(o.status, 'internal_error') : answers.ok({ items, meta: { total: Array.isArray(items) ? items.length : 0 }, suspended_count: 0 });
    })],
  });
  const agent = agentsOf({ items: [{ name: 'reviewer', provenance: 'user', ...(o.isDefault ? { is_configured_default: true } : {}) }] })![0]!;
  await mount(<AgentBots agent={agent} target={T} realm={R} />);
}
const list = () => screen.findByRole('list', { name: strings['bots.list'].replace('{{name}}', 'reviewer') });
const rows = async () => within(await list()).getAllByRole('listitem').map((li) => li.textContent);
const none = () => screen.queryByText(strings['bots.none']);

afterEach(() => { cleanup(); queryClient.clear(); });

describe('the Bots of an agent', () => {
  it('any agent allowed (an empty list) and this one named read as allowed; a list without it says so and where to change it', async () => {
    await show([row('ledger', { allowed_agents: ['general'] }), row('chief', { allowed_agents: [] }), row('digest', { allowed_agents: ['general', 'reviewer'] })]);
    expect(await rows()).toEqual([
      `Chief${strings['bots.yes']}`,
      `Digest${strings['bots.yes']}`,
      `Ledger${strings['bots.no']}${strings['bots.noHow']}`,
    ]);
    expect(screen.getByText(strings['bots.desc'].replace('{{name}}', 'reviewer'))).toBeInTheDocument();
  });

  it('each Bot leads to its own helper setting', async () => {
    await show([row('chief', { allowed_agents: [] })]);
    const link = within(await list()).getByRole('link', { name: 'Chief' });
    const to = bots.settings(botKeyOf('c1', R, 'chief'), 'workers');
    expect(to).toMatch(/&settings=workers$/);
    expect(link.getAttribute('href')).toContain(to);
  });

  it('a Bot whose row does not say, or says it in a shape nobody knows, is neither allowed nor not allowed', async () => {
    await show([row('silent'), row('odd', { allowed_agents: 'reviewer' }), row('mixed', { allowed_agents: ['reviewer', 7] })]);
    expect(await rows()).toEqual(['Mixed', 'Odd', 'Silent'].map((n) => `${n}${strings['bots.unknown']}`));
    expect(screen.queryByText(strings['bots.yes'])).toBeNull();
    expect(screen.queryByText(strings['bots.no'])).toBeNull();
  });

  it('"Ask one of your Bots" stands only where one of them is known to be allowed', async () => {
    await show([row('silent'), row('ledger', { allowed_agents: ['general'] })]);
    expect(await rows()).toHaveLength(2);
    expect(screen.queryByText(strings['bots.desc'].replace('{{name}}', 'reviewer'))).toBeNull();
  });

  it('a Bot of another realm is never named, and alone it is no Bot of this one', async () => {
    await show([row('chief', { allowed_agents: [] }), row('foreign', { allowed_agents: [], realm: OTHER_REALM }), row('global', { allowed_agents: [], realm: 'global' })]);
    expect(await rows()).toEqual([`Chief${strings['bots.yes']}`]);
    cleanup();
    queryClient.clear();
    await show([row('foreign', { allowed_agents: [], realm: OTHER_REALM })]);
    expect(await screen.findByText(strings['bots.none'])).toBeInTheDocument();
    expect(screen.queryByText('Foreign')).toBeNull();
  });

  it('a read that failed is one quiet line with Try again: no Bot is named and none is denied', async () => {
    await show([], { status: 500 });
    expect(await screen.findByText(strings['bots.failed'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(none()).toBeNull();
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    const before = asked.length;
    await userEvent.click(screen.getByRole('button', { name: strings['state.retry'] }));
    await waitFor(() => expect(asked.length).toBeGreaterThan(before));
  });

  it('an answer that is not a list is a failed read too', async () => {
    await show('nope');
    expect(await screen.findByText(strings['bots.failed'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(none()).toBeNull();
  });

  it('no Bots here: one line and the way to make one on this computer', async () => {
    await show([]);
    expect(await screen.findByText(strings['bots.none'])).toBeInTheDocument();
    expect(screen.getByRole('link', { name: strings['bots.make'] }).getAttribute('href')).toContain(bots.newBot('c1'));
  });

  it('a full answer of other realms\' Bots proves nothing about this one: nothing is said', async () => {
    await show(Array.from({ length: 100 }, (_, i) => row(`b${i}`, { realm: OTHER_REALM, allowed_agents: [] })));
    await waitFor(() => expect(asked.length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.queryByText(strings['bots.title'])).toBeNull());
    expect(none()).toBeNull();
  });

  it('the default agent says that helpers work as it by themselves', async () => {
    await show([row('chief', { allowed_agents: [] })], { isDefault: true });
    await list();
    expect(screen.getByText(strings['bots.descDefault'].replace('{{name}}', 'reviewer'))).toBeInTheDocument();
  });

  it('many Bots: three at once, the rest one press away; one Bot too many is simply shown', async () => {
    await show(['a1', 'a2', 'a3', 'a4', 'a5'].map((id) => row(id, { allowed_agents: [] })));
    expect(await rows()).toHaveLength(3);
    const more = screen.getByRole('button', { name: strings['bots.more_other'].replace('{{count}}', '2') });
    await userEvent.click(more);
    expect(screen.getByRole('link', { name: 'A5' })).toBeVisible();
    cleanup();
    queryClient.clear();
    await show(['a1', 'a2', 'a3', 'a4'].map((id) => row(id, { allowed_agents: [] })));
    expect(await rows()).toHaveLength(4);
  });
});
