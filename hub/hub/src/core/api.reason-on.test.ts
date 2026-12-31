// A secret Hoody API route's refusal through the real api(): core rebuilds it from safe fields only. A route may opt in
// by name (Route.reasonOn) to keep one fixed data.reason word for a listed code; every other field of the refusal's
// data, every other reason and every other code still keep nothing.
import { describe, expect, it } from 'vitest';
import { api, type HubError } from './api';
import { defineRoute } from './routes';
import { boot, onFetch, R1 } from './test/env';

const caught = (p: Promise<unknown>) => p.then(() => null, (x: unknown) => x as HubError);
const refuse = (code: string, data: unknown) => () => ({ status: 409, body: { success: false, error: code, message: 'refused sk-secret', data } });

const opted = defineRoute({ method: 'POST', path: '/reason-on-test', scope: 'realm', body: ['token'], secret: true, codes: ['THING_UNUSABLE', 'OTHER_REFUSAL'], reasonOn: { THING_UNUSABLE: ['thing_off'] } });
const plain = defineRoute({ method: 'POST', path: '/reason-off-test', scope: 'realm', body: ['token'], secret: true, codes: ['THING_UNUSABLE'] });

describe('a secret route keeps only an opted-in data.reason (Route.reasonOn)', () => {
  it('a listed code with a listed reason keeps { reason } and nothing else of the data', async () => {
    boot({ realm: R1 });
    onFetch(refuse('THING_UNUSABLE', { reason: 'thing_off', field: 'answerer.bot_id', echo: 'sk-secret' }));
    const e = await caught(api(opted, { body: { token: 'sk-secret' } }));
    expect(e).toMatchObject({ code: 'THING_UNUSABLE', status: 409 });
    expect(e?.data).toEqual({ reason: 'thing_off' });
    expect(JSON.stringify(e)).not.toContain('sk-secret');
  });

  it('a reason the route does not list keeps no data', async () => {
    boot({ realm: R1 });
    for (const reason of ['other_reason', 'sk-secret', 7, null]) {
      onFetch(refuse('THING_UNUSABLE', { reason }));
      const e = await caught(api(opted, { body: { token: 'sk-secret' } }));
      expect(e?.code).toBe('THING_UNUSABLE');
      expect(e?.data).toBeUndefined();
    }
  });

  it('another listed code keeps no data, even with the same reason', async () => {
    boot({ realm: R1 });
    onFetch(refuse('OTHER_REFUSAL', { reason: 'thing_off' }));
    const e = await caught(api(opted, { body: { token: 'sk-secret' } }));
    expect(e?.code).toBe('OTHER_REFUSAL');
    expect(e?.data).toBeUndefined();
  });

  it('a secret route that does not opt in keeps no data at all', async () => {
    boot({ realm: R1 });
    onFetch(refuse('THING_UNUSABLE', { reason: 'thing_off' }));
    const e = await caught(api(plain, { body: { token: 'sk-secret' } }));
    expect(e?.code).toBe('THING_UNUSABLE');
    expect(e?.data).toBeUndefined();
  });

  it('a secret agent route may opt in too; one that is not secret, or another kit\'s, may not', () => {
    expect(defineRoute({ method: 'POST', path: '/reason-agent-1', scope: 'agent', body: ['token'], secret: ['token'], codes: ['a_code'], reasonOn: { a_code: ['a_reason'] } }).reasonOn).toEqual({ a_code: ['a_reason'] });
    expect(() => defineRoute({ method: 'POST', path: '/reason-agent-2', scope: 'agent', body: ['x'], codes: ['a_code'], reasonOn: { a_code: ['a_reason'] } })).toThrow();
    expect(() => defineRoute({ method: 'POST', path: '/reason-agent-3', scope: 'kit', kit: 'vm', body: ['x'], secret: true, codes: ['a_code'], reasonOn: { a_code: ['a_reason'] } })).toThrow();
  });

  it('the opt-in is only for secret routes, for codes the route lists, with lowercase reason words', () => {
    expect(() => defineRoute({ method: 'POST', path: '/reason-bad-1', scope: 'realm', body: ['x'], codes: ['A_CODE'], reasonOn: { A_CODE: ['a_reason'] } })).toThrow();
    expect(() => defineRoute({ method: 'POST', path: '/reason-bad-2', scope: 'realm', body: ['x'], secret: true, codes: ['A_CODE'], reasonOn: { B_CODE: ['a_reason'] } })).toThrow();
    expect(() => defineRoute({ method: 'POST', path: '/reason-bad-3', scope: 'realm', body: ['x'], secret: true, codes: ['A_CODE'], reasonOn: { A_CODE: ['Not Lowercase'] } })).toThrow();
    expect(() => defineRoute({ method: 'POST', path: '/reason-bad-4', scope: 'realm', body: ['x'], secret: true, codes: ['A_CODE'], reasonOn: { A_CODE: [] } })).toThrow();
  });
});
