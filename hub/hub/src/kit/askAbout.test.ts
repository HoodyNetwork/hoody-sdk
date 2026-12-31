// What a sent message says of the one thing it is about: the id whole or not at all, read back from the message in any language.
import { describe, expect, it } from 'vitest';
import { agentStartText, ASK_MAX_TEXT } from './ask.pure';
import { aboutContext, aboutIn, aboutLine, carriesAbout } from './askAbout.pure';

const id = 'c0a7150000000000000000b2~a1b2c3d4e5f6a7b8c9d0e1f7';
const context = aboutContext(id, ['note “Plan”', '', 'Read it: x']);

describe('a message about one thing', () => {
  it('names it by its id on the first line and is read back', () => {
    expect(context).toBe(`Open item ID: ${id}\nnote “Plan”\nRead it: x`);
    const sent = agentStartText('Sum it up', context, { contextLabel: 'Plan' })!;
    expect(carriesAbout(sent, id)).toBe(true);
    expect(aboutIn(['Hello', sent])).toEqual({ id, title: 'Plan' });
  });

  it('the first thing a chat was told stays its thing', () => {
    const other = agentStartText('And this', aboutContext('other', []), { contextLabel: 'Other' })!;
    expect(aboutIn([agentStartText('a', context, { contextLabel: 'Plan' })!, other])?.id).toBe(id);
  });

  it('words a person typed are never taken for it', () => {
    expect(aboutIn([`Open item ID: ${id}`, `Context\nOpen item ID: ${id}`])).toBeNull();
  });

  it('a long context is cut after the id; a message with no room for the id does not carry it', () => {
    const long = agentStartText('x', aboutContext(id, ['y'.repeat(ASK_MAX_TEXT)]), { contextLabel: 'Plan' })!;
    expect(carriesAbout(long, id)).toBe(true);
    const full = agentStartText('x'.repeat(ASK_MAX_TEXT - 60), context, { contextLabel: 'Plan' });
    expect(full === null || !carriesAbout(full, id)).toBe(true);
  });

  it('a title is one line', () => { expect(aboutLine(' a\n b\u2060 ')).toBe('a b'); });
});
