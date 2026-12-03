// TourScene: the small scene a learning topic of the setup tour (LoadTour) acts out on the picture's computer. The tile
// draws a screen, and on it the topic's sentence plays as a short loop: a command typed and a package installed, a web
// app given its own address, a file uploaded, edited and downloaded, and so on. Decoration: hidden from assistive tech,
// no words. Motion is CSS only (transform and opacity, TourScene.module.css) and runs only while the tour plays; the
// rules there are written so that the frame drawn without them is the end of the action, which is what a still or
// paused tour shows.
import type { ReactNode } from 'react';
import { cx } from '../controls/Button';
import s from './TourScene.module.css';

/** The scenes the tour can act out, one per learning topic. */
export const TOUR_SCENES = ['computers', 'programs', 'files', 'agent', 'bots', 'scripts', 'realms', 'keys'] as const;
export type TourSceneId = (typeof TOUR_SCENES)[number];

/** The kit stroke icons a scene uses, as icons.tsx draws them on its 24 grid (TourScene.test.tsx keeps them equal). */
export const SCENE_GLYPHS = {
  file: 'M6 3h8l4 4v14H6zM14 3v4h4',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  share: 'M18 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM6 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM18 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4',
  download: 'M12 4v12M6 10l6 6 6-6M4 20h16',
  upload: 'M12 20V8M6 14l6-6 6 6M4 4h16',
  pen: 'M4 20h4L19 9l-4-4L4 16z',
  sparkle: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
  terminal: 'm5 7 5 5-5 5M12 18h7',
  bot: 'M4 7h16v13H4zM12 3v4M9 12v2M15 12v2M9 17h6',
  computer: 'M3 4h18v12H3zM8 20h8M12 16v4',
  key: 'M14 10a4 4 0 1 0-1 2.7L21 21M17 17l2-2M15 19l2-2',
  schedules: 'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4M8 14h3v3H8z',
} as const;
type GlyphName = keyof typeof SCENE_GLYPHS;

/** A kit icon drawn on the scene, `size` units square at x, y (the scene is 64 units square). */
function Icon24({ name, x, y, size }: { name: GlyphName; x: number; y: number; size: number }) {
  return (
    <svg className={s.glyph} x={x} y={y} width={size} height={size} viewBox="0 0 24 24">
      <path d={SCENE_GLYPHS[name]} />
    </svg>
  );
}

/** A kit icon as one moving part. */
function Glyph({ className, ...p }: { name: GlyphName; x: number; y: number; size: number; className?: string }) {
  return (
    <g className={cx(s.part, className)}>
      <Icon24 {...p} />
    </g>
  );
}

/** A line of text on the screen: an ink bar (no words). */
function Bar({ x, y, w, className }: { x: number; y: number; w: number; className?: string }) {
  return <rect className={cx(s.part, s.ink, className)} x={x} y={y} width={w} height="2.5" />;
}

/** A computer: a short command is typed in its terminal, a package installs (the bar fills) and arrives. */
function Computers() {
  return (
    <>
      <path className={cx(s.part, s.line, s.in1, s.fromLeft)} d="M10 12.5l3.5 3-3.5 3" />
      <Bar x={16} y={14.25} w={24} className={s.type2} />
      <rect className={cx(s.part, s.line, s.in3)} x="10" y="23" width="34" height="4" />
      <rect className={cx(s.part, s.ink, s.grow3)} x="10" y="23" width="34" height="4" />
      <path className={cx(s.part, s.line, s.in4, s.pop)} d="M41 33l6-3 6 3v6.5l-6 3-6-3zM41 33l6 3 6-3M47 36v6.5" />
    </>
  );
}

/** A program: a web app starts, it gets its own address (link and URL), and the link is shared. */
function Programs() {
  return (
    <>
      <g className={cx(s.part, s.in1)}>
        <rect className={s.soft} x="10" y="21" width="44" height="4" />
        <rect className={s.line} x="10" y="28" width="18" height="12" />
        <rect className={s.ink} x="32" y="29" width="20" height="2.5" />
        <rect className={s.ink} x="32" y="34" width="14" height="2.5" />
      </g>
      <rect className={cx(s.part, s.line, s.in2)} x="10" y="10" width="44" height="7" />
      <Glyph name="link" x={11.5} y={10.5} size={6} className={s.in2} />
      <Bar x={19} y={12.25} w={21} className={s.type3} />
      <Glyph name="share" x={45.5} y={10.5} size={6} className={cx(s.in4, s.pop)} />
    </>
  );
}

/** A line of a file that is rewritten at `step`: the old line fades, the new one is typed over it on a lit strip.
 *  Drawn without motion, the new line stands lit and the old one is gone (the edited result). */
function EditedLine({ x, y, from, to, step }: { x: number; y: number; from: number; to: number; step: 3 | 4 }) {
  return (
    <g data-act="edit">
      <rect className={cx(s.part, s.soft, step === 3 ? s.in3 : s.in4)} x={x - 1.5} y={y - 1.5} width={to + 3} height="5.5" data-act="edit-mark" />
      <Bar x={x} y={y} w={from} className={cx(s.outgoing, step === 3 ? s.out3 : s.out4)} />
      <rect className={cx(s.part, s.ink, step === 3 ? s.type3 : s.type4)} x={x} y={y} width={to} height="2.5" data-act="edit-new" />
    </g>
  );
}

/** Files: one arrives (upload), one is selected and opens in an editor beside the list, a line of it is rewritten (the
 *  pen on it), and the edited file goes out (download). */
function Files() {
  return (
    <>
      <Icon24 name="file" x={8.5} y={9} size={6} />
      <Bar x={16} y={10.75} w={11} />
      <rect className={cx(s.part, s.soft, s.in2)} x="7" y="16" width="26" height="8" data-act="select" />
      <Icon24 name="file" x={8.5} y={17} size={6} />
      <Bar x={16} y={18.75} w={9} />
      <g className={cx(s.part, s.in1, s.fromTop)}>
        <Icon24 name="file" x={8.5} y={25} size={6} />
        <Bar x={16} y={26.75} w={6} />
        <Icon24 name="upload" x={24.5} y={24.5} size={6.5} />
      </g>
      <g className={cx(s.part, s.in3, s.fromLeft)} data-act="editor">
        <rect className={s.line} x="33" y="9" width="23" height="33" />
        <path className={s.line} d="M33 16.5h23" />
        <rect className={s.ink} x="36" y="11.5" width="9" height="2.5" />
        <rect className={s.ink} x="36" y="20" width="14" height="2.5" />
        <rect className={s.ink} x="36" y="31" width="11" height="2.5" />
        <rect className={s.ink} x="36" y="36" width="15" height="2.5" />
        {/* Inside the editor, so its old text shows only once the file is open. */}
        <EditedLine x={36} y={25.5} from={5} to={11} step={4} />
      </g>
      <Glyph name="pen" x={48.5} y={23} size={6.5} className={cx(s.in4, s.pop)} />
      <g data-act="download">
        <Glyph name="download" x={48} y={9.5} size={6.5} className={cx(s.in5, s.pop)} />
      </g>
    </>
  );
}

/** The agent: asked something, it answers, then works on the computer, one step at a time: a line of a file is
 *  rewritten, a command runs in the terminal, and the check comes back. */
function Agent() {
  return (
    <>
      <g className={cx(s.part, s.in1, s.fromRight)}>
        <rect className={s.line} x="27" y="9" width="27" height="7" />
        <rect className={s.ink} x="30" y="11.25" width="17" height="2.5" />
      </g>
      <Glyph name="sparkle" x={8.5} y={16.5} size={8} className={cx(s.in2, s.pop)} />
      <Bar x={19} y={19.25} w={22} className={s.type2} />
      <g data-act="file">
        <Icon24 name="file" x={8.5} y={28} size={7} />
        <rect className={s.ink} x="18" y="28" width="9" height="2" />
        <rect className={s.ink} x="18" y="37" width="7" height="2" />
        <EditedLine x={18} y={32} from={4} to={10} step={3} />
      </g>
      <g data-act="terminal">
        <rect className={s.line} x="33" y="26" width="22" height="16" />
        <path className={s.line} d="M35.5 29.5l2.5 2-2.5 2" />
        <rect className={cx(s.part, s.ink, s.type4)} x="40" y="30.25" width="12" height="2.5" data-act="command" />
        <g className={cx(s.part, s.in5, s.pop)} data-act="check">
          <path className={s.line} d="M36 37.5l2 2 4-4" />
          <rect className={s.ink} x="44" y="36.75" width="8" height="2.5" />
        </g>
      </g>
    </>
  );
}

/** A Bot: it keeps its standing instructions; a message comes in, it answers, and before a risky step it asks. The
 *  person says yes and the step is done. */
function Bots() {
  return (
    <>
      <Icon24 name="bot" x={9} y={9.5} size={9} />
      <rect className={s.ink} x="9" y="20" width="8" height="1.5" />
      <rect className={s.ink} x="9" y="23" width="6" height="1.5" />
      <g className={cx(s.part, s.in1, s.fromRight)}>
        <rect className={s.line} x="31" y="10" width="23" height="6" />
        <rect className={s.ink} x="34" y="11.75" width="15" height="2.5" />
      </g>
      <g className={cx(s.part, s.in2, s.fromLeft)}>
        <rect className={s.soft} x="20" y="19" width="26" height="6" />
        <rect className={s.ink} x="23" y="20.75" width="18" height="2.5" />
      </g>
      <g className={cx(s.part, s.in3)}>
        <rect className={s.line} x="12" y="28.5" width="42" height="12.5" />
        <rect className={s.ink} x="15" y="31" width="2.5" height="4" />
        <rect className={s.ink} x="15" y="36.5" width="2.5" height="2" />
        <rect className={s.ink} x="21" y="31" width="20" height="2" />
        <rect className={s.line} x="29" y="35" width="10" height="4" />
        <rect className={cx(s.part, s.ink, s.press4)} x="42" y="35" width="10" height="4" />
      </g>
      <path className={cx(s.part, s.line, s.in5, s.pop)} d="M20 37l2 2 4-4" />
    </>
  );
}

/** Scripts and schedules: a call comes down the script's link and it runs; the schedule's clock goes round to its
 *  time and runs its command. */
function Scripts() {
  return (
    <>
      <g className={cx(s.part, s.in1)}>
        <rect className={s.line} x="9" y="10" width="25" height="7" />
        <Icon24 name="link" x={10.5} y={10.5} size={6} />
        <rect className={s.ink} x="18.5" y="12.25" width="12" height="2.5" />
      </g>
      <rect className={cx(s.part, s.ink, s.in2, s.fromTop)} x="17" y="19.5" width="3" height="3" />
      <Bar x={9} y={25} w={22} className={s.type3} />
      <Bar x={12} y={29.5} w={16} className={s.type3} />
      <path className={cx(s.part, s.line, s.in4, s.pop)} d="M20 36.5l2.5 2.5 5-5" />
      <circle className={s.line} cx="46" cy="20" r="7" />
      <path className={s.line} d="M46 11.5v1.5M46 27v1.5M37.5 20h1.5M53 20h1.5" />
      <path className={cx(s.part, s.line, s.hand, s.tick)} d="M46 20v-5" />
      <g className={cx(s.part, s.in5, s.fromTop)}>
        <path className={s.line} d="M38 33.5l3 2.5-3 2.5" />
        <rect className={s.ink} x="43" y="34.75" width="11" height="2.5" />
      </g>
    </>
  );
}

/** Realms and projects: two separate spaces, each with its own computers and keys; a project groups two of them. */
function Realms() {
  return (
    <>
      <rect className={cx(s.part, s.line, s.in1)} x="8" y="9" width="22" height="33" />
      <rect className={cx(s.part, s.line, s.in2)} x="34" y="9" width="21" height="33" />
      <g className={cx(s.part, s.in3, s.pop)}>
        {[[11, 13.5], [20, 13.5], [11, 23.5], [37, 13.5], [46, 13.5]].map(([x = 0, y = 0]) => (
          <Icon24 key={`${x}-${y}`} name="computer" x={x} y={y} size={7} />
        ))}
      </g>
      <g className={cx(s.part, s.in4)}>
        <Icon24 name="key" x={15} y={32} size={8} />
        <Icon24 name="key" x={41} y={32} size={8} />
      </g>
      <rect className={cx(s.part, s.line, s.in5, s.pop)} x="9.75" y="12" width="18.5" height="10" strokeDasharray="2 1.5" />
    </>
  );
}

/** Keys: a key connects a terminal tool, what it may touch is limited (one switch goes off), and it has an end date. A
 *  switch that is on is an ink track with its knob cut out at the end; one that is off is an outline with an ink knob
 *  at the start. */
function Keys() {
  const on = (y: number) => `M9 ${y}h8v4h-8zM14 ${y + 1}h2v2h-2z`;
  return (
    <>
      <Glyph name="key" x={9} y={9} size={10} className={cx(s.in1, s.fromLeft)} />
      <rect className={cx(s.part, s.ink, s.grow2)} x="21" y="13.25" width="15" height="1.5" />
      <Icon24 name="terminal" x={38} y={9} size={10} />
      <g className={cx(s.part, s.in3)}>
        <path className={s.cut} d={on(23)} />
        <rect className={s.ink} x="20" y="24" width="14" height="2" />
        <path className={s.cut} d={on(29.5)} />
        <rect className={s.ink} x="20" y="30.5" width="11" height="2" />
        <rect className={s.line} x="9" y="36" width="8" height="4" />
        <rect className={s.ink} x="10" y="37" width="2" height="2" />
        {/* The third switch is on until step 4, then goes off: its on-track lies over the off one and leaves. */}
        <path className={cx(s.part, s.cut, s.outgoing, s.out4)} d={on(36)} />
        <rect className={s.ink} x="20" y="37" width="12" height="2" />
      </g>
      <Glyph name="schedules" x={40} y={24} size={13} className={cx(s.in5, s.pop)} />
    </>
  );
}

const SCENES: Readonly<Record<TourSceneId, () => ReactNode>> = {
  computers: Computers,
  programs: Programs,
  files: Files,
  agent: Agent,
  bots: Bots,
  scripts: Scripts,
  realms: Realms,
  keys: Keys,
};

/** The picture's computer acting out one topic: a screen on its stand, and the scene on the screen. */
export function TourScene({ scene }: { scene: TourSceneId }) {
  const Body = SCENES[scene];
  return (
    <svg className={s.scene} viewBox="0 0 64 64" aria-hidden="true" focusable="false" data-tour-scene={scene}>
      <rect className={s.screen} x="5" y="6" width="54" height="39" />
      <path className={s.line} d="M32 45v6M23 52h18" />
      <Body />
    </svg>
  );
}
