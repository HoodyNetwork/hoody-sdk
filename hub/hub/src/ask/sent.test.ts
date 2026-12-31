import { expect, it } from 'vitest';
import { mentionsPacked } from '../kit/mention/mention.pure';
import { COMPACTION_SUMMARY_PREFIX } from './conv';
import { sentIn } from './sent';

const user = (text: string, more: Record<string, unknown> = {}) => ({ role: 'user', blocks: [{ kind: 'text', text }], ...more });
const agent = (text: string) => ({ role: 'assistant', blocks: [{ kind: 'text', text }] });

it('holds the messages the person sent, oldest first', () => {
  expect(sentIn({ messages: [user('Run the tests'), agent('Done.'), user('Now fix it')], turn_boundaries: [1] }).map((m) => m.text)).toEqual(['Run the tests', 'Now fix it']);
});

it('leaves out what the agent wrote itself: a summary, a review and a tool result', () => {
  const messages = [
    user(`${COMPACTION_SUMMARY_PREFIX}Earlier we fixed the login.`), agent('Yes.'),
    user('Findings of the review', { provenance: 'auto_review' }), agent('Fixed.'),
    { role: 'user', blocks: [{ kind: 'tool_result', tool_id: 't1' }] },
    user('Deploy it'),
  ];
  expect(sentIn({ messages, turn_boundaries: [1, 3] }).map((m) => m.text)).toEqual(['Deploy it']);
});

it('keeps the list of what a message mentions beside its words, for sending it again', () => {
  const packed = mentionsPacked('Read @Plan', [{ text: '@Plan', kind: 'note', computer: { id: 'c'.repeat(24), name: 'borealis' }, id: 'n1', notebook: 'nb1', name: 'Plan' }]);
  expect(sentIn({ messages: [user(packed), user('Go on')], turn_boundaries: [] })).toEqual([{ text: 'Read @Plan', files: [], sent: packed }, { text: 'Go on', files: [] }]);
});

it('answers an unreadable transcript with nothing', () => {
  expect([sentIn(null), sentIn({}), sentIn({ messages: 'x' })]).toEqual([[], [], []]);
});
