import { hostEnv } from '@core';
import s from './pane.module.css';

// Seven block motifs on the same 16-unit grid. The name is present even on an
// archived reply. A rename changes the mark, a change of status never does.
const motifs = [
  ['var(--hx-acc)', 'M8 1l2 5 5 2-5 2-2 5-2-5-5-2 5-2z'],
  ['var(--hx-r-yellow)', 'M8 2l6 6-6 6-6-6zm0 4L6 8l2 2 2-2z'],
  ['var(--hx-verdict-danger)', 'M3 3h10v3H3zm0 5h7v2H3zm0 4h4v2H3z'],
  ['var(--hx-r-orange)', 'M3 8h2v5H3zm4-5h2v10H7zm4 2h2v8h-2z'],
  ['var(--hx-r-teal)', 'M3 3h10v8H8l-4 3v-3H3zm2 3v2h2V6zm4 0v2h2V6z'],
  ['var(--hx-r-green)', 'M3 3h4v4H3zm6 0h4v4H9zm-6 6h4v4H3zm6 0h4v4H9z'],
  ['var(--hx-r-green)', 'M3 3h10v2H3zm0 4h10v2H3zm0 4h7v2H3z'],
] as const;

export function BotMark({ name, size = 'card' }: { name: string; size?: 'card' | 'rail' | 'reply' | 'header' }) {
  if (!hostEnv().browserPage) return null;
  let hash = 0;
  for (const c of name.normalize()) hash = (hash * 33 + c.charCodeAt(0)) >>> 0;
  const [ink, path] = motifs[hash % motifs.length] ?? motifs[0];
  return (
    <svg className={s.botMark} data-size={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path fill="var(--hx-verdict-bg)" d="M0 0h16v13l-3 3H0z" />
      <path fill={ink} d={path} fillRule="evenodd" />
    </svg>
  );
}
