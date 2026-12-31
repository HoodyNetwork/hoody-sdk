// Knowledge → Skills, installed, on real core (fixture transport). A row says one state made of on/off and trust, the skills
// that need the person first; "Add a skill" holds the ways to get one; only the copy in use has a switch; the switch sends the value once and never trust; a lost answer is "may have gone through" with Check
// again (a read, never a second send) until a fresh list shows the value; a refusal is failed, not unknown; All realms reads
// in the computer's own realm (aiRealm.ts), and nothing for a computer in several realms.
import { answers, bootFixtureCore, chooseComputer, fixtureWorld, queryClient, realmsView, reply, type FixtureRequest, type FixtureRule } from '@core';
import { setRealm } from '@core/ctx';
// eslint-disable-next-line no-restricted-imports -- a router harness for the view's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { HOODY_SIGN_PATH } from '@kit/hubMark.pure';
import type { ShownComputer } from './Files';
import { computerRealms } from '../../realmRules.testing';
import { skillRules, type SkillFixture, type SkillOpts } from './fixtures';
import SkillsView from './List';
import place from '../../place/place.strings.en.json';
import add from './add.strings.en.json';
import strings from './strings.en.json';
import { routes } from '../../routes';
import aiStrings from '../../strings.en.json';
import { answerParts } from '../../faq.testing';

const USER = '/home/ada/.hoody/skills';
const PROJECT = '/home/ada/projects/my-app/.hoody/skills';
let sent: FixtureRequest[] = [];
const lists = () => sent.filter((r) => r.method === 'GET');
const toggles = () => sent.filter((r) => r.method === 'POST');
const fill = (t: string, v: Record<string, string | number>) => t.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k] ?? ''));
/** Every agent call the transport sent: method, path and the realm read from its URL. kit.ts sends an agent call's realm in
 *  its URL only (admit: never in the built query), so a fixture request's query never carries it; the recorder is how a test
 *  reads it (as the GitHub Global case in settings/connections/accounts.test.tsx reads the fetched URLs). */
type AgentCall = { method: string; path: string; realm: string | null };
let agentCalls: AgentCall[] = [];
function recordAgentCalls(t: ReturnType<typeof bootFixtureCore>, first?: (c: AgentCall) => Response | undefined): void {
  agentCalls = [];
  const real = t.fetch.bind(t);
  t.fetch = (url, init, meta) => {
    const c: AgentCall = { method: meta.method.toUpperCase(), path: meta.path, realm: new URL(url, 'http://fixture.invalid').searchParams.get('realm') };
    agentCalls.push(c);
    const own = first?.(c);
    return own ? Promise.resolve(own) : real(url, init, meta);
  };
}
/** The realms the agent calls to `path` sent, in order. */
const realmsOf = (path: string, method = 'GET'): (string | null)[] => agentCalls.filter((c) => c.path === path && c.method === method).map((c) => c.realm);

async function show(o: SkillOpts = {}, path = '/ai/knowledge/skills', realm?: string, computer?: ShownComputer, extra: FixtureRule[] = []) {
  sent = [];
  recordAgentCalls(bootFixtureCore({ rules: [...extra, ...skillRules({ ...o, onSend: (r) => sent.push(r) })], ...(realm !== undefined ? { realm } : {}) }));
  const View = () => <SkillsView computer={computer} />;
  const router = createRouter({ routeTree: createRootRoute({ component: View }), history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  return router;
}
/** One of the person's own skills as the agent lists it. */
const skill = (name: string, over: Partial<SkillFixture> = {}): SkillFixture => ({
  name, description: `About ${name}.`, root_id: 'user', root_dir: USER, rel_dir: name, dir: `${USER}/${name}`, realm: 'global', ...over,
});
/** The computer's agent list, holding these agents. */
const agents = (...names: string[]): FixtureRule => reply(routes.agents, () => answers.ok({ items: names.map((name) => ({ name, provenance: 'shipped' })) }));
const open = (name: string) => show({},`/ai/knowledge/skills?sel=${encodeURIComponent(`${USER}/${name}`)}`);
const sw = () => screen.getByRole('switch', { name: strings['use.switch'] });

afterEach(() => {
  cleanup();
  queryClient.clear();
});

describe('skills list', () => {
  it('lists every skill of this computer and realm with on/off and trust apart, in one read of the whole list', async () => {
    await show();
    const table = await screen.findByRole('table', { name: strings.title });
    const row = (name: string) => within(table).getAllByRole('row').find((r) => within(r).queryAllByText(name).length > 0)!;
    await within(table).findByText('pdf-tools');
    // One state per row: on and off alone where trust asks nothing, else what waits for the person.
    expect(within(row('pdf-tools')).getByText(strings['state.off'])).toBeInTheDocument();
    expect(within(row('deploy-check')).getByText(strings['state.onUntrusted'])).toBeInTheDocument();
    expect(within(row('sql-review')).getByText(strings['state.on'])).toBeInTheDocument();
    expect(within(row('broken')).getByText(strings['state.broken'])).toBeInTheDocument();
    // Under the name what it does; a broken one, which has no words of its own, says why it is there.
    expect(within(row('sql-review')).getByText('Review SQL migrations.')).toBeInTheDocument();
    expect(within(row('broken')).getByText(strings['row.broken'])).toBeInTheDocument();
    // From: the address an install recorded, else what its folder says.
    expect(within(row('sql-review')).getByText('hoody/sql-review')).toBeInTheDocument();
    expect(within(row('pdf-tools')).getByText(strings['from.here'])).toBeInTheDocument();
    expect(within(table).getAllByText(strings['state.shadowed'])).toHaveLength(1);
    expect(lists()).toHaveLength(1);
    expect(lists()[0]!.query.limit).toBe('0');
    expect(realmsOf('/skills')).toEqual([realmsView().selected]);
    expect(toggles()).toHaveLength(0);
  });

  it('All realms, a computer in several realms: reads nothing and asks for a realm', async () => {
    const atlas = fixtureWorld.computers[0]!;
    await show({}, '/ai/knowledge/skills', 'all', undefined, [computerRealms(atlas.id, [fixtureWorld.realms[0]!.id, fixtureWorld.realms[1]!.id])]);
    expect(await screen.findByText(strings['allRealms.title'])).toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });

  it('All realms, a computer in one realm: lists that realm\'s skills, no question', async () => {
    const atlas = fixtureWorld.computers[0]!;
    const r1 = fixtureWorld.realms[0]!.id;
    await show({}, '/ai/knowledge/skills', 'all', undefined, [computerRealms(atlas.id, [r1])]);
    await within(await screen.findByRole('table', { name: strings.title })).findByText('pdf-tools');
    expect(screen.queryByText(strings['allRealms.title'])).toBeNull();
    expect(lists()).toHaveLength(1);
    expect(realmsOf('/skills')).toEqual([r1]);
  });

  it('a failed list read is an error with Try again, never an empty list', async () => {
    await show({ listFails: true });
    await waitFor(() => expect(screen.queryByText(add['empty.title'])).toBeNull());
    expect(await screen.findByRole('button', { name: /try again/i })).toBeInTheDocument();
  });

  const rowNames = (table: HTMLElement) => [...table.querySelectorAll('tbody tr')].map((r) => r.textContent ?? '');

  it('the skills that need the person stand first, and the words over the list show them alone', async () => {
    await show();
    const table = await screen.findByRole('table', { name: strings.title });
    await within(table).findByText('pdf-tools');
    const at = (text: string) => rowNames(table).findIndex((n) => n.includes(text));
    for (const needs of ['broken', 'deploy-check']) for (const rest of ['pdf-tools', 'sql-review']) expect(at(needs), `${needs} before ${rest}`).toBeLessThan(at(rest));
    const words = within(screen.getByRole('group', { name: strings['show.label'] }));
    const counts = words.getAllByRole('button').map((b) => Number(/\d+/.exec(b.textContent ?? '')?.[0]));
    expect(counts[0]).toBeGreaterThan(0);
    expect(counts.slice(1).reduce((a, b) => a + b, 0), 'the kinds add up to all').toBe(counts[0]);
    expect(words.getByRole('button', { name: new RegExp(`^${strings['show.all']}`) })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(words.getByRole('button', { name: new RegExp(`^${strings['show.needs']}`) }));
    await waitFor(() => expect(within(table).queryByText('pdf-tools')).toBeNull());
    expect(rowNames(table)).toHaveLength(2);
    await userEvent.click(words.getByRole('button', { name: new RegExp(`^${strings['show.off']}`) }));
    await waitFor(() => expect(within(table).getByText('pdf-tools')).toBeInTheDocument());
    expect(within(table).queryByText('deploy-check')).toBeNull();
  });

  it('nothing to look at: no word for it over the list', async () => {
    await show({ seed: [skill('notes')] });
    const table = await screen.findByRole('table', { name: strings.title });
    await within(table).findByText('notes');
    expect(screen.queryByRole('button', { name: new RegExp(`^${strings['show.needs']}`) })).toBeNull();
  });

  it('a skill that comes with Hoody has Hoody\'s H in front of its name, the person\'s own does not', async () => {
    await show({ seed: [skill('notes'), skill('release-notes', { root_id: 'bundled', root_dir: '/opt/hoody/skills', dir: '/opt/hoody/skills/release-notes' })] });
    const table = await screen.findByRole('table', { name: strings.title });
    const hasH = (name: string) => within(table).getByText(name).closest('td, th')!.querySelector(`path[d="${HOODY_SIGN_PATH}"]`) !== null;
    await within(table).findByText('release-notes');
    expect([hasH('release-notes'), hasH('notes')]).toEqual([true, false]);
  });
});

describe('adding a skill', () => {
  const menuOf = async () => {
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${add.add}`) }));
    return (await screen.findAllByRole('menuitem')).map((i) => i.textContent ?? '');
  };

  it('one button holds the ways, each with one line; the writer is left out while this computer does not list it', async () => {
    await show({}, undefined, undefined, undefined, [agents('general')]);
    await within(await screen.findByRole('table', { name: strings.title })).findByText('pdf-tools');
    const ways = await menuOf();
    expect(ways).toHaveLength(4);
    for (const [i, way] of (['own', 'link', 'hub', 'import'] as const).entries()) {
      expect(ways[i]).toContain(add[`way.${way}`]);
      expect(ways[i]).toContain(add[`way.${way}.line`]);
    }
    expect(sent.filter((r) => r.method !== 'GET')).toHaveLength(0);
  });

  it('a computer that lists the agent that writes skills offers it: a new chat with that agent', async () => {
    const router = await show({}, undefined, undefined, undefined, [agents('general', 'skills-editor')]);
    await within(await screen.findByRole('table', { name: strings.title })).findByText('pdf-tools');
    await waitFor(() => expect(agentCalls.some((c) => c.path === '/agents')).toBe(true));
    const ways = await menuOf();
    expect(ways).toHaveLength(5);
    expect(ways[4]).toContain(add['way.write.line']);
    await userEvent.click(screen.getByRole('menuitem', { name: new RegExp(add['way.write']) }));
    await waitFor(() => expect(router.state.location.href).toBe('/ai/new?agent=skills-editor'));
  });

  it('no skill yet: says what one is good for and offers every way as a button; the header does not repeat them', async () => {
    await show({ seed: [] }, undefined, undefined, undefined, [agents('skills-editor')]);
    expect(await screen.findByText(add['empty.title'])).toBeInTheDocument();
    expect(screen.getByText(add['empty.body'])).toBeInTheDocument();
    expect(screen.getByText(add['empty.hint'])).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: new RegExp(add['way.write']) })).toHaveAttribute('href', '/ai/new?agent=skills-editor');
    expect(screen.queryByRole('button', { name: new RegExp(`^${add.add}`) })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: new RegExp(add['way.import']) }));
    expect(await screen.findByRole('dialog', { name: strings['imp.title'] })).toBeInTheDocument();
  });
});

describe('on/off (enable ≠ trust)', () => {
  it('what on and trusted mean is a fold under trust, with the way to the trust question (faq-ai) that opens in place', async () => {
    await open('deploy-check');
    await userEvent.click(await screen.findByRole('button', { name: strings['trust.more'] }));
    expect(screen.getByText(strings['trust.moreLine'])).toBeVisible();
    await userEvent.click(await screen.findByRole('link', { name: strings['trust.moreLink'] }));
    await waitFor(() => { for (const part of answerParts(aiStrings['faq.skillTrust.a'])) expect(part).toBeInTheDocument(); });
  });

  it('the switch never says that turning on trusts: off and untrusted, it says trust is decided apart', async () => {
    await show({ seed: [skill('waiting', { disabled: true, trust: { level: 'untrusted', provider: 'skills.sh', ref_source: 'atlas/waiting' } })] }, `/ai/knowledge/skills?sel=${encodeURIComponent(`${USER}/waiting`)}`);
    expect(await screen.findByText(strings['use.untrustedOff'])).toBeInTheDocument();
    expect(sw()).not.toBeChecked();
    expect(screen.queryByText(strings['use.note'])).toBeNull();
  });

  it('an untrusted skill that is on says its instructions are withheld; turning it off sends the value once and never trust', async () => {
    await open('deploy-check');
    expect(await screen.findByText(strings['use.untrustedOn'])).toBeInTheDocument();
    expect(sw()).toBeChecked();
    await userEvent.click(sw());
    await waitFor(() => expect(toggles()).toHaveLength(1));
    expect(toggles()[0]!.path).toBe('/skills/toggle');
    expect(toggles()[0]!.body).toEqual({ name: 'deploy-check', disabled: true });
    await waitFor(() => expect(sw()).not.toBeChecked());
    // Trust is untouched: still not trusted, and no other change was sent.
    expect(screen.getAllByText(strings['trust.untrusted']).length).toBeGreaterThan(0);
    expect(sent.filter((r) => r.method !== 'GET')).toHaveLength(1);
  });

  it('turning an off skill on sends disabled false', async () => {
    await open('pdf-tools');
    await waitFor(() => expect(sw()).not.toBeChecked());
    await userEvent.click(sw());
    await waitFor(() => expect(toggles()).toHaveLength(1));
    expect(toggles()[0]!.body).toEqual({ name: 'pdf-tools', disabled: false });
    await waitFor(() => expect(sw()).toBeChecked());
  });

  it('a shadowed copy and a broken skill have no switch, and say why; the copy in use has it', async () => {
    await show({}, `/ai/knowledge/skills?sel=${encodeURIComponent('/home/ada/projects/my-app/.hoody/skills/release-notes')}`);
    expect(await screen.findByRole('switch', { name: strings['use.switch'] })).toBeInTheDocument();
    cleanup();
    queryClient.clear();
    await open('release-notes');
    expect(await screen.findByText(strings['use.shadowed'].replace('{{where}}', strings['where.project']))).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: strings['use.switch'] })).toBeNull();
    cleanup();
    queryClient.clear();
    await open('broken');
    expect(await screen.findByText(strings['use.broken'])).toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: strings['use.switch'] })).toBeNull();
  });

  it('the folder and the hints stay behind a fold until they are asked for', async () => {
    await open('sql-review');
    const fold = await screen.findByRole('button', { name: new RegExp(strings['facts.title']) });
    expect(fold).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(fold);
    expect(screen.getByText(`${USER}/sql-review`)).toBeVisible();
    expect(screen.getByText(strings['fact.tools'])).toBeVisible();
  });

  it('a broken skill\'s detail says it could not be parsed, never the parser\'s own text', async () => {
    await open('broken');
    expect(await screen.findByText(strings['fact.errorValue'])).toBeInTheDocument();
    expect(screen.queryByText(/missing frontmatter/)).toBeNull();
  });
});

describe('a lost on/off answer', () => {
  it('that did apply is proved by the fresh list (nothing sent again) and ends on, never failed', async () => {
    await show({ lost: true }, `/ai/knowledge/skills?sel=${encodeURIComponent(`${USER}/pdf-tools`)}`);
    await waitFor(() => expect(sw()).not.toBeChecked());
    await userEvent.click(sw());
    await waitFor(() => expect(sw()).toBeChecked());
    await waitFor(() => expect(document.querySelector('[data-outcome="pending"]')).toBeNull());
    expect(document.querySelector('[data-outcome="failed"]')).toBeNull();
    expect(toggles()).toHaveLength(1);
    expect(sw()).not.toBeDisabled();
  });

  it('a list that does not show the value keeps it held (never failed, never sent again); Stop tracking frees it after a warning', async () => {
    await show({ notApplied: true }, `/ai/knowledge/skills?sel=${encodeURIComponent(`${USER}/pdf-tools`)}`);
    await waitFor(() => expect(sw()).not.toBeChecked());
    await userEvent.click(sw());
    const line = await screen.findByRole('alert');
    expect(line).toHaveAttribute('data-outcome', 'pending');
    expect(sw()).toBeDisabled();
    await userEvent.click(within(line).getByRole('button', { name: /check again/i }));
    await waitFor(() => expect(within(screen.getByRole('alert')).getByRole('button', { name: /check again/i })).not.toBeDisabled());
    expect(screen.getByRole('alert')).toHaveAttribute('data-outcome', 'pending');
    expect(toggles()).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: strings['use.dismiss'] }));
    const dlg = await screen.findByRole('alertdialog').catch(() => screen.getByRole('dialog'));
    expect(within(dlg).getByText(strings['use.dismissBody'])).toBeInTheDocument();
    await userEvent.click(within(dlg).getByRole('button', { name: strings['use.dismiss'] }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(sw()).not.toBeDisabled();
    expect(sw()).not.toBeChecked();
    expect(toggles()).toHaveLength(1);
  });

  it('a definite refusal (404 not_found: the skill went meanwhile) is failed, not unknown, and the switch stays usable', async () => {
    await show({ refuse: true }, `/ai/knowledge/skills?sel=${encodeURIComponent(`${USER}/pdf-tools`)}`);
    await waitFor(() => expect(sw()).not.toBeChecked());
    await userEvent.click(sw());
    await waitFor(() => expect(document.querySelector('[data-outcome="failed"]')).not.toBeNull());
    expect(document.querySelector('[data-outcome="pending"]')).toBeNull();
    expect(sw()).not.toBeDisabled();
    expect(sw()).not.toBeChecked();
  });
});

describe('on/off: refusals and switch state', () => {
  it('a 503 service_unavailable is a definite refusal: failed, one POST, the switch usable and unchanged', async () => {
    await show({ busy: true }, `/ai/knowledge/skills?sel=${encodeURIComponent(`${USER}/pdf-tools`)}`);
    await waitFor(() => expect(sw()).not.toBeChecked());
    await userEvent.click(sw());
    await waitFor(() => expect(document.querySelector('[data-outcome="failed"]')).not.toBeNull());
    expect(document.querySelector('[data-outcome="pending"]')).toBeNull();
    expect(toggles()).toHaveLength(1);
    expect(sw()).not.toBeDisabled();
    expect(sw()).not.toBeChecked();
  });

  it('a computer switch never carries a result to the other computer’s skill in the same folder', async () => {
    const other = fixtureWorld.computers.find((c) => c.name === 'borealis')!;
    const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
    await show({}, `/ai/knowledge/skills?sel=${encodeURIComponent(`${USER}/pdf-tools`)}`);
    await waitFor(() => expect(sw()).not.toBeChecked());
    // Both lists read once, so the switch back renders the other computer's cached list at once.
    await act(async () => {
      chooseComputer(other);
    });
    await waitFor(() => expect(lists().some((r) => r.target?.container.id === other.id)).toBe(true));
    await act(async () => {
      chooseComputer(atlas);
    });
    await waitFor(() => expect(sw()).not.toBeChecked());
    await userEvent.click(sw());
    await waitFor(() => expect(document.querySelector('[data-outcome="done"]')).not.toBeNull());
    await act(async () => {
      chooseComputer(other);
    });
    await waitFor(() => expect(sw()).not.toBeChecked());
    expect(document.querySelector('[data-outcome]')).toBeNull();
    expect(toggles()).toHaveLength(1);
  });

  it('two skills hold apart: one held does not lock the other, and Stop tracking on one leaves the other held', async () => {
    await show({ notApplied: true }, `/ai/knowledge/skills?sel=${encodeURIComponent(`${USER}/pdf-tools`)}`);
    await waitFor(() => expect(sw()).not.toBeChecked());
    await userEvent.click(sw());
    await screen.findByRole('alert');
    // An opened skill has the page to itself: the arrow before its name leads back to the list, and there to the other one.
    const go = async (name: string) => {
      await userEvent.click(screen.getByRole('button', { name: fill(place.back, { page: strings.title }) }));
      const table = await screen.findByRole('table', { name: strings.title });
      await userEvent.click(within(table).getAllByRole('row').flatMap((r) => within(r).queryAllByText(name))[0]!);
    };
    await go('deploy-check');
    await waitFor(() => expect(screen.getByRole('heading', { name: 'deploy-check' })).toBeInTheDocument());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(sw()).not.toBeDisabled();
    await userEvent.click(sw());
    await screen.findByRole('alert');
    expect(toggles().map((r) => (r.body as { name: string }).name)).toEqual(['pdf-tools', 'deploy-check']);
    await userEvent.click(screen.getByRole('button', { name: strings['use.dismiss'] }));
    const dlg = await screen.findByRole('alertdialog').catch(() => screen.getByRole('dialog'));
    await userEvent.click(within(dlg).getByRole('button', { name: strings['use.dismiss'] }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    await go('pdf-tools');
    await waitFor(() => expect(screen.getByRole('heading', { name: 'pdf-tools' })).toBeInTheDocument());
    expect(await screen.findByRole('alert')).toHaveAttribute('data-outcome', 'pending');
    expect(sw()).toBeDisabled();
  });
});

// The skill's files. SKILL.md first, read here from the agent; every other file listed with its kind,
// as a plain row: the agent returns only SKILL.md, so a bundled file has no button.
const ATLAS: ShownComputer = { name: 'atlas', handle: 'atlas', running: true, link: { id: 'c-atlas', project_id: 'p1', server_name: 'sg1' } };
const openWith = (name: string, o: SkillOpts = {}, computer: ShownComputer | undefined = ATLAS) =>
  show(o, `/ai/knowledge/skills?sel=${encodeURIComponent(`${USER}/${name}`)}`, undefined, computer);
const fileList = () => screen.findByRole('list', { name: strings['files.title'] });
const sources = () => sent.filter((r) => r.method === 'GET' && r.path === '/skills/source');
const titlesOf = (list: HTMLElement) => within(list).getAllByRole('listitem').map((li) => li.querySelector('[data-mono]')?.textContent);

describe('files in this skill', () => {
  it('lists SKILL.md first, then each file with its kind; the Other files fact is gone; nothing is read yet', async () => {
    await openWith('sql-review');
    const list = await fileList();
    expect(titlesOf(list)).toEqual(['SKILL.md', 'scripts/check.sh', 'rules.md']);
    const row = (title: string) => within(list).getAllByRole('listitem').find((li) => within(li).queryByText(title))!;
    expect(within(row('scripts/check.sh')).getByText(strings['files.kind.shell'])).toBeInTheDocument();
    expect(within(row('rules.md')).getByText(strings['files.kind.md'])).toBeInTheDocument();
    expect(screen.queryByText(strings['files.none'])).toBeNull();
    expect(screen.queryByText('Other files')).toBeNull();
    expect(sources()).toHaveLength(0);
  });

  it('a bundled file is a plain row: no button, no link, nothing read or opened; only SKILL.md has an action', async () => {
    const opened: unknown[] = [];
    const was = window.open;
    window.open = ((...a: unknown[]) => { opened.push(a); return null; }) as typeof window.open;
    try {
      await openWith('sql-review');
      const list = await fileList();
      const row = (title: string) => within(list).getAllByRole('listitem').find((li) => within(li).queryByText(title))!;
      for (const file of ['scripts/check.sh', 'rules.md']) {
        expect(within(row(file)).queryByRole('button'), file).toBeNull();
        expect(within(row(file)).queryByRole('link'), file).toBeNull();
        await userEvent.click(within(row(file)).getByText(file));
      }
      expect(within(list).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual([fill(strings['files.readName'], { file: 'SKILL.md' })]);
      expect(screen.queryByText('Open in viewer')).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(opened).toHaveLength(0);
      expect(sources()).toHaveLength(0);
      expect(document.body.innerHTML).not.toMatch(/https?:\/\/[^"]*sql-review/);
      expect(document.querySelector('a[href*="check.sh"]')).toBeNull();
    } finally {
      window.open = was;
    }
  });

  it('the SKILL.md reader is a read panel: a reading width (md), one line saying what it is, and no footer', async () => {
    await openWith('sql-review');
    await fileList();
    await userEvent.click(screen.getByRole('button', { name: fill(strings['files.readName'], { file: 'SKILL.md' }) }));
    const d = await screen.findByRole('dialog', { name: fill(strings['files.readTitle'], { name: 'sql-review' }) });
    expect((await within(d).findAllByText(/Review SQL migrations\./)).length).toBeGreaterThan(0);
    expect(d.parentElement!.className.split(/\s+/)).toContain('md');
    expect(d).toHaveAccessibleDescription(strings['files.readSub']);
    expect(d.querySelector('footer')).toBeNull();
  });

  it('Read SKILL.md opens the file the agent has (root_dir, rel_dir, this realm) in a reader; its images are not fetched', async () => {
    await openWith('sql-review');
    await fileList();
    await userEvent.click(screen.getByRole('button', { name: fill(strings['files.readName'], { file: 'SKILL.md' }) }));
    const d = await screen.findByRole('dialog', { name: fill(strings['files.readTitle'], { name: 'sql-review' }) });
    expect((await within(d).findAllByText(/Review SQL migrations\./)).length).toBeGreaterThan(0);
    expect(within(d).getByRole('button', { name: /download skill\.md/i })).toBeInTheDocument();
    expect(d.querySelector('img[src*="img.example.com"]')).toBeNull();
    const q = sources();
    expect(q).toHaveLength(1);
    expect(q[0]!.query.root_dir).toBe(USER);
    expect(q[0]!.query.rel_dir).toBe('sql-review');
    // The read goes where the list was read: the same computer and the same realm (core carries the realm, never All).
    const list = lists().find((r) => r.path === '/skills')!;
    expect(q[0]!.target?.container.id).toBe(list.target?.container.id);
    expect(realmsOf(q[0]!.path)).toEqual([realmsView().selected]);
    expect(realmsOf(list.path)[0]).toBe(realmsView().selected);
    expect(toggles()).toHaveLength(0);
  });

  it('each skill reads its own folder: a shadowed copy reads its own SKILL.md, the copy in use reads the other', async () => {
    await show({}, `/ai/knowledge/skills?sel=${encodeURIComponent(`${USER}/release-notes`)}`, undefined, ATLAS);
    await fileList();
    await userEvent.click(screen.getByRole('button', { name: fill(strings['files.readName'], { file: 'SKILL.md' }) }));
    let d = await screen.findByRole('dialog', { name: fill(strings['files.readTitle'], { name: 'release-notes' }) });
    expect((await within(d).findAllByText(/Write release notes from the merged changes\./)).length).toBeGreaterThan(0);
    expect(within(d).queryByText(/The app’s own release notes\./)).toBeNull();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    cleanup();
    queryClient.clear();
    await show({}, `/ai/knowledge/skills?sel=${encodeURIComponent(`${PROJECT}/release-notes`)}`, undefined, ATLAS);
    await fileList();
    await userEvent.click(screen.getByRole('button', { name: fill(strings['files.readName'], { file: 'SKILL.md' }) }));
    d = await screen.findByRole('dialog', { name: fill(strings['files.readTitle'], { name: 'release-notes' }) });
    expect((await within(d).findAllByText(/The app’s own release notes\./)).length).toBeGreaterThan(0);
    expect(within(d).queryByText(/Write release notes from the merged changes\./)).toBeNull();
    expect(sources().map((r) => r.query.root_dir)).toEqual([PROJECT]);
  });

  it('a SKILL.md answer without text says the agent sent none, never an empty file', async () => {
    await openWith('sql-review', { sourceEmpty: true });
    await fileList();
    await userEvent.click(screen.getByRole('button', { name: fill(strings['files.readName'], { file: 'SKILL.md' }) }));
    const d = await screen.findByRole('dialog', { name: fill(strings['files.readTitle'], { name: 'sql-review' }) });
    expect(await within(d).findByText(strings['files.readBad'])).toBeInTheDocument();
    expect(within(d).queryByRole('region', { name: strings['files.readLabel'] })).toBeNull();
    const before = sources().length;
    await userEvent.click(within(d).getByRole('button', { name: strings['files.readAgain'] }));
    await waitFor(() => expect(sources().length).toBeGreaterThan(before));
  });

  it('a computer whose running state is unknown is not called stopped: Read stays open', async () => {
    await openWith('sql-review', {}, { ...ATLAS, running: undefined });
    await fileList();
    expect(screen.queryByText(fill(strings['files.stopped'], { computer: 'atlas' }))).toBeNull();
    expect(screen.getByRole('button', { name: fill(strings['files.readName'], { file: 'SKILL.md' }) })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('a skill with no other files lists SKILL.md and says so', async () => {
    await openWith('pdf-tools');
    const list = await fileList();
    expect(titlesOf(list)).toEqual(['SKILL.md']);
    expect(screen.getByText(strings['files.none'])).toBeInTheDocument();
  });

  it('a broken skill keeps its Error fact and still lists SKILL.md', async () => {
    await openWith('broken');
    const list = await fileList();
    expect(titlesOf(list)).toEqual(['SKILL.md']);
    expect(screen.getByText(strings['fact.errorValue'])).toBeInTheDocument();
  });

  it('a SKILL.md read that fails is an error with Try again in the reader, which reads again', async () => {
    await openWith('sql-review', { sourceFails: true });
    await fileList();
    await userEvent.click(screen.getByRole('button', { name: fill(strings['files.readName'], { file: 'SKILL.md' }) }));
    const d = await screen.findByRole('dialog', { name: fill(strings['files.readTitle'], { name: 'sql-review' }) });
    const retry = await within(d).findByRole('button', { name: /try again/i });
    const before = sources().length;
    await userEvent.click(retry);
    await waitFor(() => expect(sources().length).toBeGreaterThan(before));
  });

  it('a stopped computer says files open while it runs, and Read waits with that reason', async () => {
    await openWith('sql-review', {}, { ...ATLAS, running: false });
    await fileList();
    expect(screen.getAllByText(fill(strings['files.stopped'], { computer: 'atlas' })).length).toBeGreaterThan(0);
    const read = screen.getByRole('button', { name: fill(strings['files.readName'], { file: 'SKILL.md' }) });
    expect(read).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(read);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sources()).toHaveLength(0);
  });
});

// The SKILL.md reader is keyed by computer and realm (SkillsList's key carries both):
// a switch while a read is out never shows the old place's text, and a read on the new place shows its own.
describe('the SKILL.md reader across a computer or realm switch', () => {
  const readBtn = () => screen.getByRole('button', { name: fill(strings['files.readName'], { file: 'SKILL.md' }) });
  const dialog = () => screen.queryByRole('dialog', { name: fill(strings['files.readTitle'], { name: 'sql-review' }) });
  // Each read answers words naming the computer it went to and the realm shown when it was sent (core sends the realm outside
  // the query), held until the test lets it answer.
  function held() {
    const gates: Array<() => void> = [];
    const said = new Map<FixtureRequest, string>();
    const sourceFor = (r: FixtureRequest) => {
      if (!said.has(r)) said.set(r, `Words of ${r.target?.container.id ?? '?'} in ${realmsView().selected}.`);
      return { words: said.get(r)!, wait: new Promise<void>((ok) => { gates.push(ok); }) };
    };
    return { gates, words: (r: FixtureRequest) => said.get(r)!, sourceFor };
  }

  it('a computer switch while SKILL.md is being read: the first computer\'s text never shows; the next read shows the new one\'s', async () => {
    const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
    const other = fixtureWorld.computers.find((c) => c.name === 'borealis')!;
    const h = held();
    await openWith('sql-review', { sourceFor: h.sourceFor });
    await fileList();
    await userEvent.click(readBtn());
    await waitFor(() => expect(sources()).toHaveLength(1));
    const first = sources()[0]!;
    expect(first.target?.container.id).toBe(atlas.id);
    await act(async () => { chooseComputer(other); });
    await waitFor(() => expect(lists().some((r) => r.target?.container.id === other.id)).toBe(true));
    await act(async () => { h.gates[0]!(); await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.queryByText(h.words(first))).toBeNull();
    // The window stays open (its place is in the address) and reads the new computer's file by itself.
    await waitFor(() => expect(sources()).toHaveLength(2));
    const second = sources()[1]!;
    expect(second.target?.container.id).toBe(other.id);
    await act(async () => { h.gates[1]!(); });
    const d = await waitFor(() => { const x = dialog(); if (!x) throw new Error('no reader'); return x; });
    expect((await within(d).findAllByText(h.words(second))).length).toBeGreaterThan(0);
    expect(within(d).queryByText(h.words(first))).toBeNull();
  });

  it('a realm switch while SKILL.md is being read: the first realm\'s text never shows; the next read shows the new one\'s', async () => {
    const A = realmsView().selected;
    const other = fixtureWorld.realms.map((r) => r.id).find((id) => id !== A)!;
    const h = held();
    await openWith('sql-review', { sourceFor: h.sourceFor });
    await fileList();
    await userEvent.click(readBtn());
    await waitFor(() => expect(sources()).toHaveLength(1));
    const first = sources()[0]!;
    const listed = lists().filter((r) => r.path === '/skills').length;
    await act(async () => { setRealm(other); });
    expect(realmsView().selected).toBe(other);
    await waitFor(() => expect(lists().filter((r) => r.path === '/skills').length).toBe(listed + 1));
    await act(async () => { h.gates[0]!(); await new Promise((r) => setTimeout(r, 20)); });
    expect(screen.queryByText(h.words(first))).toBeNull();
    // As above: the open window reads the new realm's file by itself.
    await waitFor(() => expect(sources()).toHaveLength(2));
    const second = sources()[1]!;
    expect(h.words(second)).toContain(other);
    expect(h.words(first)).toContain(A);
    await act(async () => { h.gates[1]!(); });
    const d = await waitFor(() => { const x = dialog(); if (!x) throw new Error('no reader'); return x; });
    expect((await within(d).findAllByText(h.words(second))).length).toBeGreaterThan(0);
    expect(within(d).queryByText(h.words(first))).toBeNull();
  });
});
