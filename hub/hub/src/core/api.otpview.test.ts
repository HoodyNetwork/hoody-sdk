// A second-factor prompt belongs to the page that started the change. When the person has moved to another page by the
// time the API asks for a code (the first ask, or a new one after a refused code), nothing is asked there and nothing more
// is sent: the change ends cancelled, as a closed prompt would end it.
import { beforeEach, describe, expect, it } from 'vitest';
import { api, setOtpPrompt, type HubError } from './api';
import { setView } from './ctx';
import { defineRoute } from './routes';
import { boot, calls, onFetch, R1 } from './test/env';

const startContainer = defineRoute({ method: 'POST', path: '/computers/:id/start', scope: 'realm', body: [] });
let asked = 0;
beforeEach(() => {
  asked = 0;
  setOtpPrompt({ ask: async () => { asked++; return asked > 3 ? null : '123456'; }, settle: () => {}, cancel: () => {} });
});
const outcome = (p: Promise<unknown>): Promise<HubError> => p.then(() => ({}) as HubError, (e: HubError) => e);

describe('a prompt for a code is not shown on another page', () => {
  it('control: the same page still asks and retries with the code', async () => {
    boot({ realm: R1 });
    onFetch((c) => (c.body && c.body.otp_code === '123456' ? { status: 200, body: { ok: 1 } } : { status: 400, body: { error: 'OTP_REQUIRED' } }));
    expect(await api(startContainer, { params: { id: 'c1' } })).toEqual({ ok: 1 });
    expect(asked).toBe(1);
    expect(calls.length).toBe(2);
  });

  it('the page was left before the first ask: no prompt, one send, the change ends cancelled', async () => {
    boot({ realm: R1 });
    onFetch(() => { setView('/elsewhere'); return { status: 400, body: { error: 'OTP_REQUIRED' } }; });
    const e = await outcome(api(startContainer, { params: { id: 'c1' } }));
    expect(asked).toBe(0);
    expect(calls.length).toBe(1);
    expect(e).toMatchObject({ cancelled: true });
  });

  it('the page was left while a code was being checked and a new one is needed: no second ask, no second send', async () => {
    boot({ realm: R1 });
    onFetch((c) => {
      if (c.body && c.body.otp_code) { setView('/elsewhere'); return { status: 400, body: { error: 'INVALID_OTP_CODE' } }; }
      return { status: 400, body: { error: 'OTP_REQUIRED' } };
    });
    const e = await outcome(api(startContainer, { params: { id: 'c1' } }));
    expect(asked).toBe(1);
    expect(calls.length).toBe(2);
    expect(e).toMatchObject({ cancelled: true });
  });
});
