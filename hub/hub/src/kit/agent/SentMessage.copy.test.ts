// Vitest: what Copy on the person's own message writes (SentMessage.pure.ts sentCopy): the words the message shows, as typed,
// then its files' names. What went with an "Ask the Agent" request stays under "Context sent", which has a Copy of its own.
import { describe, expect, it } from 'vitest';
import { agentStartText } from '../ask';
import { sentCopy } from './SentMessage.pure';

describe('sentCopy', () => {
  it('a typed message, as typed', () => {
    expect(sentCopy('Fix **this**\n\n  and that')).toBe('Fix **this**\n\n  and that');
  });

  it('its files by name, after the words or alone', () => {
    expect(sentCopy('Look', ['a.png', 'b.txt'])).toBe('Look\na.png\nb.txt');
    expect(sentCopy('', ['a.png'])).toBe('a.png');
    expect(sentCopy('')).toBe('');
  });

  it('an action\'s request: the line the message shows, without the folded instructions and context', () => {
    const sent = agentStartText('Read the rules below.', 'cedar: only you', { title: 'Check who can open these computers', contextLabel: 'access rules' })!;
    expect(sentCopy(sent)).toBe('Check who can open these computers');
  });
});
