// Vitest: Antigravity's sign-in assist reads this computer's status again once its sign-in prints OK or FAILED, so a
// sign-in that outlasts the status poll never leaves a stale card beside "signed in".
import { render, screen, waitFor } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import s from '../strings.en.json';
import type { TermApi, TermOwned } from '../api';
import { CALLBACK, MARK_FAILED, MARK_OK, MARK_PASTE, MARK_URL } from '../agyLink';
import { AgySignInAssist } from './Claude';
import { agySpent } from '../flows-agy';

const CMD = "'/usr/local/bin/hoody-claude-acp' agy login";
const GOOGLE = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=1234-abc.apps.googleusercontent.com&response_type=code&scope=openid&state=s123';
const OWNED: TermOwned = { n: 4242, inc: 'i1' };

function mount(lines: string[]) {
  const onEnded = vi.fn();
  const api = { termRaw: async () => ({ ok: true as const, body: `${CMD}\r\n${MARK_URL} ${GOOGLE}\r\n${lines.join('\r\n')}\r\n` }) } as unknown as TermApi;
  render(<AgySignInAssist term={{ owned: OWNED, api }} command={CMD} nap={async () => undefined} held={false} onUnknown={() => undefined} onEnded={onEnded} />);
  return onEnded;
}

describe('Antigravity sign-in: an ended sign-in re-reads status', () => {
  it('OK: status is read again, once', async () => {
    const onEnded = mount([MARK_PASTE, MARK_OK]);
    await waitFor(() => expect(onEnded).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(onEnded).toHaveBeenCalledTimes(1);
  });
  it('FAILED: status is read again too', async () => {
    const onEnded = mount([MARK_PASTE, `${MARK_FAILED} bad_code`]);
    await waitFor(() => expect(onEnded).toHaveBeenCalledTimes(1));
  });
  it('still waiting at the paste prompt: no re-read', async () => {
    const onEnded = mount([MARK_PASTE]);
    await new Promise((r) => setTimeout(r, 50));
    expect(onEnded).not.toHaveBeenCalled();
  });
});

// One code per sign-in run, the field emptied once a code was written, Sign in again after FAILED, and the import
// (no page, no code: only its outcome).
describe('Antigravity sign-in: the code field and Sign in again', () => {
  const LINK = `https://accounts.google.com/o/oauth2/v2/auth?client_id=1234-abc.apps.googleusercontent.com&redirect_uri=${encodeURIComponent(CALLBACK)}&response_type=code&scope=openid&state=s123`;
  const NEXT = LINK.replace('s123', 's456');
  // The terminal's output is what `out.v` holds at each read; writes are recorded.
  // `failAfterWrite`: once anything was written, every read fails (the read before Enter among them).
  function live(initial: string, failAfterWrite = false) {
    const out = { v: initial };
    const writes: string[] = [];
    const api = {
      termRaw: async () => (failAfterWrite && writes.length > 0 ? { ok: false as const, err: { kind: 'failed' as const, code: 'unavailable', status: 503, retryAfter: null, details: {} } } : { ok: true as const, body: out.v }),
      termWrite: async (_o: TermOwned, input: string) => { writes.push(input); return { ok: true as const, body: {} }; },
    } as unknown as TermApi;
    return { out, writes, api };
  }
  const waiting = (url: string) => `${CMD}\r\n${MARK_URL} ${url}\r\n${MARK_PASTE}\r\n`;
  const nap = () => new Promise<void>((r) => setTimeout(r, 2));
  const CODE = '4/0AeanS0abcDEF_ghi';

  it('after a code was sent, a second Send types nothing until a new run prints its own address', async () => {
    const t = live(waiting(LINK));
    render(<AgySignInAssist term={{ owned: OWNED, api: t.api }} command={CMD} nap={nap} held={false} onUnknown={() => undefined} />);
    const u = userEvent.setup();
    const field = () => screen.getByLabelText(s['agy.code']) as HTMLInputElement;
    const send = () => screen.getByRole('button', { name: s['claude.codeSend'] });
    const open = await screen.findByRole('link', { name: s['claude.linkOpen'] });
    expect(open).toHaveAttribute('href', LINK);
    expect(open).toHaveAttribute('target', '_blank');
    expect(open).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('accounts.google.com')).toBeVisible();
    await u.click(screen.getByRole('button', { name: 'Copy link' }));
    expect(await navigator.clipboard.readText()).toBe(LINK);
    expect(t.writes).toEqual([]);
    await u.click(field());
    await u.paste(CODE);
    await u.click(send());
    await waitFor(() => expect(t.writes).toEqual([CODE, '\r']));
    expect(field().value).toBe('');
    expect(screen.getByText(s['agy.codeSent'])).toBeInTheDocument();
    // The same run (its paste line still last): a second code is never typed.
    await u.click(field());
    await u.paste(CODE);
    await u.click(send());
    await new Promise((r) => setTimeout(r, 50));
    expect(t.writes).toEqual([CODE, '\r']);
    // A new run prints a new address: Send works again, and the old run's note is gone.
    t.out.v = `${waiting(LINK)}${MARK_FAILED} bad_code\r\nada@atlas:~$ ${waiting(NEXT)}`;
    await waitFor(() => expect(screen.queryByText(s['agy.codeSent'])).toBeNull());
    await u.click(send());
    await waitFor(() => expect(t.writes).toEqual([CODE, '\r', CODE, '\r']));
  });

  beforeEach(() => { agySpent.delete(OWNED); });
  it('Enter in the field sends the code once and the keyboard stays there; the empty field sends nothing', async () => {
    const t = live(waiting(LINK));
    render(<AgySignInAssist term={{ owned: OWNED, api: t.api }} command={CMD} nap={nap} held={false} onUnknown={() => undefined} />);
    const u = userEvent.setup();
    const field = () => screen.getByLabelText(s['agy.code']) as HTMLInputElement;
    await waitFor(() => expect(screen.getByRole('link', { name: new RegExp(s['claude.linkOpen']) })).toHaveAttribute('href', LINK));
    await u.click(field());
    await u.keyboard('{Enter}');
    await new Promise((r) => setTimeout(r, 50));
    expect(t.writes).toEqual([]);
    await u.paste(CODE);
    await u.keyboard('{Enter}{Enter}');
    await waitFor(() => expect(screen.getByText(s['agy.codeSent'])).toBeInTheDocument());
    expect(t.writes).toEqual([CODE, '\r']);
    expect(field().value).toBe('');
    expect(field()).toHaveFocus();
    // The same run again: Enter sends no second code, as the button.
    await u.paste(CODE);
    await u.keyboard('{Enter}');
    await new Promise((r) => setTimeout(r, 50));
    expect(t.writes).toEqual([CODE, '\r']);
  });
  it('a remounted field keeps Send closed for the run its code went to', async () => {
    const t = live(waiting(LINK));
    const u = userEvent.setup();
    const first = render(<AgySignInAssist term={{ owned: OWNED, api: t.api }} command={CMD} nap={nap} held={false} onUnknown={() => undefined} />);
    await waitFor(() => expect(screen.getByRole('link', { name: new RegExp(s['claude.linkOpen']) })).toHaveAttribute('href', LINK));
    await u.click(screen.getByLabelText(s['agy.code']));
    await u.paste(CODE);
    await u.click(screen.getByRole('button', { name: s['claude.codeSend'] }));
    await waitFor(() => expect(t.writes).toEqual([CODE, '\r']));
    first.unmount();
    // The sign-in is back at its paste prompt for the same run (Enter did not take): a new field sends nothing to it.
    render(<AgySignInAssist term={{ owned: OWNED, api: t.api }} command={CMD} nap={nap} held={false} onUnknown={() => undefined} />);
    await waitFor(() => expect(screen.getByRole('link', { name: new RegExp(s['claude.linkOpen']) })).toHaveAttribute('href', LINK));
    await u.click(screen.getByLabelText(s['agy.code']));
    await u.paste(CODE);
    await u.click(screen.getByRole('button', { name: s['claude.codeSend'] }));
    await new Promise((r) => setTimeout(r, 50));
    expect(t.writes).toEqual([CODE, '\r']);
  });
  it('the read before Enter fails after the code was written: the field is emptied, its words never say press Enter, and a resend types nothing', async () => {
    const t = live(waiting(LINK), true);
    render(<AgySignInAssist term={{ owned: OWNED, api: t.api }} command={CMD} nap={nap} held={false} onUnknown={() => undefined} />);
    const u = userEvent.setup();
    const field = () => screen.getByLabelText(s['agy.code']) as HTMLInputElement;
    await waitFor(() => expect(screen.getByRole('link', { name: new RegExp(s['claude.linkOpen']) })).toHaveAttribute('href', LINK));
    await u.click(field());
    await u.paste(CODE);
    // The send's first read finds the paste prompt; once the code is written, its second read (before Enter) fails.
    await u.click(screen.getByRole('button', { name: s['claude.codeSend'] }));
    await waitFor(() => expect(screen.getByText(s['agy.codeUnread'])).toBeInTheDocument());
    expect(screen.queryByText(s['claude.codeTyped'])).toBeNull();
    expect(s['agy.codeUnread']).not.toMatch(/press enter/i);
    expect(s['agy.codeUnknown']).not.toMatch(/press enter/i);
    expect(t.writes).toEqual([CODE]);
    expect(field().value).toBe('');
    await u.click(screen.getByRole('button', { name: s['claude.codeSend'] }));
    await new Promise((r) => setTimeout(r, 50));
    expect(t.writes).toEqual([CODE]);
  });

  it('FAILED offers Sign in again: it asks the section to type the sign-in again, and the outcome starts over', async () => {
    const t = live(`${waiting(LINK)}${MARK_FAILED} bad_code\r\nada@atlas:~$ `);
    const onRetry = vi.fn(async () => {
      t.out.v = `${t.out.v}${CMD}\r\n`;
      return true;
    });
    render(<AgySignInAssist term={{ owned: OWNED, api: t.api }} command={CMD} nap={nap} held={false} onUnknown={() => undefined} onRetry={onRetry} />);
    const u = userEvent.setup();
    await waitFor(() => expect(screen.getByText(s['agy.signInFailed'])).toBeInTheDocument());
    await u.click(screen.getByRole('button', { name: s['agy.signInAgain'] }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByText(s['agy.signInFailed'])).toBeNull());
    t.out.v = `${t.out.v}${MARK_URL} ${NEXT}\r\n${MARK_PASTE}\r\n`;
    await waitFor(() => expect(screen.getByRole('link', { name: new RegExp(s['claude.linkOpen']) })).toHaveAttribute('href', NEXT));
  });

  it('Sign in again opens Send for the new run even when its address cannot be read', async () => {
    const BAD = 'https://evil.example/o/oauth2/v2/auth?client_id=x';
    const t = live(waiting(BAD));
    const onRetry = vi.fn(async () => {
      t.out.v = `${t.out.v}${MARK_FAILED} bad_code\r\nada@atlas:~$ ${waiting(BAD)}`;
      return true;
    });
    render(<AgySignInAssist term={{ owned: OWNED, api: t.api }} command={CMD} nap={nap} held={false} onUnknown={() => undefined} onRetry={onRetry} />);
    const u = userEvent.setup();
    const send = () => screen.getByRole('button', { name: s['claude.codeSend'] });
    await u.click(screen.getByLabelText(s['agy.code']));
    await u.paste(CODE);
    await u.click(send());
    await waitFor(() => expect(t.writes).toEqual([CODE, '\r']));
    t.out.v = `${t.out.v}${MARK_FAILED} bad_code\r\nada@atlas:~$ `;
    await waitFor(() => expect(screen.getByRole('button', { name: s['agy.signInAgain'] })).toBeInTheDocument());
    await u.click(screen.getByRole('button', { name: s['agy.signInAgain'] }));
    await waitFor(() => expect(screen.queryByText(s['agy.signInFailed'])).toBeNull());
    await u.click(screen.getByLabelText(s['agy.code']));
    await u.paste(CODE);
    await u.click(send());
    await waitFor(() => expect(t.writes).toEqual([CODE, '\r', CODE, '\r']));
  });

  it('import: no page and no code field; its FAILED offers Sign in with Google', async () => {
    const IMPORT = `${CMD} --import`;
    const t = live(`${IMPORT}\r\n`);
    const onRetry = vi.fn(async () => true);
    render(<AgySignInAssist term={{ owned: OWNED, api: t.api }} command={IMPORT} mode="import" nap={nap} held={false} onUnknown={() => undefined} onRetry={onRetry} />);
    expect(screen.getByText(s['agy.importing'])).toBeInTheDocument();
    expect(screen.queryByLabelText(s['agy.code'])).toBeNull();
    t.out.v = `${IMPORT}\r\n${MARK_FAILED} not_found\r\nada@atlas:~$ `;
    await waitFor(() => expect(screen.getByText(s['agy.importFailed'])).toBeInTheDocument());
    await userEvent.setup().click(screen.getByRole('button', { name: s['agy.signInGoogle'] }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

