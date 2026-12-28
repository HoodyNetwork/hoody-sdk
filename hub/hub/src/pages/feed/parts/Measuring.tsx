// Looks the finished sheets over before their cards come, one after the other (measured.ts says why). Nothing of it is ever seen: what is
// found goes to the agent, and a card waits for it a moment at most.
import { useCallback, useEffect, useState } from 'react';
import { useFile } from '../data';
import type { Deck } from '../deck';
import { isBareKnown, type Measured, type ToMeasure } from '../measured';
import { MeasureFrame } from './DraftFrame';
import { isSheet } from './paper';

/** A card waits for its sheets so long, from its turn on. Then it comes as it is. */
const WAITS_MS = 2000;

/** `files`: those of the Feed, the first one first. `isSeen`: somebody has the page before them; else there is no hurry. */
export function Measuring({ feed, deck, files, isSeen }: { feed: string; deck: Deck; files: readonly ToMeasure[]; isSeen: boolean }) {
  const file = isSeen ? files[0] : undefined;
  const card = file?.card ?? '';
  useEffect(() => {
    if (card === '') return undefined;
    const timer = setTimeout(() => {
      for (const one of deck.state().toMeasure) if (one.card === card) deck.measured(one.name, null);
    }, WAITS_MS);
    return () => clearTimeout(timer);
  }, [deck, card]);
  const [isAsked, setIsAsked] = useState(isBareKnown);
  if (file) return <One key={file.name} feed={feed} file={file} deck={deck} />;
  // Whether styles count in the frames of this Hub: found out once, with a sheet of nothing.
  return isAsked || !isSeen ? null : <MeasureFrame html="" words={[]} onSaid={() => setIsAsked(true)} />;
}

function One({ feed, file, deck }: { feed: string; file: ToMeasure; deck: Deck }) {
  const { name, card, point, n, sum } = file;
  const { data, isError } = useFile({ feed, card, point, n, sum });
  // Another text by now, or no sheet of paper: there is nothing to say about the one that was asked about.
  const html = data?.same && isSheet(data.content) ? data.content : '';
  const isNothing = isError || (data !== undefined && html === '');
  const says = useCallback((found: Measured | null): void => deck.measured(name, found?.faults ?? null), [deck, name]);
  useEffect(() => { if (isNothing) says(null); }, [isNothing, says]);
  return html === '' ? null : <MeasureFrame html={html} onSaid={says} />;
}
