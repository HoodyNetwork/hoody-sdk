// A small exploded view of a server. The tile above it describes the state, never time or queue position.
// All of the information is in the accompanying text. The drawing has no interactive or live content.
import { useId } from 'react';

export type Scene = 'mail' | 'clock' | 'check' | 'build' | 'ready' | 'computer' | 'key' | 'muted';

const ink = 'var(--hx-ink)';
const paper = 'var(--hx-card)';
const shade = 'var(--hx-btn-plate)';
const light = 'var(--hx-acc)';
const black = 'var(--hx-acc-ink)';

/** Render decorative exploded server artwork matching the arrival stage. */
export function ServerArt({ scene }: { scene: Scene }) {
  const id = useId();
  const running = scene === 'ready';
  const spaced = scene === 'build';
  const muted = scene === 'muted';
  const monitor = running || scene === 'computer';
  return (
    <svg viewBox="0 0 420 248" width="100%" aria-hidden="true" focusable="false" fill="none" stroke={ink} strokeLinejoin="round">
      <defs>
        <pattern id={id} width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill={ink} stroke="none" />
        </pattern>
      </defs>
      <path fill={`url(#${id})`} opacity=".18" stroke="none" d="M36 32H375V218H36Z" />
      <g opacity=".26">
        <path d="M22 137L207 230L394 137M34 172L210 84L385 172M67 100L260 196L347 153M68 153L154 196L355 96" />
        <path d="M78 117v-8h-8m275 81h8v-8M54 153v8h8m291-61h8v8" />
      </g>
      <path d="M104 167L209 220L317 166L211 114Z" fill={ink} opacity=".09" stroke="none" />
      {[0, 1, 2].map(i => (
        <g key={i} transform={`translate(0 ${-i * (spaced ? 34 : 23)})`} strokeWidth="1.6">
          <path d="M118 143L210 189L302 143V162L210 208L118 162Z" fill={paper} />
          <path d="M210 189L302 143V162L210 208Z" fill={shade} />
          <path d="M118 143L210 97L302 143L210 189Z" fill={i === 2 ? paper : shade} />
          <path d="M128 155l6 3v5l-6-3Z" fill={!muted && (i === 2 || running) ? light : ink} stroke={!muted && (i === 2 || running) ? black : ink} />
          <path d="M141 164l23 11m5 2.5 4 2" strokeWidth="2" />
          <path d="M228 185v7m5-9v7m5-10v7m5-9v7m5-10v7m5-9v7m5-10v7" />
        </g>
      ))}
      {monitor ? (
        <g strokeWidth="2">
          <path d="M177 98l19 9 36-18 19 10-38 19-36-18Z" fill={shade} />
          <path d="M209 95V73h20v29l-20 10Z" fill={ink} />
          <path d="M168 17l9-4 88 42v62l-9 5-88-43Z" fill={shade} />
          <path d="M168 17l88 43v62l-88-43Z" fill={paper} />
          <path d="M175 27l74 36v48l-74-36Z" fill={running ? light : shade} />
          {running ? <path d="M198 59l11 16 19-14" stroke={black} strokeWidth="4" /> : <path d="M190 52l9 11-9 3m15 10 15 7" strokeWidth="3" />}
        </g>
      ) : spaced ? (
        <g strokeWidth="1.5">
          <path d="M173 66l37-19 38 19v7l-38 19-37-19Z" fill={ink} />
          <path d="M173 66l37-19 38 19-38 19Z" fill={light} stroke={black} />
          <path d="M194 64l16-8 17 8-16 9Z" stroke={black} />
        </g>
      ) : (
        <g strokeWidth="2">
          <path d="M210 99V80" strokeDasharray="3 4" />
          <path d="M205 99l5-3 5 3-5 3Z" fill={ink} />
          {scene === 'mail' ? (
            <g stroke={black}>
              <path d="M169 29h82v50h-82Z" fill={light} />
              <path d="M169 29l41 29 41-29M169 79l30-28m22 0 30 28" />
            </g>
          ) : scene === 'key' ? (
            <g stroke={black}>
              <path d="M185 30a20 20 0 1 1 24 30l-19 19h-14V67l6-6h6v-6h5l2-2a20 20 0 0 1-10-23Z" fill={light} />
              <circle cx="210" cy="37" r="5" />
            </g>
          ) : scene === 'clock' ? (
            <g stroke={black}>
              <circle cx="210" cy="51" r="29" fill={light} />
              <path d="M210 31v20l14 8" strokeWidth="3" />
            </g>
          ) : scene === 'muted' ? (
            <g stroke={ink} opacity=".6">
              <circle cx="210" cy="51" r="26" fill={shade} />
              <path d="M198 51h24" strokeWidth="3" />
            </g>
          ) : (
            <g stroke={black}>
              <path d="M210 15l28 10v18q0 23-28 36-28-13-28-36V25Z" fill={light} />
              <path d="M196 44l10 10 18-19" strokeWidth="3" />
            </g>
          )}
        </g>
      )}
      <g strokeWidth="1.5">
        <path d="M88 71h16m-8-8v16m219-22h20m-10-10v20m-32 14h10m-5-5v10" />
        {running && <path d="M65 112h28m-14-14v28m253 10h22m-11-11v22M126 40h14m-7-7v14" />}
      </g>
    </svg>
  );
}
