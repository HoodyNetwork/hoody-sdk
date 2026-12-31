import { expect, it } from 'vitest';
import { shortAddress } from './OutLink.pure';

it.each([
  ['https://auth.openai.com/codex/device', 'auth.openai.com/codex/device'],
  ['https://claude.ai/oauth/authorize?state=abc#next', 'claude.ai'],
  ['https://example.org/path?x=1', 'example.org'],
  ['https://example.org/path?', 'example.org'],
  ['https://example.org/#part', 'example.org'],
  ['http://user:pass@example.org:8080/path', 'example.org:8080/path'],
  ['https://example.org/0123456789abcdef01234567', ''],
  ['https://example.org/%30123456789abcdef01234567', ''],
  ['https://example.org/?id=0123456789abcdef01234567', ''],
  ['https://example.org/#0123456789abcdef01234567', ''],
  ['https://example.org/', 'example.org'],
  ['not an address', ''],
  ['//example.org/path', ''],
  ['ftp://example.org/', ''],
])('shortAddress(%s) gives %s', (url, shown) => {
  expect(shortAddress(url)).toBe(shown);
});
