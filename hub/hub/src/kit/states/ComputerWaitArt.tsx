// The computer of ComputerWait: the drawn one (kit/illus/computer.svg) and the small sign, with a screen and a lamp that are at work.
// Only the screen moves, in steps of its own dots: it looks for the computer, goes off and on, then the H and the programs light up.
import { memo } from 'react';
import type { WaitStep } from './waiting.pure';
import s from './ComputerWait.module.css';

/** Each digit is a dot's size; all dots of one size are one path. */
function dots(rows: readonly string[], x: number, y: number, pitch: number, grain: number) {
  const by = new Map<string, string>();
  rows.forEach((row, j) => [...row].forEach((size, i) => {
    if (size !== '0') by.set(size, `${by.get(size) ?? ''}M${x + i * pitch} ${y + j * pitch}h.01`);
  }));
  return [...by].map(([size, d]) => <path key={size} strokeWidth={(Number(size) * grain).toFixed(2)} d={d} />);
}

const keyCap = (x: number, y: number, w: number): string => `M${x} ${y}h${w}q3.4 0 .8 1.95l-4.8 3.6q-2.6 1.95 -6.4 1.95h-${w}q-3.4 0 -.8-1.95l4.8-3.6q2.6-1.95 6.4-1.95Z`;
const keyboard = (): string => [
  ...Array.from({ length: 8 }, (_, i) => keyCap(85.3 + i * 24, 181.25, 7.8)),
  keyCap(67.3, 194.75, 13.8),
  ...Array.from({ length: 5 }, (_, i) => keyCap(97.3 + i * 24, 194.75, 7.8)),
  ...[49.3, 70.8, 92.3, 176.8, 198.3, 219.8].map((x) => keyCap(x, 208.25, 5.3)),
  keyCap(113.8, 208.25, 46.8),
].join('');

const SHELL = 'M95.6 40.8L127.6 16.8A14 14 0 0 1 136 14H288A14 14 0 0 1 302 28V164.5A14 14 0 0 1 296.4 175.7L220 233A5 5 0 0 1 217 234H23A5 5 0 0 1 18 229V226A5 5 0 0 1 20 222L80 177A5 5 0 0 1 83 176H90V52A14 14 0 0 1 95.6 40.8Z';

/** What never changes of the drawn one, under the screen's own picture. */
const Case = memo(function Case() {
  return (
    <>
      <g stroke="currentColor" strokeWidth="2.4">
        <path d={SHELL} className={s.side} stroke="none" />
        <path d="M265.899 42.101L297.899 18.101" />
        <path d="M90 176V52A14 14 0 0 1 104 38H256A14 14 0 0 1 270 52V176Z" className={s.face} stroke="none" />
        <path d="M95.6 40.8A14 14 0 0 1 104 38H256A14 14 0 0 1 270 52V176" strokeWidth="3.2" />
        <path d="M277 61V92M283 56.5V87.5M289 52V83M295 47.5V78.5" />
        <path d="M133 22l-10.8 8.1M144 22l-10.8 8.1M155 22l-10.8 8.1M166 22l-10.8 8.1M177 22l-10.8 8.1M188 22l-10.8 8.1" strokeWidth="2.6" />
        <g opacity=".65">{dots(['0022', '0222', '3222', '3322', '4333', '4433', '4443', '5444', '5554', '665', '6'], 277, 106, 6, 0.6)}</g>
        <path className={s.glass} d="M180 51C206 51 229 52 241 53.5Q253 55 254.5 67C257 87 257 118 254.5 138Q253 150 241 151.5C229 153 206 154 180 154C154 154 131 153 119 151.5Q107 150 105.5 138C103 118 103 87 105.5 67Q107 55 119 53.5C131 52 154 51 180 51Z" />
        <path d="M20 222L80 177A5 5 0 0 1 83 176H277A5 5 0 0 1 280.536 177.464L220.536 222.464L217 226H23Z" className={s.dark} stroke="none" />
        <path d="M280.536 177.464L220.536 222.464" />
        <rect x="18" y="221" width="204" height="13" rx="5" className={s.face} stroke="none" />
        <path d="M20 222A5 5 0 0 1 23 221H217A5 5 0 0 1 222 226V229A5 5 0 0 1 220 233" />
        <path d="M104 176v-7.5a4 4 0 0 1 4-4h24a4 4 0 0 1 4 4v7.5M224 176v-7.5a4 4 0 0 1 4-4h24a4 4 0 0 1 4 4v7.5" className={s.side} />
        <path d="M112 164.5V176M248 164.5V176" strokeWidth="2.2" />
        <path d="M90 176H277A5 5 0 0 1 282 181V186.5" strokeWidth="3.2" />
        <path d={SHELL} strokeWidth="3.2" />
        <path d={keyboard()} className={s.keys} strokeWidth="2" />
        <path d={keyCap(217.3, 194.75, 25.8)} className={s.enter} strokeWidth="2" />
      </g>
      <g className={s.shade}>{dots(['2', '3', '32', '33', '33', '433', '443', '444', '544', '5544', '5554', '6555', '66555', '6665554433322222'], 114, 65, 6, 0.6)}</g>
    </>
  );
});

// Both screens are 130 by 90. The small one has fewer and larger dots, so that they stay dots.
const ECHO = {
  big: [
    'M49 34h.01M45 45h.01M49 56h.01M81 34h.01M85 45h.01M81 56h.01',
    'M39 23h.01M33 34h.01M31 45h.01M33 56h.01M39 67h.01M91 23h.01M97 34h.01M99 45h.01M97 56h.01M91 67h.01',
    'M28 15h.01M22 25h.01M18 35h.01M17 45h.01M18 55h.01M22 65h.01M28 75h.01M102 15h.01M108 25h.01M112 35h.01M113 45h.01M112 55h.01M108 65h.01M102 75h.01',
  ],
  small: ['M43 45h.01M87 45h.01', 'M26 29h.01M21 45h.01M26 61h.01M104 29h.01M109 45h.01M104 61h.01'],
} as const;
const BOOT = {
  big: ['2344556554432', '3445666665443', '4456677766544', '4566777776654', '5667778777665', '4566777776654', '4456677766544', '3445666665443', '2344556554432'],
  small: ['4567654', '5678765', '6789876', '5678765', '4567654'],
} as const;
const SIGN = ['M30.5 10.5h13.8V45H30.5Z', 'M30.5 58.8h13.8v20.7H30.5Z', 'M44.3 45h41.4v13.8H44.3Z', 'M85.7 58.8h13.8v20.7H85.7Z', 'M85.7 10.5h13.8V45H85.7Z'] as const;
const APPS = {
  big: ['M96 13h20v18H96ZM100 19h12v8h-12Z', 'M96 36h8v8h-8ZM108 36h8v8h-8ZM96 48h8v8h-8ZM108 48h8v8h-8Z', 'M96 62h20v4H96ZM96 69h20v4H96ZM96 76h13v4H96Z'],
  small: ['M101 11h17v15H101Z', 'M101 32h17v15H101Z'],
} as const;

function Screen({ step, size }: { step: WaitStep; size: 'big' | 'small' }) {
  const small = size === 'small';
  if (step === 'reach') {
    return (
      <>
        <circle cx="65" cy="45" r={small ? 8 : 6} />
        <g stroke="currentColor" fill="none">{ECHO[size].map((d, i) => <path key={d} className={s.echo} strokeWidth={(small ? 12 : 8) - 1.5 * i} d={d} />)}</g>
      </>
    );
  }
  if (step === 'restart') {
    const rows = BOOT[size], pitch = 90 / rows.length, x = 65 - ((rows[0].length - 1) * pitch) / 2;
    return (
      <svg width="130" height="90" viewBox="0 0 130 90" overflow="hidden" fill="none" stroke="currentColor">
        <g opacity=".63">{dots(rows, x, pitch / 2, pitch, pitch / 10)}</g>
        <g className={s.sweep}>
          <rect y="-90" width="130" height="90" stroke="none" className={s.dark} />
          {dots([small ? '6778776' : '5677778777765'], x, pitch / 2, pitch, pitch / 10)}
        </g>
      </svg>
    );
  }
  if (step === 'programs') {
    return (
      <>
        <g className={s.build} transform="translate(-16 0)">{SIGN.map((d) => <path key={d} d={d} />)}</g>
        <g className={s.apps} fillRule="evenodd">{APPS[size].map((d) => <path key={d} d={d} />)}</g>
      </>
    );
  }
  if (step === 'done') return <g className={s.wink}>{SIGN.map((d) => <path key={d} d={d} />)}</g>;
  if (step === 'notSent') return <path d="M99 11l24 24M114 11l9 9" fill="none" stroke="currentColor" strokeWidth="5" />;
  return (
    <>
      <path d="M65 16l34 56H31Z" stroke="currentColor" strokeWidth="7" />
      <path d="M65 36v16M65 63v.1" className={s.mark} strokeWidth="9" />
    </>
  );
}

export function ComputerWaitArt({ step, small = false }: { step: WaitStep; small?: boolean }) {
  const common = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round', focusable: 'false', 'aria-hidden': true } as const;
  if (!small) {
    return (
      <svg viewBox="15.4 7.3 289.2 229.2" {...common}>
        <Case />
        <g className={s.display} transform="translate(115 57.5)"><Screen key={step} step={step} size="big" /></g>
        <rect x="197" y="161" width="20" height="9" rx="3" className={s.dark} stroke="currentColor" strokeWidth="2" />
        <rect x="199" y="162.5" width="16" height="6" rx="1.5" className={s.lamp} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" {...common}>
      <path className={s.glass} stroke="currentColor" strokeWidth="1.2" d="M3.6 2h16.8a2.1 2.1 0 0 1 2.1 2.1v9.2a2.1 2.1 0 0 1-2.1 2.1h-16.8a2.1 2.1 0 0 1-2.1-2.1v-9.2a2.1 2.1 0 0 1 2.1-2.1z" />
      <g strokeWidth="1" className={s.shade}>
        <path d="M3.5 5.5h.01M5.5 7.5h.01M9.5 11.5h.01M13.5 13.5h.01" opacity=".5" />
        <path d="M3.5 7.5h.01M5.5 9.5h.01M7.5 11.5h.01M9.5 13.5h.01M11.5 13.5h.01" opacity=".76" />
        <path d="M3.5 9.5h.01M3.5 11.5h.01M5.5 11.5h.01M3.5 13.5h.01M5.5 13.5h.01M7.5 13.5h.01" />
      </g>
      <g className={s.display} transform="translate(3.15 2.85) scale(.13)"><Screen key={step} step={step} size="small" /></g>
      <rect x="16.8" y="9.7" width="3.5" height="3.5" rx=".72" className={s.socket} strokeWidth="1.05" />
      <rect className={s.lamp} x="16.8" y="9.7" width="3.5" height="3.5" rx=".72" />
      <path fill="currentColor" d="M10.2 15H13.8L14.7 17.9H9.3ZM4.5 19.55H19.5Q20.1 19.55 20.45 20.15L21.35 21.8Q21.7 22.5 20.8 22.5H3.2Q2.3 22.5 2.65 21.8L3.55 20.15Q3.9 19.55 4.5 19.55Z" />
      <path className={s.foot} strokeWidth="1.05" d="M5.8 21H6.65M9 21H15M17.35 21H18.2" />
    </svg>
  );
}
