// Vitest: files that stood at a chat's box when the tab was reloaded (lostFiles.ts, with the kit's kept draft).
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('@core', async (real) => ({ ...(await real<object>()), capture: () => ({ account: 'acc' }) }));
import { attemptsOf, reloadForTests, resetAttemptsForTests, setAttempts } from '@kit/agent/convComposer';
import { lostFiles } from './lostFiles';

const CHAT = 'acc|c1|r1|s1';
const reload = () => { lostFiles.clear(); reloadForTests(); };
beforeEach(() => { sessionStorage.clear(); });
afterEach(() => { lostFiles.clear(); resetAttemptsForTests(); });

it('are said to be gone, beside the words that are there again, until it was read', () => {
  setAttempts(CHAT, (a) => ({ ...a, draft: 'read this' }));
  lostFiles.stand(CHAT, true);
  reload();
  expect(attemptsOf(CHAT).draft).toBe('read this');
  expect(lostFiles.shown(CHAT)).toBe(true);
  expect(lostFiles.shown(CHAT)).toBe(true);
  lostFiles.drop(CHAT);
  expect(lostFiles.shown(CHAT)).toBe(false);
});

it('are said also without any words, and a message sent without them ends it', () => {
  lostFiles.stand(CHAT, true);
  reload();
  expect(lostFiles.shown(CHAT)).toBe(true);
  setAttempts(CHAT, (a) => ({ ...a, send: { k: 'sending', text: 'hello' } }));
  expect(lostFiles.shown(CHAT)).toBe(false);
});

it('taken away again before the reload: nothing is said', () => {
  setAttempts(CHAT, (a) => ({ ...a, draft: 'words alone' }));
  lostFiles.stand(CHAT, true);
  lostFiles.stand(CHAT, false);
  reload();
  expect(lostFiles.shown(CHAT)).toBe(false);
});
