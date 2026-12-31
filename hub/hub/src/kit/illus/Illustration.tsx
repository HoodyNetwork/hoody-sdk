// One of the Hub's illustrations: a thing in thick lines and dots, cut out, with one yellow part. Every picture of an empty, waiting,
// failed or done place comes from here, through EmptyState's `icon` (states/EmptyPicture.tsx) or a page's own `art…` (drawings/Drawing.tsx).
// One file each (./*.svg), cut to what one sees, light and dark in the same drawing (by `color-scheme`); loaded only where it is shown.
// Always decoration: the words beside it say the same.
import { FILES } from './files';
import { FRAMES, type IllusName } from './frames';
import s from './Illustration.module.css';

export type { IllusName } from './frames';

/** Its width and height on the page: `px` high, a wide one a little less, so that all of them look equally large. */
export function illusSize(name: IllusName, px: number): readonly [width: number, height: number] {
  const [w, h] = FRAMES[name];
  const high = Math.min(px, (px * 1.25 * h) / w);
  return [Math.round((high * w) / h), Math.round(high)];
}

export interface IllustrationProps {
  name: IllusName;
  /** How high it stands, in page pixels. Its room is free while the file loads, so the words do not move. */
  px: number;
  className?: string;
  /** It stands in an empty place (EmptyPicture). */
  empty?: boolean;
}

export function Illustration({ name, px, className, empty }: IllustrationProps) {
  const [width, height] = illusSize(name, px);
  return <img className={className ? `${s.illus} ${className}` : s.illus} src={FILES[name]} width={width} height={height} alt="" aria-hidden="true" decoding="async" draggable={false} data-illus={name} data-empty-picture={empty ? '' : undefined} data-drawing={empty ? undefined : ''} />;
}
