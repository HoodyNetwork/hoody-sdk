// Vitest: the sample's answers come in pieces that join to the whole text, each longer than the one before, with one long pause.
import '@app/fixtures';
import { describe, expect, it } from 'vitest';
import type { BotRow, BotView } from './data';
import fixtures from './fixtures';
import { sampleSaves } from './ready/sampleSeam';
import { piecesOf, sampleAnswer, sampleAsk } from './sampleTalk';

describe('the answer of a sample Bot', () => {
  it.each([0, 1, 2, 3])('answer %i comes in pieces that end at its last letter', (n) => {
    const text = sampleAnswer(n), pieces = piecesOf(text);
    expect(pieces.at(-1)?.to).toBe(text.length);
    expect(pieces.every((p, i) => p.ms > 0 && p.to > (pieces[i - 1]?.to ?? 0))).toBe(true);
  });
  it('the second one asks for an approval, and goes on either way', () => {
    expect([0, 1, 2, 3, 4].map((n) => sampleAsk(n) !== null)).toEqual([false, true, false, false, true]);
    expect(sampleAsk(1)?.allowed).not.toBe(sampleAsk(1)?.refused);
  });
  it('the first one has a pause of a second in it, and is over in a quarter of a minute', () => {
    const ms = piecesOf(sampleAnswer(0)).map((p) => p.ms);
    expect(ms.slice(1).some((x) => x >= 1000)).toBe(true);
    expect(ms.reduce((a, b) => a + b, 0)).toBeLessThan(15_000);
  });
});

describe('a save in the settings of a sample Bot', () => {
  const hub = () => (fixtures.states as unknown as Record<string, { view: { data: Record<string, BotView> }; bots: { data: BotRow[] } }>).wholeHub!;
  const support = () => hub().bots.data.find((r) => r.name === 'Support')!;
  it('stays: its model, a plan\'s too, on the Bot and in the list', () => {
    const { key, model } = support();
    const others = JSON.stringify(hub().bots.data.filter((r) => r.key !== key));
    sampleSaves(key, { model: 'openai/gpt-5', effort: 'high' });
    expect(hub().view.data[key]).toMatchObject({ model: 'openai/gpt-5', effort: 'high' });
    expect(support()).toMatchObject({ model: 'openai/gpt-5', modelSpec: 'openai/gpt-5' });
    sampleSaves(key, { model, backend: 'acp', delegated_model: 'opus' });
    expect(hub().view.data[key]!.lead).toMatchObject({ backend: 'acp', delegatedModel: 'opus' });
    expect(support().modelLabel).toMatch(/Opus/);
    sampleSaves(key, { backend: 'llm' });
    expect(hub().view.data[key]!.lead).toMatchObject({ backend: 'llm' });
    expect(support().modelLabel).not.toMatch(/Opus/);
    expect(JSON.stringify(hub().bots.data.filter((r) => r.key !== key))).toBe(others);
  });
});
