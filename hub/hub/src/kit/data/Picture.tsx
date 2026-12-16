// Picture: a picture that comes from outside the kit's own drawings (a notice's banner), drawn whole: the full width
// of its place, never taller than 240 px, never cropped (`contain`: a banner's own words stay whole), on the quiet
// fill with a hairline frame, so a picture with its own background still has an edge in both themes. The box keeps
// the picture's size before it loads (width and height), so nothing below it moves.
//
// Where there is no picture to draw (`href` null) or it does not load, its words stand in its place, muted
// (`caption`, the caller's sentence: "Picture: <alt>"). A failure holds while the address stays: when the address
// changes (a theme's other variant, another notice, or back again) the new one is tried once, and nothing retries on
// its own. Not focusable, not a live region. The caller builds the address; the kit fetches nothing of its own.
import { useState, type ReactNode } from 'react';
import s from './Picture.module.css';

export interface PictureProps {
  /** The picture's address (the <img> source; never a link), or null where its words are shown instead. */
  href: string | null;
  /** What the picture shows, for a reader (its alt text). */
  alt: string;
  /** Its size in pixels (the box keeps its shape before it loads). */
  width: number;
  /** Requested height within the available space. */
  height: number;
  /** The sentence shown in its place when there is no address or it does not load. */
  caption: string;
}

/** Display an illustration with its alternative text. */
export function Picture({ href, alt, width, height, caption }: PictureProps): ReactNode {
  const [shown, setShown] = useState(href);
  // The address that failed while it was shown (a late error from an address left behind names that one, not this).
  const [failed, setFailed] = useState<string | null>(null);
  // A new address starts afresh: what failed before is tried again once it is asked for again.
  if (shown !== href) {
    setShown(href);
    setFailed(null);
  }
  if (href === null || failed === href) return <p className={s.words}>{caption}</p>;
  return (
    <img
      key={href}
      className={s.picture}
      src={href}
      alt={alt}
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setFailed(href)}
    />
  );
}
