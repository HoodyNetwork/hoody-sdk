// The Agents view reads the computer's agents once and lists them with what each is good for under its name, in groups once there are
// more than eight (Yours first, the ones Hoody starts last and closed). It opens an agent over the whole page, says there in words what
// the agent gets, and keeps "couldn't read" apart from "no agents".
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as CoreMod from '@core';
import type * as KitMod from '@kit';
import type * as ModelMod from './Model';
import type * as SourceApiMod from './sourceApi';
import type * as BotsMod from './Bots';
import type { AgentSourceProps } from './Source';
import type { AgentToolsProps } from './Tools';
import { agentsOf } from './logic';
import type { AgentsRead } from './data';
import { AgentsView } from './AgentsView';
import { mount } from './routed';
import place from '../place/place.strings.en.json';
import strings from './strings.en.json';

const W = vi.hoisted(() => ({ read: null as unknown as AgentsRead, enabled: [] as boolean[], computer: true, src: [] as AgentSourceProps[], tools: [] as AgentToolsProps[], mounts: 0, toolMounts: 0, key: "list:a", models: [] as string[] }));
vi.mock('./data', () => ({ useAgents: (on: boolean) => (W.enabled.push(on), W.read), agentsSource: { useQueryHash: () => W.key } }));
// The file settings rows read their agent's file on the computer they opened on: here that read never answers (the page's own
// states are what these tests look at).
vi.mock('./sourceApi', async (orig) => ({
  ...(await orig<typeof SourceApiMod>()),
  agentSourceApi: () => ({ get: () => new Promise(() => {}), put: () => new Promise(() => {}), remove: () => new Promise(() => {}), reset: () => new Promise(() => {}) }),
}));
// The source editor is tested in Source.test.tsx; here only what the view hands it.
vi.mock('./Source', async () => {
  const { useEffect } = await import('react');
  return {
    AgentSource: (p: AgentSourceProps) => {
      W.src.push(p);
      useEffect(() => { W.mounts += 1; }, []);
      return <section aria-label={`source ${p.name}`}>{`${p.name}|${p.computer}|${String(p.paused)}`}</section>;
    },
  };
});
// The real model editor, with each mount recorded (the agent it mounted for), so a switch is seen to start a new one.
vi.mock('./Model', async (orig) => {
  const real = await orig<typeof ModelMod>();
  const { useState } = await import('react');
  return {
    ...real,
    AgentModel: (p: ModelMod.AgentModelProps) => {
      useState(() => W.models.push(p.agent.name));
      return <real.AgentModel {...p} />;
    },
  };
});
// The tools editor is tested on its own and on the page (AgentsView.tools.test.tsx); here only what the view hands it.
vi.mock('./Tools', async () => {
  const { useEffect } = await import('react');
  return {
  AgentTools: (p: AgentToolsProps) => {
    W.tools.push(p);
    useEffect(() => { W.toolMounts += 1; }, []);
    return <section aria-label={`tools ${p.name}`}>{`${p.name}|${p.computer}`}</section>;
  },
  };
});
// The Bots block is tested on its own (Bots.test.tsx); here only whom the view asks it about.
vi.mock('./Bots', () => ({
  AgentBots: (p: Parameters<typeof BotsMod.AgentBots>[0]) => <section aria-label={`bots of ${p.agent.name}`}>{`${p.target.container.id}|${p.realm}`}</section>,
}));
// New agent is tested on its own (NewAgent.test.tsx, create.test.ts, agent-create.spec.ts); here only that the view opens it,
// where, and what it does with the agent it made.
vi.mock('./NewAgent', () => ({
  NewAgent: (p: { realm: string; onCreated: (name: string) => void }) => (
    <section role="dialog" aria-label="New agent drawer">{p.realm}<button type="button" onClick={() => p.onCreated('fresh')}>made</button></section>
  ),
}));
vi.mock('@kit', async (orig) => {
  const real = await orig<typeof KitMod>();
  return { ...real, useShellData: () => ({ ...real.useShellData(), computers: [{ id: 'c-other', name: 'other' }, { id: 'c-atlas', name: 'atlas' }] }) };
});
vi.mock('@core', async (orig) => {
  const real = await orig<typeof CoreMod>();
  return { ...real, useCurrentComputer: () => (W.computer ? { project: { id: 'p-atlas' }, container: { id: 'c-atlas' } } : null) };
});

const BODY = {
  items: [
    { name: 'general', labels: ['core'], provenance: 'shipped default (embedded)', description: 'The everyday working agent', tools: ['read_file', 'bash', 'grep', 'skill'], is_configured_default: true },
    { name: 'bot', labels: ['core'], provenance: 'product-owned (read-only)', strict_tools: true, model: 'hoody-ai/hoody-free' },
    { name: 'reviewer', labels: ['coding'], provenance: 'user (shipped default)', path: '/home/ada/.hoody/agents/reviewer.md', skills: [], missing_vs_default: ['web_fetch'] },
    { name: 'shop-support', labels: ['core'], provenance: 'user', description: 'Answers shop questions', tools: [] },
    { name: 'narrow', labels: ['coding'], provenance: 'user', strict_tools: true, tools: ['read_file'], skills: ['deploy'] },
    { name: 'strict-skills', labels: ['coding'], provenance: 'user', strict_tools: true, skills: ['deploy'] },
    { name: 'skilled', labels: ['coding'], provenance: 'user', tools: ['read_file', 'skill'], skills: [] },
  ],
};
/** More than eight: only then the list has groups. */
const MANY = {
  items: [
    ...BODY.items,
    { name: 'planner', labels: ['core'], provenance: 'shipped default (embedded)', description: 'Plans before it writes', tools: ['read_file'] },
    { name: 'tester', labels: ['coding'], provenance: 'shipped default (embedded)', description: 'Runs the tests', tools: ['read_file', 'bash'] },
  ],
};
const ok = (over: Partial<AgentsRead> = {}): AgentsRead => ({ rows: agentsOf(BODY) ?? [], pending: false, failed: false, retrying: false, error: null, retry: vi.fn(), ...over });

beforeEach(() => {
  W.read = ok();
  W.enabled = [];
  W.computer = true;
  W.src = [];
  W.tools = [];
  W.mounts = 0;
  W.toolMounts = 0;
  W.key = 'list:a';
  W.models = [];
});

const index = () => screen.getByRole('table', { name: strings['list.label'] });
/** A long name may break after its "-" (place/Name); the test's reader hears a space there. */
const rowOf = (name: RegExp) => within(index()).getByRole('row', { name: (n) => name.test(n.replace(/- /g, '-')) });
// The table's body in order: a group head's name, then each agent's name (the first cell's text).
const order = () =>
  Array.from(index().querySelectorAll('tbody tr')).map((tr) => {
    const head = tr.querySelector('button[aria-expanded] span:nth-of-type(1)');
    return head && tr.querySelector('td[colspan]') ? `# ${head.textContent}` : (tr.querySelector('bdi')?.textContent ?? '');
  });
const loss = (name: string) => strings['held.loss'].replace('{{name}}', name);
const head = (id: 'core' | 'coding' | 'yours' | 'owned') => `# ${strings[`group.${id}`]}`;
const ownedHead = () => within(index()).getByRole('button', { name: new RegExp(`^${strings['group.owned']}`) });
/** The file editor of an agent: mounted in the More settings fold, which is closed at first. */
const sourceOf = (name: string) => screen.queryByRole('region', { name: `source ${name}`, hidden: true });
/** The page of the opened agent, its head included. */
const detail = () => document.querySelector<HTMLElement>('[data-ai-page="opened"]')!;
/** The arrow before an opened agent's name: back to the list. */
const back = () => userEvent.click(screen.getByRole('button', { name: place.back.replace('{{page}}', strings.title) }));

describe('AgentsView', () => {
  it('up to eight agents stand in one list by name, without groups', async () => {
    await mount(<AgentsView />);
    expect(order()).toEqual(['bot', 'general', 'narrow', 'reviewer', 'shop-support', 'skilled', 'strict-skills']);
  });

  it('more of them are grouped, Yours first, then the ready ones; your own file sits under Yours, not under its label', async () => {
    W.read = ok({ rows: agentsOf(MANY) ?? [] });
    await mount(<AgentsView />);
    expect(order()).toEqual([head('yours'), 'narrow', 'shop-support', 'skilled', 'strict-skills', head('core'), 'general', 'planner', head('coding'), 'reviewer', 'tester', head('owned')]);
  });

  it('the agents Hoody starts then stand last in a group of their own, closed until a press opens it', async () => {
    W.read = ok({ rows: agentsOf(MANY) ?? [] });
    await mount(<AgentsView />);
    expect(ownedHead()).toHaveAttribute('aria-expanded', 'false');
    expect(order()).not.toContain('bot');
    await userEvent.click(ownedHead());
    expect(order().slice(-2)).toEqual([head('owned'), 'bot']);
  });

  it('an opened agent has the page to itself, and the arrow before its name leads back to the list', async () => {
    await mount(<AgentsView />);
    await userEvent.click(rowOf(/bot/));
    // One head, the agent's.
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['bot']);
    expect(screen.queryByRole('table', { name: strings['list.label'] })).toBeNull();
    await back();
    expect(screen.queryByRole('article')).toBeNull();
    expect(rowOf(/bot/)).toBeTruthy();
  });

  it('under its name each agent says what it is good for: its own words, who starts it, or quietly that it has none', async () => {
    await mount(<AgentsView />);
    expect(rowOf(/general/).textContent).toContain('The everyday working agent');
    expect(rowOf(/shop-support/).textContent).toContain('Answers shop questions');
    expect(rowOf(/reviewer/).textContent).toContain(strings['ov.noDescription']);
    expect(rowOf(/bot/).textContent).toContain(strings['owned.bot']);
  });

  it('tools read as words; where an agent comes from is a tag only where it is not the ordinary case', async () => {
    await mount(<AgentsView />);
    expect(rowOf(/bot/).textContent).toContain(strings['tools.cell.default']);
    expect(rowOf(/general/).textContent).toContain('4 tools');
    expect(rowOf(/shop-support/).textContent).toContain(strings['tools.none']);
    expect(rowOf(/reviewer/).textContent).toContain(strings['tools.cell.every']);
    expect(within(rowOf(/reviewer/)).getByText(strings['prov.userShipped'])).toBeTruthy();
    expect(within(rowOf(/general/)).queryByText(strings['prov.embedded'])).toBeNull();
    expect(within(rowOf(/shop-support/)).queryByText(strings['prov.user'])).toBeNull();
  });

  it('a Model column only when an agent a person can start has its own; the others leave it empty', async () => {
    const { unmount } = await mount(<AgentsView />);
    // Only `bot` names a model here: no column for that.
    expect(within(index()).queryByRole('columnheader', { name: new RegExp(strings['col.model']) })).toBeNull();
    unmount();
    W.read = ok({ rows: agentsOf({ items: [...BODY.items, { name: 'notes', provenance: 'user', model: 'openai/gpt-5-mini' }] }) ?? [] });
    await mount(<AgentsView />);
    expect(within(index()).getByRole('columnheader', { name: new RegExp(strings['col.model']) })).toBeTruthy();
    expect(within(rowOf(/notes/)).getByText('GPT-5 mini')).toBeTruthy();
    expect(rowOf(/general/).textContent).not.toMatch(/openai|provider/i);
  });

  it('the top says what an agent is, and "How is that different from a Bot?" answers with a way to the Bots', async () => {
    await mount(<AgentsView />);
    expect(screen.getByText(strings.subtitle)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: strings['notABot.q'] }));
    const tip = screen.getByRole('dialog');
    expect(tip.textContent).toContain(strings['notABot.a']);
    expect(within(tip).getByRole('link', { name: strings['notABot.link'] }).getAttribute('href')).toMatch(/\/bots$/);
  });

  it('search finds an agent by name or by what it does; the Kind filter lists all five', async () => {
    W.read = ok({ rows: agentsOf(MANY) ?? [] });
    await mount(<AgentsView />);
    await userEvent.type(screen.getByPlaceholderText(strings['list.search']), 'shop');
    expect(order()).toEqual([head('yours'), 'shop-support']);
    await userEvent.clear(screen.getByPlaceholderText(strings['list.search']));
    await userEvent.type(screen.getByPlaceholderText(strings['list.search']), 'everyday');
    expect(order()).toEqual([head('core'), 'general']);
    // A search looks into the closed group too.
    await userEvent.clear(screen.getByPlaceholderText(strings['list.search']));
    await userEvent.type(screen.getByPlaceholderText(strings['list.search']), 'bot');
    expect(order()).toEqual([head('owned'), 'bot']);
    await userEvent.clear(screen.getByPlaceholderText(strings['list.search']));
    await userEvent.click(within(screen.getByRole('group', { name: 'Filters' })).getByRole('button', { name: new RegExp(strings['list.whereFilter']) }));
    for (const k of ['prov.user', 'prov.project', 'prov.userShipped', 'prov.embedded', 'prov.owned'] as const) {
      expect(screen.getByRole('menuitemradio', { name: strings[k] }), k).toBeTruthy();
    }
  });

  it('with nothing chosen the list has the whole width: no detail pane, no hint paragraph', async () => {
    await mount(<AgentsView />);
    expect(screen.queryByRole('article')).toBeNull();
    expect(screen.queryByText(/Choose an agent/)).toBeNull();
  });

  it('choosing an agent opens its overview with provenance and what it gets', async () => {
    await mount(<AgentsView />);
    await userEvent.click(rowOf(/reviewer/));
    const ov = screen.getByRole('article', { name: /reviewer/ });
    // Where it comes from stands in the head (the overview holds the facts below it).
    expect(within(detail()).getAllByText('Copy of a built-in')).toHaveLength(1);
    expect(within(ov).getByText(strings['ov.modelInherits'])).toBeTruthy();
    // The rare facts are the More settings fold's: there, and out of sight until it is opened.
    expect(within(ov).getByText(strings['ov.turnsUnset'])).not.toBeVisible();
    await userEvent.click(within(ov).getByRole('button', { name: strings['more.open'] }));
    expect(within(ov).getByText(strings['ov.turnsUnset'])).toBeVisible();
    expect(within(ov).getByText(strings['ov.skillsDepend'])).toBeTruthy(); // skills: [] but no reported tool list
    expect(within(ov).getByText('/home/ada/.hoody/agents/reviewer.md')).toBeTruthy();
    expect(within(ov).getByText(/Tools the built-in reviewer has and this file does not: web_fetch/)).toBeTruthy();
  });

  it('another agent gets its own model editor (keyed like tools and source): nothing of the last one carries over', async () => {
    await mount(<AgentsView />);
    await userEvent.click(rowOf(/reviewer/));
    expect([...new Set(W.models)]).toEqual(['reviewer']);
    await back();
    await userEvent.click(rowOf(/narrow/));
    screen.getByRole('article', { name: /narrow/ });
    // A new mount for narrow (the reviewer's editor, its chooser, send and outcome, is gone).
    expect([...new Set(W.models)]).toEqual(['reviewer', 'narrow']);
  });

  it('another agent shows exactly one overview, that agent\'s: the last one\'s never stays above it', async () => {
    await mount(<AgentsView />);
    const tools = () => screen.getAllByRole('region', { name: /^tools / }).map((r) => r.getAttribute('aria-label'));
    await userEvent.click(rowOf(/general/));
    expect(screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))).toEqual(['general']);
    expect(tools()).toEqual(['tools general']);
    await back();
    await userEvent.click(rowOf(/narrow/));
    expect(screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))).toEqual(['narrow']);
    expect(tools()).toEqual(['tools narrow']);
    // The mark of the default agent went with it (the level of thinking may read Default too, but is no button of that name).
    expect(within(detail()).queryByRole('button', { name: strings['list.default'] })).toBeNull();
    await back();
    await userEvent.click(rowOf(/reviewer/));
    expect(screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))).toEqual(['reviewer']);
    expect(tools()).toEqual(['tools reviewer']);
  });

  it('a product-owned overview says it is read-only except its model; strict without lists = default tools, no MCP', async () => {
    await mount(<AgentsView />);
    await userEvent.click(rowOf(/bot/));
    const ov = screen.getByRole('article', { name: /bot/ });
    expect(within(ov).getByText(strings['ov.ownedBot'])).toBeTruthy();
    expect(within(ov).getByText(strings['model.ownedHelp'])).toBeTruthy();
    expect(within(ov).getByText(strings['tools.strict'])).toBeTruthy();
    expect(within(ov).getByText(strings['ov.mcpNone'])).toBeTruthy();
    expect(within(ov).getByText('Hoody Free')).toBeTruthy();
  });

  it('another agent Hoody owns says that Hoody starts it, never that every Bot runs on it', async () => {
    W.read = ok({ rows: agentsOf({ items: [...BODY.items, { name: 'script-writer', provenance: 'product-owned (read-only)' }] }) ?? [] });
    await mount(<AgentsView selected="script-writer" />);
    const ov = screen.getByRole('article', { name: /script-writer/ });
    expect(within(ov).getByText(strings['ov.ownedOther'])).toBeTruthy();
    expect(within(ov).queryByText(strings['ov.ownedBot'])).toBeNull();
  });

  it('the page of an agent names its Bots, of this computer and realm; an agent Hoody owns has no such block', async () => {
    const { unmount } = await mount(<AgentsView selected="reviewer" />);
    expect(screen.getByRole('region', { name: 'bots of reviewer' }).textContent).toMatch(/^c-atlas\|(global|[0-9a-f]{24})$/);
    unmount();
    await mount(<AgentsView selected="bot" />);
    expect(screen.queryByRole('region', { name: /^bots of/ })).toBeNull();
  });

  it('the configured default is marked beside its name, and the mark says what starts with it', async () => {
    await mount(<AgentsView selected="general" />);
    await userEvent.click(within(detail()).getByRole('button', { name: strings['list.default'] }));
    expect(screen.getByRole('dialog').textContent).toContain(strings['ov.default']);
  });

  it('a tool list without the skill tool never shows the skills it names', async () => {
    await mount(<AgentsView selected="narrow" />);
    const ov = within(screen.getByRole('article', { name: /narrow/ }));
    expect(ov.getByText(strings['ov.skillsDepend'])).toBeTruthy();
    expect(ov.queryByText('deploy')).toBeNull();
  });

  it('a chosen agent no longer in the list says so instead of showing another, with the way back to the list', async () => {
    await mount(<AgentsView selected="gone-agent" />);
    expect(within(detail()).getByRole('heading', { level: 1 }).textContent).toBe(strings.title);
    expect(within(detail()).getByRole('button', { name: place.back.replace('{{page}}', strings.title) })).toBeTruthy();
    expect(screen.getByText(/gone-agent/).textContent).toContain('is no longer in the list');
    expect(screen.queryByRole('article')).toBeNull();
  });

  it('a failed read shows Try again (never "no agents"); Try again reads again', async () => {
    const retry = vi.fn();
    W.read = ok({ rows: undefined, failed: true, retry, error: { status: 503, code: 'daemon_paused' } });
    await mount(<AgentsView />);
    expect(screen.queryByText(strings['state.empty'])).toBeNull();
    expect(screen.getByText(strings['state.failed'])).toBeTruthy();
    expect(screen.getByText(/Hoody service is paused/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Try again/ }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('a failed refresh over an earlier empty answer shows Try again, never "no agents"', async () => {
    W.read = ok({ rows: [], failed: true });
    await mount(<AgentsView />);
    expect(screen.queryByText(strings['state.empty'])).toBeNull();
    expect(screen.getByText(strings['state.failed'])).toBeTruthy();
  });

  it('a failed refresh over an earlier empty answer never says the open agent is gone: the list read failed, so it is unknown', async () => {
    W.read = ok({ rows: [], failed: true });
    await mount(<AgentsView selected="general" />);
    expect(screen.queryByText(strings['state.gone'].replace('{{name}}', 'general'))).toBeNull();
    expect(screen.getByText(strings['state.failed'])).toBeTruthy();
  });

  it('a failed refresh over earlier rows keeps them under a warning that they are the last list read; Try again reads again', async () => {
    const retry = vi.fn();
    W.read = ok({ failed: true, retry });
    await mount(<AgentsView selected="general" />);
    expect(screen.getByRole('alert').textContent).toContain(strings['state.stale']);
    expect(screen.queryByText(strings['state.failed'])).toBeNull();
    expect(screen.getByRole('article', { name: /general/ })).toBeTruthy();
    // The editors stay mounted (their drafts and leave checks with them); the tools editor is told the page shows the band.
    expect(screen.getByRole('region', { name: 'tools general' })).toBeTruthy();
    expect(sourceOf('general')).toBeTruthy();
    expect(W.tools[W.tools.length - 1]!.staleShown).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: strings['state.retry'] }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('while the list is read again, the warning\'s Try again is disabled (as the error state\'s)', async () => {
    W.read = ok({ failed: true, retrying: true });
    await mount(<AgentsView />);
    expect(screen.getByRole('button', { name: strings['state.retry'] })).toBeDisabled();
  });

  it('rows of another read (another computer, realm or account) never show under this read\'s failure: the error state', async () => {
    const { rerender } = await mount(<AgentsView selected="general" />);
    expect(screen.getByRole('article', { name: /general/ })).toBeTruthy();
    W.key = 'list:b';
    W.read = ok({ rows: undefined, failed: true });
    await rerender(<AgentsView selected="general" />);
    expect(screen.getByText(strings['state.failed'])).toBeTruthy();
    expect(screen.queryByRole('article')).toBeNull();
    expect(screen.queryByRole('table', { name: strings['list.label'] })).toBeNull();
    expect(screen.queryByText(strings['state.stale'])).toBeNull();
  });

  it('an agent held open past its list read is not kept for another read (its rows missing the agent): the gone note', async () => {
    const { rerender } = await mount(<AgentsView selected="general" />);
    act(() => { W.src[W.src.length - 1]!.onHeldChange!(true); });
    const without = (agentsOf(BODY) ?? []).filter((r) => r.name !== 'general');
    W.read = ok({ rows: without });
    await rerender(<AgentsView selected="general" />);
    expect(screen.getByText(strings['state.goneKept'])).toBeTruthy();
    W.key = 'list:b';
    await rerender(<AgentsView selected="general" />);
    expect(screen.queryByText(strings['state.goneKept'])).toBeNull();
    expect(sourceOf('general')).toBeNull();
    expect(screen.getByText(strings['state.gone'].replace('{{name}}', 'general'))).toBeTruthy();
  });

  it('while either editor holds something, a realm switch or sign-out names it; nothing once neither holds', async () => {
    const { switchLosses } = await import('@core');
    await mount(<AgentsView selected="general" />);
    expect(switchLosses()).not.toContain(loss('general'));
    act(() => { W.tools[W.tools.length - 1]!.onHeldChange!(true); });
    expect(switchLosses()).toContain(loss('general'));
    act(() => { W.src[W.src.length - 1]!.onHeldChange!(true); });
    act(() => { W.tools[W.tools.length - 1]!.onHeldChange!(false); });
    expect(switchLosses()).toContain(loss('general'));
    act(() => { W.src[W.src.length - 1]!.onHeldChange!(false); });
    expect(switchLosses()).not.toContain(loss('general'));
  });

  it('another list read identity (account, realm, generation or computer) gives both editors fresh ones: no old draft carries', async () => {
    const { rerender } = await mount(<AgentsView selected="general" />);
    const mounts = W.mounts;
    const toolMounts = W.toolMounts;
    W.key = 'list:other-account';
    await rerender(<AgentsView selected="general" />);
    expect(W.mounts).toBe(mounts + 1);
    // a new mount, not a rerender of the old one (which would keep its draft)
    expect(W.toolMounts).toBe(toolMounts + 1);
  });

  it('skills show only when the reported tool list names the skill tool: absent skills = every enabled skill in chats', async () => {
    await mount(<AgentsView selected="general" />);
    expect(within(screen.getByRole('article', { name: /general/ })).getByText(strings['ov.skillsEvery'])).toBeTruthy();
  });

  it('skills [] with the skill tool reads None', async () => {
    await mount(<AgentsView selected="skilled" />);
    expect(within(screen.getByRole('article', { name: /skilled/ })).getByText(strings['ov.skillsNone'])).toBeTruthy();
  });

  it('a tool list the agent does not report (absent, strict or not, skills listed or not) never shows skills', async () => {
    for (const name of ['bot', 'reviewer', 'strict-skills']) {
      const { unmount } = await mount(<AgentsView selected={name} />);
      const ov = within(screen.getByRole('article', { name: new RegExp(name) }));
      expect(ov.getByText(strings['ov.skillsDepend']), name).toBeTruthy();
      expect(ov.queryByText('deploy')).toBeNull();
      unmount();
    }
  });

  it('while reading: busy, no rows and no empty state', async () => {
    W.read = ok({ rows: undefined, pending: true });
    await mount(<AgentsView />);
    expect(screen.queryByRole('table', { name: strings['list.label'] })?.querySelectorAll('tbody tr[data-row-id]').length ?? 0).toBe(0);
    expect(screen.queryByText(strings['state.empty'])).toBeNull();
  });

  it('an answered empty list is "no agents"', async () => {
    W.read = ok({ rows: [] });
    await mount(<AgentsView />);
    expect(screen.getByText(strings['state.empty'])).toBeTruthy();
  });

  it('no computer chosen: reads nothing and says so, never loading bars that do not end', async () => {
    W.computer = false;
    W.read = ok({ rows: undefined, pending: true });
    await mount(<AgentsView />);
    expect(W.enabled.every((on) => on === false)).toBe(true);
    expect(screen.getByRole('heading', { name: strings.title })).toBeTruthy();
    expect(screen.getByText('No computer selected')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('table', { name: strings['list.label'] })).toBeNull();
  });
});

describe('the file of the agent, below its overview', () => {
  const last = () => W.src[W.src.length - 1]!;
  const pick = async (name: RegExp) => userEvent.click(rowOf(name));

  it('opening an agent shows its source with the name and the top bar computer\'s name; none before a choice', async () => {
    await mount(<AgentsView />);
    expect(screen.queryByRole('region', { name: /^source /, hidden: true })).toBeNull();
    await pick(/reviewer/);
    expect(sourceOf('reviewer')!.textContent).toBe('reviewer|atlas|false');
  });

  it('another agent gets a fresh editor (remounted), never the last one\'s draft', async () => {
    await mount(<AgentsView />);
    await pick(/reviewer/);
    const before = W.mounts;
    await back();
    await pick(/general/);
    expect(sourceOf('general')).toBeTruthy();
    expect(W.mounts).toBe(before + 1);
  });

  it('the host\'s paused reading reaches the editor; unknown is not paused', async () => {
    await mount(<AgentsView selected="reviewer" paused />);
    expect(last().paused).toBe(true);
  });

  it('a delete goes back to the choice and re-reads the list; a host that owns the choice is told instead', async () => {
    await mount(<AgentsView />);
    await pick(/reviewer/);
    act(() => last().onDeleted!());
    expect(W.read.retry).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('article', { name: /reviewer/ })).toBeNull();
    expect(screen.queryByRole('article')).toBeNull();
    const host = vi.fn();
    await mount(<AgentsView selected="general" onDeleted={host} />);
    act(() => last().onDeleted!());
    expect(host).toHaveBeenCalledTimes(1);
    expect(W.read.retry).toHaveBeenCalledTimes(2);
  });

  it('Reset to shipped re-reads the list', async () => {
    await mount(<AgentsView selected="general" />);
    act(() => last().onReset!());
    expect(W.read.retry).toHaveBeenCalledTimes(1);
  });
});

describe('the tools of the agent, between its overview and its file', () => {
  const pick = async (name: RegExp) => userEvent.click(rowOf(name));

  it('opening an agent hands its tools the name and the top bar computer\'s name, with a way to the file; none before a choice', async () => {
    await mount(<AgentsView />);
    expect(screen.queryByRole('region', { name: /^tools / })).toBeNull();
    await pick(/reviewer/);
    expect(screen.getByRole('region', { name: 'tools reviewer' }).textContent).toBe('reviewer|atlas');
    expect(typeof W.tools[W.tools.length - 1]!.onShowSource).toBe('function');
  });

  it('the view owns the route guard: both editors get its leave check and no guard of their own, whoever owns the choice', async () => {
    await mount(<AgentsView />);
    await pick(/reviewer/);
    expect(W.tools[W.tools.length - 1]!.leaveRef).toBeTruthy();
    expect(W.tools[W.tools.length - 1]!.hostGuard).toBe(true);
    expect(W.src[W.src.length - 1]!.leaveRef).toBeTruthy();
    expect(W.src[W.src.length - 1]!.hostGuard).toBe(true);
    await mount(<AgentsView selected="general" />);
    expect(W.tools[W.tools.length - 1]!.leaveRef).toBeTruthy();
    expect(W.tools[W.tools.length - 1]!.hostGuard).toBe(true);
    expect(W.src[W.src.length - 1]!.hostGuard).toBe(true);
  });

  it('the file\'s leave dialog names the unsaved ticks only while the tools hold some (alsoLost)', async () => {
    await mount(<AgentsView selected="general" />);
    expect(W.src[W.src.length - 1]!.alsoLost).toBeUndefined();
    act(() => { W.tools[W.tools.length - 1]!.onHeldChange!(true); });
    expect(W.src[W.src.length - 1]!.alsoLost).toBe(strings['leave.alsoTicks'].replace('{{name}}', 'general'));
    act(() => { W.tools[W.tools.length - 1]!.onHeldChange!(false); });
    expect(W.src[W.src.length - 1]!.alsoLost).toBeUndefined();
  });
});

// Every word of a row is plain row text that opens the agent: no info icon in any row. What the tool words mean stands once,
// in the column's own tip.
describe('Agents list: every word of a row opens the agent', () => {
  const tip = () => screen.queryByRole('dialog');

  it('a click on the name, the line under it, the tag or the tools opens the agent, no tip', async () => {
    for (const [name, word] of [
      [/reviewer/, 'reviewer'],
      [/general/, 'The everyday working agent'],
      [/reviewer/, strings['tools.cell.every']],
      [/reviewer/, strings['prov.userShipped']],
      [/general/, strings['list.default']],
    ] as const) {
      const view = await mount(<AgentsView />);
      const row = rowOf(name);
      // The words are no button: nothing between them and the row.
      const words = within(row).getByText(word);
      expect(words.closest('button')).toBeNull();
      await userEvent.click(words);
      expect(screen.getByRole('article', { name })).toBeTruthy();
      expect(tip()).toBeNull();
      view.unmount();
    }
  });

  it('no row holds a button; the Tools column says once what its words mean', async () => {
    await mount(<AgentsView />);
    for (const name of [/reviewer/, /general/, /shop-support/, /bot/]) expect(within(rowOf(name)).queryAllByRole('button'), String(name)).toEqual([]);
    const header = within(index()).getByRole('columnheader', { name: new RegExp(strings['col.tools']) });
    await userEvent.click(within(header).getByRole('button', { name: /^About / }));
    expect(tip()?.textContent).toContain(strings['col.toolsTip']);
  });
});

describe('one main button at a time', () => {
  const accents = () => [...document.querySelectorAll('[data-variant="primary"]')].map((b) => b.textContent);
  it('the list: New agent; an agent a chat can start with: New chat with this agent; one Hoody owns: none', async () => {
    const list = await mount(<AgentsView />);
    expect(accents()).toEqual([strings['create.open']]);
    list.unmount();
    const agent = await mount(<AgentsView selected="reviewer" />);
    expect(accents()).toEqual([strings['detail.newChat']]);
    agent.unmount();
    await mount(<AgentsView selected="bot" />);
    expect(accents()).toEqual([]);
  });
});

describe('the agent New agent made opens', () => {
  const made = async () => { await userEvent.click(screen.getByRole('button', { name: 'made' })); };
  const withFresh = () => agentsOf({ items: [...BODY.items, { name: 'fresh', provenance: 'user' }] }) ?? [];

  it('the drawer goes, the list is read again, and until that read has answered the page waits: never "no longer in the list"', async () => {
    const { rerender } = await mount(<AgentsView />, '/ai/agents?new=1');
    await screen.findByRole('dialog', { name: 'New agent drawer' });
    await made();
    expect(screen.queryByRole('dialog', { name: 'New agent drawer' })).toBeNull();
    expect(W.read.retry).toHaveBeenCalledTimes(1);
    const gone = strings['state.gone'].replace('{{name}}', 'fresh');
    expect(screen.queryByText(gone)).toBeNull();
    W.read = ok({ retrying: true });
    await rerender(<AgentsView />);
    expect(screen.queryByText(gone)).toBeNull();
    W.read = ok({ rows: withFresh() });
    await rerender(<AgentsView />);
    expect(screen.getByRole('article', { name: 'fresh' })).toBeTruthy();
    expect(screen.getByRole('link', { name: strings['detail.newChat'] }).getAttribute('href')).toMatch(/agent=fresh$/);
  });

  it('a read that answers without it says it is not in the list', async () => {
    const { rerender } = await mount(<AgentsView />, '/ai/agents?new=1');
    await screen.findByRole('dialog', { name: 'New agent drawer' });
    await made();
    W.read = ok({ retrying: true });
    await rerender(<AgentsView />);
    W.read = ok();
    await rerender(<AgentsView />);
    expect(screen.getByText(strings['state.gone'].replace('{{name}}', 'fresh'))).toBeTruthy();
  });

  it('a read that fails after it says that the list could not be read, never that the new agent is gone; it stays open until a read has it', async () => {
    const { rerender } = await mount(<AgentsView />, '/ai/agents?new=1');
    await screen.findByRole('dialog', { name: 'New agent drawer' });
    await made();
    const gone = strings['state.gone'].replace('{{name}}', 'fresh');
    W.read = ok({ retrying: true });
    await rerender(<AgentsView />);
    // The read fails, is asked for again, and fails once more.
    for (const retrying of [false, true, false]) {
      W.read = ok({ failed: true, retrying, error: { status: 503 } });
      await rerender(<AgentsView />);
      expect(screen.queryByText(gone)).toBeNull();
      expect(screen.getByRole('alert').textContent).toContain(strings['state.stale']);
    }
    W.read = ok({ rows: withFresh() });
    await rerender(<AgentsView />);
    expect(screen.getByRole('article', { name: 'fresh' })).toBeTruthy();
  });

  it('the page opened again while the list still cannot be read: the new agent is not called gone; a read without it says so', async () => {
    const gone = strings['state.gone'].replace('{{name}}', 'fresh');
    W.read = ok({ failed: true, error: { status: 503 } });
    const { rerender } = await mount(<AgentsView selected="fresh" />);
    expect(screen.queryByText(gone)).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain(strings['state.stale']);
    W.read = ok();
    await rerender(<AgentsView selected="fresh" />);
    expect(screen.getByText(gone)).toBeTruthy();
  });

  it('an agent a good read said is not in the list: a refresh that fails after it takes that back in no way', async () => {
    const gone = strings['state.gone'].replace('{{name}}', 'fresh');
    W.read = ok();
    const { rerender } = await mount(<AgentsView selected="fresh" />);
    expect(screen.getByText(gone)).toBeTruthy();
    for (const retrying of [false, true, false]) {
      W.read = ok({ failed: true, retrying, error: { status: 503 } });
      await rerender(<AgentsView selected="fresh" />);
      expect(screen.getByText(gone)).toBeTruthy();
      expect(screen.getByRole('alert').textContent).toContain(strings['state.stale']);
    }
    // Another agent is looked at, and Back: no read answered since, so what was said still holds.
    await rerender(<AgentsView selected="reviewer" />);
    expect(screen.getByRole('article', { name: 'reviewer' })).toBeTruthy();
    await rerender(<AgentsView selected="fresh" />);
    expect(screen.getByText(gone)).toBeTruthy();
    // A read that has it takes it back, and a failure after that says nothing of the kind.
    W.read = ok({ rows: withFresh() });
    await rerender(<AgentsView selected="fresh" />);
    expect(screen.getByRole('article', { name: 'fresh' })).toBeTruthy();
    for (const rows of [withFresh(), ok().rows]) {
      W.read = ok({ rows, failed: true, error: { status: 503 } });
      await rerender(<AgentsView selected="fresh" />);
      expect(screen.queryByText(gone)).toBeNull();
    }
  });

  it('a name once said to be gone, and an agent made under it now: a read that fails after that never calls the new one gone', async () => {
    const gone = strings['state.gone'].replace('{{name}}', 'fresh');
    W.read = ok();
    const { rerender } = await mount(<AgentsView selected="fresh" />, '/ai/agents?new=1');
    expect(screen.getByText(gone)).toBeTruthy();
    await rerender(<AgentsView selected="reviewer" />);
    await screen.findByRole('dialog', { name: 'New agent drawer' });
    await made();
    // The page still asks whether to leave the other agent while the list is asked for, and that read fails.
    for (const o of [{ retrying: true }, { failed: true, error: { status: 503 } }]) {
      W.read = ok(o);
      await rerender(<AgentsView selected="reviewer" />);
    }
    await rerender(<AgentsView selected="fresh" />);
    expect(screen.queryByText(gone)).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain(strings['state.stale']);
  });

  it('a host that owns the choice is told once', async () => {
    const onSelect = vi.fn();
    await mount(<AgentsView selected={null} onSelect={onSelect} />, '/ai/agents?new=1');
    await screen.findByRole('dialog', { name: 'New agent drawer' });
    await made();
    expect(onSelect.mock.calls).toEqual([['fresh']]);
  });
});

describe('New chat with this agent', () => {
  it('the detail offers New chat with this agent, a link to /ai/new?agent=<name>', async () => {
    await mount(<AgentsView selected="reviewer" />);
    const link = screen.queryByRole('link', { name: strings['detail.newChat'] });
    expect(link).not.toBeNull();
    expect(link!.getAttribute('href')).toMatch(/\/ai\/new\?agent=reviewer$/);
  });

  it('a product-owned agent, which New chat never offers, has no such link', async () => {
    await mount(<AgentsView selected="bot" />);
    expect(screen.getByRole('article', { name: /bot/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: strings['detail.newChat'] })).toBeNull();
  });
});

describe('AgentsView: New agent from a link (?new=1, a chat\'s agent picker)', () => {
  it('opens New agent once and takes the parameter out of the address', async () => {
    const { router } = await mount(<AgentsView />, '/ai/agents?new=1');
    expect(await screen.findByRole('dialog', { name: 'New agent drawer' })).toBeTruthy();
    expect((router.state.location.search as Record<string, unknown>).new).toBeUndefined();
  });

  it('where the page offers no create (the computer\'s agents paused), nothing opens and the parameter still leaves', async () => {
    const { router } = await mount(<AgentsView paused />, '/ai/agents?new=1');
    await act(async () => {});
    expect(screen.queryByRole('dialog', { name: 'New agent drawer' })).toBeNull();
    expect((router.state.location.search as Record<string, unknown>).new).toBeUndefined();
  });

  it('any other value opens nothing', async () => {
    await mount(<AgentsView />, '/ai/agents?new=yes');
    await act(async () => {});
    expect(screen.queryByRole('dialog', { name: 'New agent drawer' })).toBeNull();
  });
});
