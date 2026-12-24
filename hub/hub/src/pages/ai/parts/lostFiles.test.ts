// Files that went away with a chat's text box, followed while no box of the AI page shows the chat (a Board tile of the same chat
// sends through the same record): said only while they are in no message, and never said of files a message took.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetAttemptsForTests, setAttempts, type SendAttempt } from '@kit/agent/convComposer';
import { lostFiles } from './lostFiles';

const CHAT = 'u1|c1|global|s1', OTHER = 'u1|c1|global|s2';
const send = (next: SendAttempt | null, target = CHAT) => setAttempts(target, (x) => ({ ...x, send: next }));
afterEach(() => { lostFiles.clear(); resetAttemptsForTests(); });

describe('files that went away with the text box, the chat not shown on the AI page', () => {
  it('files in no message: said, until any surface sends a message of this chat without them', () => {
    lostFiles.add(CHAT, true);
    expect(lostFiles.shown(CHAT)).toBe(true);
    expect(lostFiles.shown(OTHER)).toBe(false);
    send({ k: 'sending', text: 'hello' }, OTHER);
    setAttempts(CHAT, (x) => ({ ...x, draft: 'typing' }));
    expect(lostFiles.shown(CHAT)).toBe(true);
    send({ k: 'sending', text: 'hello' });
    send(null);
    expect(lostFiles.shown(CHAT)).toBe(false);
  });

  it('files of a message on its way: said once that message is refused', () => {
    send({ k: 'sending', text: 'continue' });
    lostFiles.add(CHAT, false);
    expect(lostFiles.shown(CHAT)).toBe(false);
    const heard = vi.fn();
    const off = lostFiles.subscribe(heard);
    send({ k: 'notSent', text: 'continue' });
    off();
    expect(lostFiles.shown(CHAT)).toBe(true);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it.each([['taken', null], ['without an answer', { k: 'unknown' }], ['held as sent before', { k: 'unresolved' }]] as const)('files of a message %s are never said to be gone, not even when a later message with the same words is refused', (_n, end) => {
    send({ k: 'sending', text: 'continue' });
    lostFiles.add(CHAT, false);
    const heard = vi.fn();
    const off = lostFiles.subscribe(heard);
    send(end);
    expect(lostFiles.shown(CHAT)).toBe(false);
    // Forgotten at that end, not only at the next send.
    expect(heard).toHaveBeenCalledTimes(1);
    send({ k: 'notSent', text: 'continue' });
    expect(lostFiles.shown(CHAT)).toBe(false);
    send({ k: 'sending', text: 'continue' });
    send({ k: 'notSent', text: 'continue' });
    expect(lostFiles.shown(CHAT)).toBe(false);
    expect(heard).toHaveBeenCalledTimes(1);
    off();
  });

  it('a file added beside a message on its way is in no message: said whatever becomes of that message', () => {
    send({ k: 'sending', text: 'continue' });
    lostFiles.add(CHAT, true);
    expect(lostFiles.shown(CHAT)).toBe(true);
    send(null);
    expect(lostFiles.shown(CHAT)).toBe(true);
  });

  it('files added again end what is said, not what is still on its way', () => {
    send({ k: 'sending', text: 'continue' });
    lostFiles.add(CHAT, false);
    lostFiles.drop(CHAT);
    send({ k: 'notSent', text: 'continue' });
    expect(lostFiles.shown(CHAT)).toBe(true);
    lostFiles.drop(CHAT);
    expect(lostFiles.shown(CHAT)).toBe(false);
  });
});
