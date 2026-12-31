// An answer given while an earlier one is just going out to the Bot: the agent says "sending" for both, and still takes the new one back.
import { expect, test } from 'vitest';
import { createDeck } from './deck';
import { pageOf } from './parse';
import { SAMPLE_MODELS, SampleEngine } from './sampleEngine';
import { flush } from './testRig';
import type { Card, FeedPage, Work, WorkItem } from './types';

const itemOf = ({ id, title }: Pick<Card, 'id' | 'title'>): WorkItem => ({ id, what: 'decided', question: title, value: 'Yes', before: '' });
const before: WorkItem = { id: 'earlier', what: 'decided', question: 'The one before', value: 'Blue', before: '' };

async function answered() {
  const e = new SampleEngine();
  const feed = String(e.create({ name: 'CLI launch', goal: 'Bring it out', folder: '/x', models: SAMPLE_MODELS.auto }).id);
  e.start(feed);
  const page = pageOf(e.cards(feed, 8, 0));
  let revision = page.revision;
  const says = (state: Work['state'], waiting: WorkItem[]): FeedPage => ({
    ...page, revision: ++revision, cards: page.cards.filter((c) => !waiting.some((i) => i.id === c.id)),
    feed: { ...page.feed, work: { state, bot: 'chief', sendsAt: null, trouble: '', waiting, onTheWay: waiting.length + 1, sent: [] } as unknown as Work },
  });
  let n = 0;
  const deck = createDeck({ now: () => 0, newKey: () => `k${++n}`, later: () => () => undefined, ask: async () => ({ ok: false, lost: true }), send: async () => ({ ok: true, card: null, page: null }) });
  deck.receive(says('sending', []));
  const card = page.cards.find((c) => c.kind === 'question')!;
  const key = deck.post(card, { kind: 'own', text: 'Yes', value: 'Yes' })!;
  await flush();
  return { deck, says, card, key };
}

test('Undo stays while the new answer still waits, and goes once it is on its way too', async () => {
  const { deck, says, card, key } = await answered();
  expect(deck.state().takeable?.key).toBe(key);
  deck.receive(says('sending', [itemOf(card)]));
  expect(deck.state().takeable?.key).toBe(key);
  deck.receive(says('waits', [itemOf(card)]));
  expect(deck.state().takeable?.key).toBe(key);
  deck.receive(says('sending', []));
  expect(deck.state().takeable).toBeNull();
});

test('a decision on the Map after it ends its Undo: the agent takes back only what was decided last', async () => {
  const { deck, says, card, key } = await answered();
  deck.receive(says('waits', [itemOf(card)]));
  expect(deck.state().takeable?.key).toBe(key);
  deck.decidedElsewhere('another-place', 'Green');
  expect(deck.state().takeable).toBeNull();
  // The answer itself stands.
  expect(deck.state().given[card.id]?.key).toBe(key);
});

test('another answer that waits does not keep it', async () => {
  const { deck, says } = await answered();
  deck.receive(says('sending', [before]));
  expect(deck.state().takeable).toBeNull();
});
