// Why a computer's agent could not tell which realms its login may use (503 restriction_unknown, details.cause): the reason reaches
// a page whatever core made of the answer on its way: a read's rejection, a change's unknown outcome, a source's failure, the facts
// of a notice. Real transport and api(); never another code's cause, never a word the agent did not agree on.
import { beforeEach, describe, expect, it } from 'vitest';
import { api, setOtpPrompt } from './api';
import { errorInfo } from './errors';
import { loginCauseOf } from './loginCause';
import { defineRoute } from './routes';
import { SourceError } from './source';
import { boot, onFetch, R1, settle, signIn } from './test/env';

const read = defineRoute({ method: 'GET', path: '/f0c/login-cause', scope: 'agent', codes: ['restriction_unknown'] });
const change = defineRoute({ method: 'POST', path: '/f0c/login-cause', scope: 'agent', body: [], codes: ['restriction_unknown'] });
const answer = (details?: Record<string, unknown>) => ({ status: 503, headers: { 'retry-after': '2' }, body: { code: 'restriction_unknown', message: 'x', ...(details ? { details } : {}) } });
const rejection = async (p: Promise<unknown>): Promise<unknown> => { const r = p.then(() => null, (e: unknown) => e); await settle(); return r; };

describe('loginCauseOf', () => {
  it('reads the two agreed words of this one code; anything else is none', () => {
    const of = (cause: unknown, code = 'restriction_unknown') => loginCauseOf({ status: 503, code, details: { cause } });
    expect(of('login_refused')).toBe('login_refused');
    expect(of('platform_unavailable')).toBe('platform_unavailable');
    for (const x of ['other', '', 1, null, undefined, { cause: 'login_refused' }]) expect(of(x)).toBeNull();
    expect(of('login_refused', 'service_unavailable')).toBeNull();
    for (const x of [null, undefined, 'login_refused', {}, { code: 'restriction_unknown' }, { code: 'restriction_unknown', details: null }]) expect(loginCauseOf(x)).toBeNull();
  });

  it('a failure that a source or a notice rebuilt still says it', () => {
    const e = { status: 503, code: 'restriction_unknown', details: { cause: 'login_refused' } };
    expect(loginCauseOf(new SourceError('server', 'restriction_unknown', 503, { loginCause: 'login_refused' }))).toBe('login_refused');
    expect(errorInfo(e).loginCause).toBe('login_refused');
    expect(loginCauseOf(errorInfo(e))).toBe('login_refused');
    expect(errorInfo({ status: 503, code: 'restriction_unknown' }).loginCause).toBeUndefined();
  });
});

describe('through api()', () => {
  beforeEach(() => { setOtpPrompt(null); boot({ realm: R1 }); signIn(); });

  it.each(['login_refused', 'platform_unavailable'] as const)('%s is kept on a refused read and on a change', async (cause) => {
    onFetch(() => answer({ cause }));
    expect(loginCauseOf(await rejection(api(read, {})))).toBe(cause);
    expect(loginCauseOf(await rejection(api(change, { body: {} })))).toBe(cause);
  });

  it('an older agent\'s answer has none', async () => {
    onFetch(() => answer());
    expect(loginCauseOf(await rejection(api(read, {})))).toBeNull();
    expect(loginCauseOf(await rejection(api(change, { body: {} })))).toBeNull();
  });
});
