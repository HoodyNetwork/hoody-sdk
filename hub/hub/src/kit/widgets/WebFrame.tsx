// A web page inside a card, in its sandboxed frame: a page of the person's own computer on a dashboard. The frame's
// attributes are fixed (FRAME_SANDBOX, allow="", no referrer, lazy): the page gets no camera, microphone, clipboard or
// fullscreen and cannot navigate the Hub, and no message from it is ever read. The card around it holds the way to open
// the page in a tab of its own. Terminal: WebFrame.term.tsx (no frame can exist there).
import { useEffect, useRef, useState } from 'react';
import { cx } from '../controls/Button';
import { useStrings } from '../strings';
import { FRAME_SANDBOX, SLOW_MS } from './WebFrame.pure';
import strings from './WebFrame.strings.en.json';
import s from './WebFrame.module.css';

export interface WebFrameProps {
  /** The page's https address. */
  url: string;
  /** What the page is ("Shop floor"): the frame's accessible name. */
  name: string;
  /** Takes the height of its card's body instead of one of its own. */
  fill?: boolean;
}

/** Show a web page in a card. */
export function WebFrame({ url, name, fill }: WebFrameProps) {
  const t = useStrings(strings);
  const el = useRef<HTMLIFrameElement>(null);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const node = el.current;
    if (!node) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let loaded = false;
    const arm = () => { if (!loaded && timer === null) timer = setTimeout(() => setSlow(true), SLOW_MS); };
    const onLoad = () => {
      loaded = true;
      if (timer !== null) clearTimeout(timer);
      setSlow(false);
    };
    node.addEventListener('load', onLoad);
    // A lazy frame off screen is not loading: the clock starts once it is on screen.
    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) arm(); });
      io.observe(node);
    } else arm();
    return () => {
      node.removeEventListener('load', onLoad);
      io?.disconnect();
      if (timer !== null) clearTimeout(timer);
    };
  }, [url]);
  return (
    <div className={cx(s.box, fill && s.fill)} data-kit="web-frame">
      <iframe ref={el} className={s.frame} src={url} title={t('frame', { name })} sandbox={FRAME_SANDBOX} allow="" referrerPolicy="no-referrer" loading="lazy" />
      {slow && (
        <p className={s.slow} role="status">
          {t('slow')}
        </p>
      )}
    </div>
  );
}
