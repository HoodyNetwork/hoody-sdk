// A small cut-out picture (a thing without a ground of its own) in the middle of its place, by what one sees of it and not by the edges of its
// file: an arm held out or a clock at the side does not push the thing away from the middle. Left and right the weight of the picture counts,
// above and below its visible edges, so the same space stands over and under it. Every picture covers the same area (layouts/artBox), so a wide
// one looks as large as a tall one. The four numbers are measured on the picture's file and stand beside it (`Seen`): a new file, new numbers.
// The place centres its content and says the size with `--cut`. Decoration: the name beside it says the same.
import type { CSSProperties } from 'react';
import { artBox } from '../layouts/artBox';
import s from './cutout.module.css';

/** A picture's width and height in pixels, and how far it moves to the right and down, in percent of them, to be seen in the middle. */
export type Seen = readonly [width: number, height: number, right: number, down: number];

export function Cutout({ src, seen: [width, height, right, down] }: { src: string; seen: Seen }) {
  const { w, h } = artBox(width / height);
  return <img className={s.cutout} src={src} alt="" decoding="async" draggable={false} style={{ '--cut-w': w.toFixed(3), '--cut-h': h.toFixed(3), '--cut-x': `${right}%`, '--cut-y': `${down}%` } as CSSProperties} />;
}
