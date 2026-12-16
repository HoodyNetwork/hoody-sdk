import { useId } from 'react';

/** A small exploded drawing. The stack is an illustration, never a count of physical hosts. */
export function Machine({ layers = 2, lit = false }: { layers?: number; lit?: boolean }) {
  const prefix = useId();
  const face = 'var(--hx-verdict-bg)';
  const edge = 'var(--hx-verdict-hatch)';
  const light = 'var(--hx-verdict-ink)';
  const signal = 'var(--hx-acc)';
  const start = lit ? signal : light;
  const id = (name: string) => 'url(#' + prefix + name + ')';
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 148 128" fill="none" width="100%">
      <defs>
        <linearGradient id={prefix + 'lid'} x2="0.9" y2="0.6">
          <stop stopColor={start} />
          <stop offset="1" stopColor={lit ? 'var(--hx-acc-edge)' : 'var(--hx-verdict-muted)'} />
        </linearGradient>
        <linearGradient id={prefix + 'plate'}>
          <stop stopColor={edge} />
          <stop offset="0.06" stopColor="var(--hx-verdict-seg)" />
          <stop offset="1" stopColor={face} />
        </linearGradient>
      </defs>
      <path d="M2 79 71 44 146 82 77 118Z" fill={face} opacity=".12" />
      <path d="M10 85 76 118 139 86 M77 122V106 M6 88 143 19 M4 23 143 93" stroke="currentColor" opacity=".22" />
      {Array.from({ length: layers }, (_, i) => (
        <g key={i} transform={'translate(0 ' + (74 - i * 20) + ')'} strokeWidth="1">
          <path d="M19 0 72 -27 129 0V12L77 39 19 11Z" fill={face} stroke={edge} />
          <path d="M19 0 77 28V39L19 11Z" fill={id('plate')} />
          <path d="M77 28 129 0V12L77 39Z" fill={face} />
          <path d="M19 0 72 -27 129 0 77 28Z" fill={i === layers - 1 ? id('lid') : 'var(--hx-verdict-seg)'} stroke={edge} />
          <path d="M19 1 77 29 129 1" stroke={light} opacity=".6" />
          <path d="M23 7 33 12" stroke={signal} strokeWidth="2.5" />
          <path d="M36 13.5 39 15" stroke={light} strokeWidth="2.5" />
          {Array.from({ length: 12 }, (_, j) => <path key={j} d="M0 0v6" transform={'translate(' + (84 + j * 3.6) + ' ' + (27 - j * 1.91) + ')'} stroke={edge} strokeWidth="1.7" />)}
          {Array.from({ length: 7 }, (_, j) => <path key={j} d="M0 0v4" transform={'translate(' + (49 + j * 3.4) + ' ' + (18 - 1 + j * 1.67) + ')'} stroke={edge} strokeWidth="1.5" />)}
          {i === layers - 1 && (
            <g stroke={face}>
              <path d="M27 0 72 -22 120 0 77 23Z" opacity=".25" />
              <path d="M53 1 73 -9 80 -6 73 -2 80 1 87 -3 94 1 74 11 67 7 74 4 67 1 60 4Z" fill={face} stroke="none" />
            </g>
          )}
        </g>
      ))}
    </svg>
  );
}
