// A picture of Home in its place: its room stands from the first moment, the picture itself (pictures/set.tsx) comes after the page.
// `--k` where it stands says how many page pixels one unit of its size has. All sizes stand here and nowhere else.
import { cx } from '@kit';
import { lazy, Suspense } from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import s from './solid.module.css';

const SIZE = {
  ask: [128, 56],
  bot: [90, 55],
  board: [90, 55],
  script: [90, 55],
  schedule: [84, 55],
  server: [90, 55],
  computer: [88, 55],
} as const;
export type PictureName = keyof typeof SIZE;

const Shown = lazy(() => import('./pictures/set').then((m) => ({ default: m.Shown })));
// Until the picture is there, and where it never comes: a quiet shape in its place, so that no ground stands empty and nothing moves.
const quiet = <span className={s.quiet} />;

export function Picture({ name, className }: { name: PictureName; className?: string }) {
  const [w, h] = SIZE[name];
  return (
    <span className={cx(s.picture, className)} style={{ inlineSize: `calc(${w}px * var(--k, 2))`, blockSize: `calc(${h}px * var(--k, 2))` }} aria-hidden="true">
      <ErrorBoundary fallback={() => quiet}><Suspense fallback={quiet}><Shown name={name} size={SIZE[name]} /></Suspense></ErrorBoundary>
    </span>
  );
}
