// Vitest: which realm a new Bot is made in. With All realms selected the create cannot name `all` (no
// Bot lives there, core refuses it unsent): it makes a Global Bot (realm=global), which any computer can hold, one in no
// realm too. With one realm selected the Bot is made in that realm, as before.
import { AGENT, R1, TARGET, boot, calls, onFetch } from '@core/test/env';
import { beforeEach, describe, expect, it } from 'vitest';
import { createBotFlow, newBotRealm, registerTargets, type NewBotVars } from './data';

const vars: NewBotVars = { name: 'Support', computerId: 'c1', model: 'hoody-ai/hoody-free', instructions: '', withLink: false, label: '', yolo: true };
const made = (realm: string, follows: Record<string, unknown> = { workers_follow_bot: true }) => ({ status: 200, body: { id: 'support', realm, uid: 'u-1', ...follows } });

describe('New Bot: the realm it is made in', () => {
  beforeEach(() => registerTargets([{ id: 'c1', project_id: TARGET.project.id, server_name: TARGET.container.server_name ?? '' }]));

  it('with All realms selected the create is sent once, as a Global Bot', async () => {
    boot({ realm: 'all' });
    onFetch(() => made('global'));
    const r = await createBotFlow(vars);
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([`POST ${AGENT}/bots?realm=global`]);
    expect(r).toMatchObject({ state: 'done', botKey: 'c1~global~support' });
  });

  it('with one realm selected the Bot is made in that realm', async () => {
    boot({ realm: R1 });
    onFetch(() => made(R1));
    const r = await createBotFlow(vars);
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([`POST ${AGENT}/bots?realm=${R1}`]);
    expect(r.botKey).toBe(`c1~${R1}~support`);
  });

  it("with All realms and a link, the Global Bot's link and key go to the base host (a Global Bot URL is base only)", async () => {
    boot({ realm: 'all' });
    onFetch((c) =>
      c.url.startsWith(AGENT) ? made('global')
      : c.url.endsWith('/bot-urls') ? { status: 201, body: { data: { id: 'l-1', label: 'support', url: 'https://x.example/', status: 'active', keys: [] } } }
      : { status: 201, body: { data: { key: { id: 'bk_000000000000000000000001', name: 'default' }, secret: 'sk-secret-1', curl: '' } } });
    const r = await createBotFlow({ ...vars, withLink: true, label: 'support' });
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([`POST ${AGENT}/bots?realm=global`, 'POST /api/v1/bot-urls', 'POST /api/v1/bot-urls/l-1/keys']);
    expect(calls[1]?.body).toMatchObject({ computer_id: 'c1', bot: { realm: 'global', id: 'support', uid: 'u-1' } });
    expect(r).toMatchObject({ state: 'done', secret: 'sk-secret-1' });
  });

  it('the rule: All realms names Global; one realm is left to the call (the captured realm)', () => {
    expect(newBotRealm('all')).toBe('global');
    expect(newBotRealm(R1)).toBeUndefined();
  });
});

describe('New Bot on an agent older than "helpers follow the Bot"', () => {
  beforeEach(() => registerTargets([{ id: 'c1', project_id: TARGET.project.id, server_name: TARGET.container.server_name ?? '' }]));
  const end = { state: 'done', botKey: `c1~${R1}~support`, name: 'Support', link: null, secret: null };
  /** What was sent after the create, once the end says nothing more than that the Bot is made. */
  const sent = async (over: Partial<NewBotVars>, follows: Record<string, unknown> = {}) => {
    boot({ realm: R1 });
    onFetch((c) => made(R1, c.method === 'PATCH' ? { worker_delegated_agent: '', worker_thinking: '', ...c.body } : follows));
    expect(await createBotFlow({ ...vars, ...over })).toEqual(end);
    return calls.slice(1);
  };

  it.each(['hoody-ai/hoody-free', 'anthropic/claude-sonnet-5-6'])('its helpers get the Bot\'s model by a second call: %s', async (model) => {
    const [set, ...more] = await sent({ model });
    expect(more).toEqual([]);
    expect(set?.method).toBe('PATCH');
    expect(new URL(set!.url).pathname).toBe('/api/v1/agent/bots/support');
    expect(Object.fromEntries(new URL(set!.url).searchParams)).toMatchObject({ expect_uid: 'u-1', realm: R1 });
    expect(set?.body).toEqual({ worker_backend: 'llm', allowed_worker_backends: ['llm'], worker_model: model });
  });

  it('nothing more is sent when the helpers were given a model, for a combined model, or when the agent says that they follow', async () => {
    expect(await sent({ helpers: 'hoody-ai/hoody-free' })).toEqual([]);
    expect(await sent({ model: 'fusion/best-of-three' })).toEqual([]);
    expect(await sent({}, { workers_follow_bot: true })).toEqual([]);
  });

  it.each([
    ['refused', { status: 422, body: { code: 'validation_error' } }],
    ['without an answer the Hub can read', { status: 502, body: {} }],
    ['answered with a Bot that does not hold it', made(R1, { worker_model: '' })],
  ])('the second call %s: the Bot is made, it is sent once, and the end says that its helpers may run on another model', async (_n, answer) => {
    boot({ realm: R1 });
    onFetch((c) => (c.method === 'PATCH' ? answer : made(R1, {})));
    expect(await createBotFlow(vars)).toEqual({ ...end, helpersUnset: true });
    expect(calls.map((c) => c.method)).toEqual(['POST', 'PATCH']);
  });
});
