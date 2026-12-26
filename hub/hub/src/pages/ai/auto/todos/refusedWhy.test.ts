// A refused Run: the agent's own reason is read from a 409 run_refused only, never from another refusal.
import { describe, expect, it } from 'vitest';
import { hideNamedValues, refusedWhy } from './refusedWhy';

const WHY = 'TODO #4 waits for an answer: answer it first';
const refused = (body: unknown, o: { code?: string; status?: number } = {}) => ({ code: o.code ?? 'run_refused', status: o.status ?? 409, error: { status: o.status ?? 409, data: body } });

describe('refusedWhy', () => {
  it('a run_refused answer gives its message, in either field the agent writes it in', () => {
    expect(refusedWhy(refused({ code: 'run_refused', message: ` ${WHY} ` }))).toBe(WHY);
    expect(refusedWhy(refused({ code: 'run_refused', error: WHY }))).toBe(WHY);
  });

  it('no words, or only the code again: none', () => {
    for (const body of [undefined, null, 'x', [], {}, { message: '  ' }, { message: 7 }, { error: 'run_refused' }]) expect(refusedWhy(refused(body))).toBeNull();
    expect(refusedWhy({ code: 'run_refused', status: 409 })).toBeNull();
  });

  it('another code or status, or no refusal: none, whatever the answer says', () => {
    expect(refusedWhy(refused({ message: 'store: open /x: no such file' }, { code: 'bad_request', status: 400 }))).toBeNull();
    expect(refusedWhy(refused({ message: WHY }, { status: 500 }))).toBeNull();
    expect(refusedWhy(refused({ message: WHY }, { code: '' }))).toBeNull();
    expect(refusedWhy(null)).toBeNull();
  });
});

/** The sign after a login in an address, written apart: no address with a login stands in this file. */
const AT = '@';

describe('hideNamedValues', () => {
  it.each([
    ['start failed: api_key=plum7', 'start failed: api_key=[hidden]'],
    ['MY_API_KEY=plum7, retry', 'MY_API_KEY=[hidden], retry'],
    ['token: plum7 was refused', 'token: [hidden] was refused'],
    ['password="two plums" is wrong', 'password=[hidden] is wrong'],
    ['{"password": "two plums", "port": 80}', '{"password": [hidden], "port": 80}'],
    ['password="two plu', 'password=[hidden]'],
    ['ran tool --token plum7 --port 80', 'ran tool --token [hidden] --port 80'],
    ['Authorization: Bearer plum7 was refused', 'Authorization: [hidden]'],
    ['"Authorization: Basic cGx1bTc=" was refused', '"Authorization: [hidden]" was refused'],
    ['sent Bearer plum7plum7 to it', 'sent Bearer [hidden] to it'],
    [`could not reach postgres://ann:plum7${AT}db.example.com:5432/x`, `could not reach postgres://ann:[hidden]${AT}db.example.com:5432/x`],
    ['GET https://example.com/a?token=plum7&page=2 failed', 'GET https://example.com/a?token=[hidden]&page=2 failed'],
    // A header is hidden whole: whatever its scheme, and every part of it.
    ['Authorization: ApiKey plum7', 'Authorization: [hidden]'],
    ['Proxy-Authorization: Digest username="ann", response="plum7"', 'Proxy-Authorization: [hidden]'],
    ["curl -H 'Authorization: ApiKey plum7' https://example.com failed", "curl -H 'Authorization: [hidden]' https://example.com failed"],
    ['{"authorization": "ApiKey plum7", "port": 80}', '{"authorization": [hidden], "port": 80}'],
    ['Cookie: session=plum7; theme=plum8', 'Cookie: [hidden]'],
    // More names of a credential.
    ['pass=plum7', 'pass=[hidden]'],
    ['PGPASS=plum7', 'PGPASS=[hidden]'],
    ['credential=plum7 was refused', 'credential=[hidden] was refused'],
    ['auth=plum7 was refused', 'auth=[hidden] was refused'],
    ['{"auth": "plum7", "port": 80}', '{"auth": [hidden], "port": 80}'],
    ['SECRET_KEY_BASE=plum7 is too short', 'SECRET_KEY_BASE=[hidden] is too short'],
    ['OPENAI_KEY=plum7 was refused', 'OPENAI_KEY=[hidden] was refused'],
    ['{"STRIPE_KEY": "plum7", "port": 80}', '{"STRIPE_KEY": [hidden], "port": 80}'],
    ['passcode=plum7 was refused', 'passcode=[hidden] was refused'],
    ['PIN=1234 was refused', 'PIN=[hidden] was refused'],
    ['session_id=plum7 has ended', 'session_id=[hidden] has ended'],
    ['the answer was {\\"password\\": \\"two plums\\", \\"port\\": 80}', 'the answer was {\\"password\\": [hidden], \\"port\\": 80}'],
    // A password without quotes: nothing tells where it ends.
    ['password=plum 7, plum; 8 & plum', 'password=[hidden]'],
    ['DB_PASSWORD: plum 7', 'DB_PASSWORD: [hidden]'],
    // Addresses and curl.
    ['GET https://example.com/a?key=plum7&page=2 failed', 'GET https://example.com/a?key=[hidden]&page=2 failed'],
    ['GET https://example.com/a?page=2&X-Sig=plum7 failed', 'GET https://example.com/a?page=2&X-Sig=[hidden] failed'],
    ['GET https://example.com/a?password=plum7&page=2 failed', 'GET https://example.com/a?password=[hidden]&page=2 failed'],
    ['cloning https://plum7@example.com/x failed', 'cloning https://[hidden]@example.com/x failed'],
    [`cloning https://plum7:x-oauth-basic${AT}example.com/x failed`, 'cloning https://[hidden]@example.com/x failed'],
    ['curl -u ann:plum7 https://example.com failed', 'curl -u [hidden] https://example.com failed'],
    ['curl --user "ann:two plums" https://example.com failed', 'curl --user [hidden] https://example.com failed'],
  ])('%s', (said, shown) => {
    expect(hideNamedValues(said)).toBe(shown);
    expect(hideNamedValues(shown)).toBe(shown);
  });

  it.each([
    WHY,
    'open /home/user/.config/token: no such file',
    'open /etc/app/api_key.txt: permission denied',
    'token_file=/etc/app/x is missing',
    'max_tokens: 4096 is too high',
    'the bearer token is missing',
    'the basic plan has no room',
    'https://example.com:8080/a@b did not answer',
    'auth: not signed in',
    'missing credentials: sign in first',
    'bypass=true is not allowed here',
    'the config=/etc/app/x and page=2 are fine',
    'ran it with -u root',
    'sort_key=name and cache_key: page-2 are fine',
    'spin=3 is not an option',
    'PIN: ask the owner for it',
  ])('leaves this as it is: %s', (said) => {
    expect(hideNamedValues(said)).toBe(said);
  });

  it('a long line without a value is read quickly', () => {
    const from = performance.now();
    for (const part of ['token', 'a-', '--x ', 'http://a:', '"', '\\"', 'cookie', '?key', '-u ', 'pass', "'authorization:", 'A_KEY', 'pin', 'session_']) hideNamedValues(part.repeat(300));
    expect(performance.now() - from).toBeLessThan(500);
  });
});
