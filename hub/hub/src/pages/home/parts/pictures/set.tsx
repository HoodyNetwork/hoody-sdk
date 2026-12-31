// `Shown` draws one picture into the room Picture.tsx keeps for it, as a cut-out that stands on the ground line of its place.
import type { PictureName } from '../Picture';
import s from '../solid.module.css';
import { FILES } from './files';

export function Shown({ name }: { name: PictureName; size: readonly [number, number] }) {
  return <img className={s.cut} src={FILES[name]} alt="" decoding="async" draggable={false} />;
}
