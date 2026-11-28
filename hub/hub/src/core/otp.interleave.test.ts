// otp.interleave.test.ts: a late answer of a dismissed 2FA change never closes, replaces or takes over a newer
// change's prompt.
import { describe, expect, it } from 'vitest';
import { api, setOtpPrompt } from './api';
import { cancelOtp, otpCancelled, otpPrompt, otpState, submitOtp } from './otp';
import { defineRoute } from './routes';
import { boot, onFetch, R1, settle } from './test/env';

const change = defineRoute<{ ok?: number }, { name: string }>({ method: 'POST', path: '/auth/tokens/rename', scope: 'base', body: ['name'] });
const settled = <T,>(p: Promise<T>) => p.then((v) => ({ ok: v, e: undefined as unknown }), (e: unknown) => ({ ok: undefined, e }));
type Reply = { status: number; body: unknown };

// Every send without a code is challenged; a send with a code waits until the test answers it (by change name).
function heldReplies(): Map<string, (r: Reply) => void> {
  const waiting = new Map<string, (r: Reply) => void>();
  onFetch((c) => {
    const b = c.body as { name?: string; otp_code?: string } | null;
    if (!b || !b.otp_code) return { status: 403, body: { error: 'OTP_REQUIRED' } };
    return new Promise<Reply>((resolve) => { waiting.set(String(b.name), resolve); });
  });
  return waiting;
}
async function until(f: () => boolean): Promise<void> { for (let i = 0; i < 80 && !f(); i++) await settle(1); }

describe('two challenged changes, the first dismissed while its code is checked', () => {
  async function dismissAThenCheckB() {
    boot({ realm: R1 });
    setOtpPrompt(otpPrompt);
    const waiting = heldReplies();
    const a = settled(api(change, { body: { name: 'a' } }));
    await until(() => otpState().open);
    submitOtp('111111');
    await until(() => waiting.has('a'));
    expect(otpState()).toMatchObject({ open: true, checking: true });
    cancelOtp();
    expect(otpState()).toMatchObject({ open: false, checking: false });
    const b = settled(api(change, { body: { name: 'b' } }));
    await until(() => otpState().open);
    const bId = otpState().id;
    submitOtp('222222');
    await until(() => waiting.has('b'));
    expect(otpState()).toEqual({ open: true, id: bId, retry: false, checking: true });
    return { a, b, bId, waiting };
  }

  it("A's late success leaves B's checking dialog in place; B's own answer closes it", async () => {
    const { a, b, bId, waiting } = await dismissAThenCheckB();
    waiting.get('a')!({ status: 200, body: { ok: 1 } });
    expect((await a).ok).toEqual({ ok: 1 });
    await settle();
    expect(otpState()).toEqual({ open: true, id: bId, retry: false, checking: true });
    waiting.get('b')!({ status: 200, body: { ok: 2 } });
    expect((await b).ok).toEqual({ ok: 2 });
    expect(otpState()).toMatchObject({ open: false, checking: false });
  });

  it("A's late code refusal neither replaces B's prompt with a retry nor reopens one for A", async () => {
    const { a, b, bId, waiting } = await dismissAThenCheckB();
    waiting.get('a')!({ status: 403, body: { error: 'INVALID_OTP_CODE' } });
    const { e } = await a;
    expect(otpCancelled(e)).toBe(true);
    await settle();
    expect(otpState()).toEqual({ open: true, id: bId, retry: false, checking: true });
    waiting.get('b')!({ status: 200, body: { ok: 2 } });
    expect((await b).ok).toEqual({ ok: 2 });
    expect(otpState()).toMatchObject({ open: false, checking: false });
  });

  it("B's own wrong code asks again for B, and A's late answer after that changes nothing", async () => {
    const { a, b, waiting } = await dismissAThenCheckB();
    const bReply = waiting.get('b')!;
    waiting.delete('b');
    bReply({ status: 403, body: { error: 'INVALID_OTP_CODE' } });
    await until(() => otpState().retry);
    const retryState = otpState();
    expect(retryState).toMatchObject({ open: true, retry: true, checking: false });
    waiting.get('a')!({ status: 200, body: { ok: 1 } });
    await a;
    await settle();
    expect(otpState()).toEqual(retryState);
    submitOtp('333333');
    await until(() => waiting.has('b'));
    waiting.get('b')!({ status: 200, body: { ok: 3 } });
    expect((await b).ok).toEqual({ ok: 3 });
    expect(otpState()).toMatchObject({ open: false, checking: false });
  });
});

describe('the prompt alone', () => {
  it('settle and retry are bound to the op that sent the code', async () => {
    boot();
    const A = {}; const B = {};
    const pa = otpPrompt.ask({ retry: false, op: A });
    submitOtp('1');
    await pa;
    cancelOtp();
    const pb = otpPrompt.ask({ retry: false, op: B });
    submitOtp('2');
    await pb;
    otpPrompt.settle?.(A);
    expect(otpState()).toMatchObject({ open: true, checking: true });
    expect(await otpPrompt.ask({ retry: true, op: A })).toBeNull();
    expect(otpState()).toMatchObject({ open: true, checking: true, retry: false });
    otpPrompt.settle?.(B);
    expect(otpState()).toMatchObject({ open: false, checking: false });
    // A dismissed change never reopens the prompt with a retry of its own.
    expect(await otpPrompt.ask({ retry: true, op: A })).toBeNull();
    expect(otpState().open).toBe(false);
  });
});
