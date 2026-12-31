// The body of a Bot, painted once for all of them: a silver frame round black glass. Its sign (botShape.ts) is laid on the glass here, so
// every Bot has its figure without a picture of its own. Under 28 px a painted body turns to mud: there the same body stands drawn.
import { useId, type ReactNode } from 'react';
import { ART } from './botArt';

/** `full`: the painted figure, from 28 px. `small`: drawn, 24 px. `mini`: its head alone, drawn, 20 px and less. */
export type BodyForm = 'full' | 'small' | 'mini';
/* The silver of the painted frame, from its top to its foot, and its outline. The same on light and on dark. */
const SILVER = <><stop offset="0" stopColor="#f6f8f9" /><stop offset=".55" stopColor="#c3cad0" /><stop offset="1" stopColor="#8e979f" /></>;
const GLASS = '#101214', EDGE = '#6d7680', YELLOW = '#ef2';

/** The b of the official Bot, on the 16 squares of a sign. */
export const B = [YELLOW, 'M2.5 2.5h2.2v3.3h6.6V8H4.7v3.3H2.5zM11.3 8h2.2v3.3h-2.2zM4.7 11.3h6.6v2.2H4.7z'] as const;

function drawn(form: 'small' | 'mini', id: string): readonly [box: number, body: ReactNode, sign: string] {
  const silver = <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">{SILVER}</linearGradient></defs>;
  if (form === 'mini') return [20, <>{silver}<rect x=".3" y=".3" width="19.4" height="19.4" rx="4" fill={`url(#${id})`} stroke={EDGE} strokeWidth=".6" /><rect x="2" y="2" width="16" height="16" rx="2.4" fill={GLASS} /></>, 'translate(2.8 2.8) scale(.9)'];
  return [24, <>{silver}
    <g fill="#1d2023" stroke="#8b949d" strokeWidth=".6"><rect x=".4" y="7.4" width="4" height="6.4" rx="1.6" /><rect x="19.6" y="7.4" width="4" height="6.4" rx="1.6" /><path d="M5 22.9v-1.4c0-1.3.8-2.2 2-2.2h2c1.2 0 2 .9 2 2.2v1.4zM13 22.9v-1.4c0-1.3.8-2.2 2-2.2h2c1.2 0 2 .9 2 2.2v1.4z" /></g>
    <path d="M5 23.3h6M13 23.3h6" stroke={YELLOW} strokeWidth=".9" />
    <rect x="2.3" y=".3" width="19.4" height="18.6" rx="3.4" fill={`url(#${id})`} stroke={EDGE} strokeWidth=".5" /><rect x="4" y="1.9" width="16" height="15.2" rx="2" fill={GLASS} />
  </>, 'translate(4.9 2.4) scale(.89)'];
}

/** The figure as one picture; it fills the box it stands in. Decorative: the name stands beside it. */
export function BotBody({ sign: [ink, path], form, className, size }: { sign: readonly [ink: string, path: string, ...more: string[]]; form: BodyForm; className?: string | undefined; /** Told to the page as data-size, for the style of who shows it. */ size?: string }) {
  const id = useId();
  if (form !== 'full') {
    const [box, body, at] = drawn(form, id);
    return <svg className={className} viewBox={`0 0 ${box} ${box}`} aria-hidden="true" focusable="false" data-bot-body={form} data-size={size}>{body}<path transform={at} fill={ink} fillRule="evenodd" d={path} /></svg>;
  }
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true" focusable="false" data-bot-body={form} data-size={size}>
      <rect {...ART.glass} rx="4" fill={GLASS} />
      <image href={ART.src} width="100" height="100" />
      <g transform={ART.at}>
        <path d={path} fill="none" stroke={ink} strokeWidth="1.1" strokeLinejoin="round" opacity=".16" />
        <path d={path} fill={ink} fillRule="evenodd" />
      </g>
    </svg>
  );
}
