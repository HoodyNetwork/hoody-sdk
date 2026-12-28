// A sheet of paper in its place: whole on a table, closer to its gap in a narrow frame, or as wide as its place. The sheet itself is
// always as large as paper is and is made smaller from outside its frame, so nothing on it moves or breaks anew. The frame has the two
// walls of every page a model wrote (DraftFrame.tsx); in a Hub whose frames let no style count it is a picture instead.
import { motionOff } from '@kit';
import { useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { canMeasure, isBare, knownGap, listenBare, noteGap, type Measured } from '../measured';
import { isCloser, noteCloser } from '../own';
import { useBox } from '../room';
import { LockedFrame, MeasureFrame, framedDraft } from './DraftFrame';
import look from './paper.json';
import { NARROW, PAPER, closer, cutOf, filling, hasGap, pictureOfSheet, whole, wordsInGap, written, type Lies, type Written } from './paper';
import s from './Run.module.css';

/** The sheet is seen whole for so long before it comes closer. */
const WHOLE_MS = 600;
/** After so long it has come (Run.module.css moves it in 800 ms). */
const COMES_MS = 900;

export interface SheetProps extends Pick<Written, 'answer' | 'isGrowing'> {
  html: string;
  title: string;
  /** `table`: small, on a card. `tile`: smaller still, without a table. `width`: opened, as wide as its place. */
  fit: 'table' | 'tile' | 'width';
  /** How far down its gap is, where the agent says it; else it is measured here. */
  gap?: number | undefined;
  /** The card it is on: it comes closer once per card, and only when that card `isHere`. */
  card?: string | undefined;
  isHere?: boolean | undefined;
  /** The answers it can get with the next press; '' for none. */
  ahead?: readonly string[] | undefined;
}
const NOTHING: readonly string[] = [];
/** How large these words stand in the gap of this sheet; undefined: nobody has measured it. */
const sizeOf = (html: string, words: string): number | undefined => knownGap(html)?.sizes[wordsInGap(words)];
const textWith = (html: string, answer: string, size: number | undefined, isGrowing: boolean | undefined): string => framedDraft(written(html, { answer, size, isGrowing, isStill: motionOff() }));

export function Sheet({ html, title, fit, gap: said, card = '', isHere = false, answer, ahead = NOTHING, isGrowing }: SheetProps) {
  const box = useRef<HTMLDivElement>(null);
  const size = useBox(box);
  const { gap, isMeasured, asks, noted } = useGap(html, said, [answer ?? '', ...(isHere ? ahead : [])], fit !== 'tile' && !isGrowing);
  const large = sizeOf(html, answer ?? '');
  const text = useMemo(() => textWith(html, answer ?? '', large, isGrowing), [html, answer, large, isGrowing]);
  const { isNear, comes, rests } = useCloser(card, isHere, fit === 'table' && gap !== undefined && size.w > 0 && size.w < NARROW);
  // Not while it moves: loading would make that jerk. Not before it is known how large they are: each would be loaded twice.
  const isAhead = isHere && rests && isMeasured && size.w > 0;
  const next = useMemo(() => (isAhead ? ahead.filter((x) => x === '' || wordsInGap(x) !== '').map((x) => textWith(html, x, sizeOf(html, x), isGrowing)) : NOTHING), [html, ahead, isAhead, isGrowing]);
  const lies = fit !== 'table' ? filling(size) : isNear && gap !== undefined ? closer(size, gap) : whole(size);
  const cut = fit === 'table' && size.w > 0 ? cutOf(size, lies) : '';
  return (
    <div ref={box} className={fit === 'width' ? s.wide : s.window} data-table={fit === 'table' ? '' : undefined} data-cut={cut || undefined} style={{ ...(fit === 'table' ? { '--table': look.table, '--sheet-cut': look.cut, '--cut-side': `${Math.max(0, lies.x)}px` } : {}), ...(fit === 'width' ? { blockSize: PAPER.h * lies.scale } : {}) } as CSSProperties}>
      {size.w > 0 && <Frames text={text} ahead={next} title={title} lies={lies} isSeen={fit === 'width'} comes={comes} />}
      {size.w > 0 && !isMeasured && <MeasureFrame key={JSON.stringify([html, asks])} html={html} words={asks} onSaid={noted} />}
    </div>
  );
}

interface GapNow {
  gap: number | undefined;
  /** Nothing more is being asked. Else a frame finds it out, with these words, and says it to `noted`. */
  isMeasured: boolean;
  asks: readonly string[];
  noted: (found: Measured | null) => void;
}
/** Where the gap of this sheet is and how large each of `answers` stands in it, looked up once for each. */
function useGap(html: string, said: number | undefined, answers: readonly string[], isAsked: boolean): GapNow {
  const [, look] = useReducer((n: number) => n + 1, 0);
  const isOpen = useMemo(() => isAsked && canMeasure() && hasGap(html), [html, isAsked]);
  const known = isOpen ? knownGap(html) : undefined;
  const asks = [...new Set(answers.map(wordsInGap))].filter((x) => x !== '' && !(known && x in known.sizes));
  const isMeasured = !isOpen || (asks.length === 0 && (said !== undefined || known !== undefined));
  return { gap: said ?? known?.y, isMeasured, asks, noted: (found) => { noteGap(html, asks, found); look(); } };
}

/** Whether the sheet has come closer, and whether it is on its way there. */
function useCloser(card: string, isHere: boolean, isWanted: boolean): { isNear: boolean; comes: boolean; rests: boolean } {
  const [hasCome, setHasCome] = useState(() => isCloser(card));
  const [comes, setComes] = useState(false);
  const isAtOnce = motionOff();
  const waits = isWanted && isHere && !hasCome && !isAtOnce;
  useEffect(() => {
    if (!waits) return undefined;
    const timer = setTimeout(() => {
      noteCloser(card);
      setComes(true);
      setHasCome(true);
    }, WHOLE_MS);
    return () => clearTimeout(timer);
  }, [waits, card]);
  useEffect(() => {
    if (!comes) return undefined;
    const timer = setTimeout(() => setComes(false), COMES_MS);
    return () => clearTimeout(timer);
  }, [comes]);
  return { isNear: isWanted && (hasCome || isAtOnce), comes, rests: !waits && !comes };
}

interface FramesProps {
  text: string;
  /** What the sheet can become with the next press: loaded behind it, so that the press only brings one of them to the front. */
  ahead: readonly string[];
  title: string;
  lies: Lies;
  isSeen: boolean;
  comes: boolean;
}
/** The sheet, and behind it what it was and what it can become. It gives way only when the new one can be seen: the paper is never
 *  empty in between. A frame that changes its place among the others loads anew, so each keeps the one it has. */
function Frames({ text, ahead, title, lies: { x, y, scale }, isSeen, comes }: FramesProps) {
  const [st, setSt] = useState<{ all: readonly string[]; loaded: readonly string[]; shown: string }>({ all: [text], loaded: [], shown: text });
  const isPicture = useSyncExternalStore(listenBare, isBare, isBare);
  const shown = st.loaded.includes(text) ? text : st.shown;
  const all = [...new Set([...st.all, text, ...ahead])].filter((one) => one === text || one === shown || ahead.includes(one));
  if (shown !== st.shown || all.length !== st.all.length || all.some((one, i) => one !== st.all[i])) setSt({ all, loaded: st.loaded.filter((one) => all.includes(one)), shown });
  const loaded = (one: string): void => setSt((was) => (was.loaded.includes(one) ? was : { ...was, loaded: [...was.loaded, one] }));
  return (
    <div className={s.paper} data-comes={comes ? '' : undefined} style={{ inlineSize: PAPER.w, blockSize: PAPER.h, transform: `matrix(${[scale, 0, 0, scale, x, y].join()})` }}>
      {all.map((one) => (isPicture
        ? <Drawn key={one} text={one} title={title} isFront={one === shown} isSeen={isSeen} onLoad={() => loaded(one)} />
        : <LockedFrame key={one} text={one} title={title} isSheet isPicture={!isSeen} isFront={one === shown} onLoad={() => loaded(one)} />))}
    </div>
  );
}

/** The sheet as a picture. */
function Drawn({ text, title, isFront, isSeen, onLoad }: { text: string; title: string; isFront: boolean; isSeen: boolean; onLoad: () => void }) {
  const src = useMemo(() => pictureOfSheet(text), [text]);
  return <img data-front={isFront ? '' : undefined} src={src} alt={isSeen ? title : ''} onLoad={onLoad} />;
}
