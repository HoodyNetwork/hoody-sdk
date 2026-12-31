// A message sent in a folder's box is taken over by New chat once, for exactly that message, computer, realm and folder, and only for a short time.
import { describe, expect, it } from 'vitest';
import { dropSent, sendInNewChat, takeSent } from './goOn';

const AT = { cid: 'c1', realm: 'r1', folder: '/srv' };

describe('the message handed over', () => {
  it('is taken once', () => {
    sendInNewChat(AT, ' List the ports ', 0);
    expect(takeSent(AT, 'List the ports', 10)).toBe(true);
    expect(takeSent(AT, 'List the ports', 11)).toBe(false);
  });
  it('is not sent for another computer, realm or folder, or other words, and still waits for its own', () => {
    sendInNewChat(AT, 'List the ports', 0);
    expect(takeSent({ ...AT, cid: 'c2' }, 'List the ports', 1)).toBe(false);
    expect(takeSent({ ...AT, realm: 'r2' }, 'List the ports', 1)).toBe(false);
    expect(takeSent({ ...AT, realm: 'all' }, 'List the ports', 1)).toBe(false);
    expect(takeSent({ ...AT, folder: '/home' }, 'List the ports', 1)).toBe(false);
    expect(takeSent(AT, 'An older draft\n\nList the ports', 1)).toBe(false);
    expect(takeSent(AT, 'List the ports', 2)).toBe(true);
  });
  it('is not sent any more once the person changed something first', () => {
    sendInNewChat(AT, 'List the ports', 0);
    dropSent();
    expect(takeSent(AT, 'List the ports', 1)).toBe(false);
  });
  it('is not sent any more after a while', () => {
    sendInNewChat(AT, 'List the ports', 0);
    expect(takeSent(AT, 'List the ports', 60_000)).toBe(false);
    expect(takeSent(AT, 'List the ports', 5)).toBe(false);
  });
});
