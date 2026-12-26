// The terminal's error and "didn't answer" blocks when the proxy answered in a computer's place: the reason in words, and
// the way on (the computer, or its permissions) as a link in the action row, unless the page has a way out of its own.
import { afterEach, expect, test } from 'bun:test';
import { SourceError } from '@core';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { FocusRoot, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { ErrorState } from './States';
import { UnreachableState } from './Unreachable';
import strings from './strings.en.json';

const ID = '0c1d2e3f4a5b6c7d8e9f0a1b';
const err = (status: number, code: string) => new SourceError(status === 401 ? 'forbidden' : 'server', code, status, { computer: ID });
const none = () => undefined;

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const draw = async (node: React.ReactNode) => {
  t = await drawTest(<FocusRoot><OverlayHost>{node}</OverlayHost></FocusRoot>, { width: 100, height: 14 });
  return (await t.settle()).replace(/\s+/g, ' ');
};

test('access settings that keep the Hub out: said, never an ended sign-in, with the way to the permissions', async () => {
  const f = await draw(<ErrorState title="Couldn't load the storage" error={err(401, 'AUTH_REQUIRED')} onRetry={none} />);
  expect(f).toContain(strings['err.computerPassword']);
  expect(f).toContain(strings['computer.openAccess']);
  expect(f).not.toContain(strings['err.signedOut']);
});

test('a stopped computer: said, with the way to it', async () => {
  const f = await draw(<UnreachableState computer="atlas" error={err(503, 'COMPUTER_STOPPED')} onRetry={none} />);
  expect(f).toContain(strings['err.computerStopped']);
  expect(f).toContain(strings['computer.open']);
  expect(f).not.toContain(strings['unreach.why']);
});

test('a computer started too often: which change waits, how long, and what still works', async () => {
  const f = await draw(<ErrorState title="Couldn't start atlas" error={{ status: 429, code: 'COMPUTER_START_COOLDOWN', change: true, retryAfter: 47 }} />);
  expect(f).toContain('This computer was started too often. You can start it again in 47 seconds. Stop and pause still work.');
});

test('the page\'s own way out stays the only one, and any other error gets none', async () => {
  const own = await draw(<ErrorState title="Couldn't load it" error={err(503, 'COMPUTER_STOPPED')} onRetry={none} secondary={<Text>Open it here</Text>} />);
  expect(own).toContain('Open it here');
  expect(own).not.toContain(strings['computer.open']);
  t?.renderer.destroy();
  const plain = await draw(<ErrorState title="Couldn't load it" error={new SourceError('server', null, 500)} onRetry={none} />);
  expect(plain).not.toContain(strings['computer.open']);
});
