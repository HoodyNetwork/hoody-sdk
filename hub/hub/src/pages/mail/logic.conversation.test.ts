// The pure rules: who may move mail back to the Inbox, which email a conversation opens on and
// which of its unread emails opening it marks read.
import { describe, expect, it } from 'vitest';
import { batchNeeds, openedMessage, unreadInFolder, type Folder } from './logic';

const m = (messageId: string, folder: Folder, unread = false) => ({ messageId, folder, unread });

describe('Move to Inbox', () => {
  it('is a move: manage and edit rights', () => {
    expect(batchNeeds('inbox')).toEqual({ perm: 'manage', role: 'edit' });
  });
});

describe('a conversation in the reader', () => {
  const msgs = [m('old', 'trash', true), m('mid', 'inbox', true), m('new', 'inbox', true)];
  it('opens the email asked for, else the newest in the folder shown, else the newest', () => {
    expect(openedMessage(msgs, 'inbox', 'old')?.messageId).toBe('old');
    expect(openedMessage(msgs, 'trash', undefined)?.messageId).toBe('old');
    expect(openedMessage(msgs, 'inbox', undefined)?.messageId).toBe('new');
    expect(openedMessage(msgs, 'archive', undefined)?.messageId).toBe('new');
    expect(openedMessage(msgs, undefined, 'gone')?.messageId).toBe('new');
  });
  it("marks the folder's other unread emails read, never the open one or another folder's", () => {
    expect(unreadInFolder(msgs, 'inbox', 'new').map((x) => x.messageId)).toEqual(['mid']);
    expect(unreadInFolder([m('a', 'inbox'), m('b', 'inbox', true)], 'inbox', 'a').map((x) => x.messageId)).toEqual(['b']);
  });
});
