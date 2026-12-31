// A chat app's own mark, large and in its own colours: what a card is known by.
import type { ChannelKind } from '../../data';
import { APP_MARKS } from './marks';

export function AppMark({ kind, size, name }: { kind: ChannelKind; size: number; /** Read aloud; absent where the name stands beside it. */ name?: string }) {
  const art = APP_MARKS[kind];
  return (
    <svg width={size} height={size} viewBox={art.box} data-app-mark={kind} {...(name ? { role: 'img', 'aria-label': name } : { 'aria-hidden': true })}>
      {art.paths.map(([fill, d]) => <path key={d} fill={fill} d={d} />)}
    </svg>
  );
}
