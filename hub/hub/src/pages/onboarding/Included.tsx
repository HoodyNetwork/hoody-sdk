// What both paid servers come with: one quiet line between two hairlines over the offers, moving by itself, slowly and
// without an end. The browser moves it (one transform animation, started once); nothing here runs per frame.
// It stands still while the mouse or the keyboard focus is on it, out of sight, and once the person pressed Pause. Under
// reduced motion or Performance mode, and on paper, it does not move at all: as many features as fit, whole, in one row.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon, IconButton, Row, motionOff, usePerf, useStripEdges, useStrings } from '@kit';
import { FEATURES } from './features';
import s from './arrival.module.css';
import strings from './strings.en.json';

/** How fast the line moves. */
const PX_A_SECOND = 30;
/** The list stands this often in a moving line, one after the other: while it moves by one, the others fill the widest page. */
const COPIES = 3;

/** The person pressed Pause: kept for the visit, on every page that shows the line. */
let pausedForVisit = false;

const Hairline = () => <Row gap={0}><span className={s.rule} /></Row>;

/** Moves the list in `track` without an end while it is there and `stands` is off. The copies that fill the line are made
 *  here, for the eye alone: the page itself holds the list once. `words`: what the list says (a new language starts anew). */
function useMotion(on: boolean, stands: boolean, words: string) {
  const track = useRef<HTMLDivElement>(null);
  const motion = useRef<Animation | null>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const el = track.current;
    const list = el?.firstElementChild;
    if (!on || !el || !list || typeof el.animate !== 'function') return;
    const copies = Array.from({ length: COPIES - 1 }, () => list.cloneNode(true) as Element);
    for (const copy of copies) copy.setAttribute('aria-hidden', 'true');
    el.append(...copies);
    // Against the reading direction: to the left, in Arabic to the right.
    const to = `${getComputedStyle(el).direction === 'rtl' ? '' : '-'}${100 / COPIES}%`;
    const time = () => Math.max(1, (el.offsetWidth / COPIES / PX_A_SECOND) * 1000);
    const run = el.animate({ transform: ['translateX(0)', `translateX(${to})`] }, { duration: time(), iterations: Infinity });
    motion.current = run;
    // Words that change their width (a late font) keep the speed and the place.
    const sized = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => {
      const [was, now] = [Number(run.effect?.getTiming().duration), time()];
      if (!was || Math.abs(was - now) < 1) return;
      const part = (Number(run.currentTime ?? 0) % was) / was;
      run.effect?.updateTiming({ duration: now });
      run.currentTime = part * now;
    });
    sized?.observe(el);
    const seen = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver((entries) => setAway(!entries.at(-1)?.isIntersecting));
    if (el.parentElement) seen?.observe(el.parentElement);
    return () => {
      sized?.disconnect();
      seen?.disconnect();
      // Ending it early is no error: whoever keeps `finished` (the tests' browser does) would report it as one.
      run.finished.catch(() => undefined);
      run.cancel();
      motion.current = null;
      for (const copy of copies) copy.remove();
    };
  }, [on, words]);
  const still = stands || away;
  useEffect(() => {
    if (still) motion.current?.pause();
    else motion.current?.play();
  }, [still, on, words]);
  return track;
}

/** Draw what both offers come with. */
export function Included() {
  const t = useStrings(strings);
  const moves = !(usePerf().on || motionOff());
  const [off, setOff] = useState(pausedForVisit);
  const [held, setHeld] = useState(false);
  const track = useMotion(moves, off || held, t('included.desktop'));
  const { ref: view, fadeClassName } = useStripEdges<HTMLDivElement>(undefined);
  // A hair past its start, a moving line has more on both sides: the kit fades both ends.
  useLayoutEffect(() => {
    const el = view.current;
    if (el) el.scrollLeft = !moves ? 0 : getComputedStyle(el).direction === 'rtl' ? -2 : 2;
  });
  const press = () => {
    pausedForVisit = !off;
    setOff(!off);
    // The press is made with the mouse or the focus on the line: Play moves it at once.
    setHeld(false);
  };
  return (
    <div role="group" aria-label={t('included.label')} data-included={moves ? 'moving' : 'still'}
      onPointerEnter={(e) => setHeld(e.pointerType === 'mouse')} onPointerLeave={() => setHeld(false)}
      onFocus={(e) => setHeld(e.target.matches(':focus-visible'))} onBlur={() => setHeld(false)}>
      <Hairline />
      <Row gap={2}>
        <div ref={view} className={`${s.view} ${fadeClassName}`}>
          <div ref={track} className={moves ? s.track : s.calm}>
            <ul className={s.words}>
              {FEATURES.map(({ icon, word }) => <li key={word}><Icon name={icon} /><b>{t(word)}</b></li>)}
            </ul>
          </div>
        </div>
        {moves && <IconButton size="sm" icon={off ? 'play' : 'pause'} label={t(off ? 'included.play' : 'included.pause')} onPress={press} />}
      </Row>
      <Hairline />
    </div>
  );
}
