// A small drawing of another program's own window, in that program's colours: so a person knows what to look for there. It is a
// picture, not a control: its caption is read aloud, nothing in it can be pressed. Words in a bubble, a menu, a field or a button are
// the program's own and must stand on its official pages; what only tells what happens goes in a `note`, which looks like no quote.
import type { ReactNode } from 'react';
import { useStrings } from '../strings';
import strings from './steps.strings.en.json';
import s from './AppSketch.module.css';

export type SketchLine =
  | { by: 'me' | 'them'; text: string; /** Its first line, bold. */ head?: string; /** The part to look at. */ mark?: string }
  /** What happens there, in our words. */
  | { by: 'note'; text: string }
  | { by: 'keys'; keys: readonly string[]; on: string };
export type SketchRow = { text: string; button?: string; on?: boolean; field?: string };
export type Sketch =
  /** A chat: who it is with, then its lines; `start` is the button of a chat not begun yet. */
  | { kind: 'chat'; with: string; lines: readonly SketchLine[]; start?: string }
  /** A page of the program's settings: its menu with the place to press, then what stands there. */
  | { kind: 'page'; title: string; menu: readonly string[]; at: string; head: string; rows: readonly SketchRow[] }
  /** A small window: a field and a button, or a list to choose from. */
  | { kind: 'window'; title: string; field?: string; items?: readonly string[]; button?: string };

export interface AppSketchProps {
  /** Whose colours. */
  app: 'telegram' | 'discord' | 'slack';
  /** Its name in the caption, "What you see in Telegram". */
  name: string;
  /** Its mark, 16 px. */
  mark: ReactNode;
  sketch: Sketch;
  /** Names the drawing for tests. */
  id?: string;
  /** In place of "What you see in Telegram": what the drawing shows, for one that is an example and no step. */
  caption?: string;
}

/** The words of a message with the part to look at drawn out. */
function Said({ text, mark }: { text: string; mark?: string | undefined }) {
  const at = mark === undefined ? -1 : text.indexOf(mark);
  if (mark === undefined || at < 0) return <>{text}</>;
  return <>{text.slice(0, at)}<b className={s.mark}>{mark}</b>{text.slice(at + mark.length)}</>;
}

function Line({ l }: { l: SketchLine }) {
  if (l.by === 'keys') return <div className={s.keys}>{l.keys.map((k) => <span key={k} className={s.key} data-on={k === l.on || undefined}>{k}</span>)}</div>;
  if (l.by === 'note') return <p className={s.happens}>{l.text}</p>;
  return <p className={s.said} data-by={l.by}>{l.head && <b className={s.first}>{l.head}</b>}<Said text={l.text} mark={l.mark} /></p>;
}

function Row({ r }: { r: SketchRow }) {
  return (
    <div className={s.row}>
      {r.text && <span className={s.rowText}>{r.text}</span>}
      {r.field !== undefined && <span className={s.field}>{r.field}</span>}
      {r.button && <span className={s.button}>{r.button}</span>}
      {r.on && <span className={s.switch} />}
    </div>
  );
}

function Body({ g }: { g: Sketch }) {
  if (g.kind === 'chat') return <div className={s.chat}>{g.lines.map((l, i) => <Line key={i} l={l} />)}{g.start && <span className={s.start}>{g.start}</span>}</div>;
  if (g.kind === 'page')
    return (
      <div className={s.page}>
        <ul className={s.menu}>{g.menu.map((m) => <li key={m} data-on={m === g.at || undefined}>{m}</li>)}</ul>
        <div className={s.sheet}><strong>{g.head}</strong>{g.rows.map((r, i) => <Row key={i} r={r} />)}</div>
      </div>
    );
  return (
    <div className={s.small}>
      {g.field !== undefined && <span className={s.field}>{g.field}</span>}
      {g.items && <ul className={s.items}>{g.items.map((x, i) => <li key={x} data-on={i === 0 || undefined}><span className={s.dot} />{x}</li>)}</ul>}
      {g.button && <span className={s.button}>{g.button}</span>}
    </div>
  );
}

export function AppSketch({ app, name, mark, sketch, id, caption }: AppSketchProps) {
  const t = useStrings(strings);
  return (
    <figure className={s.figure} data-glimpse={id}>
      <figcaption className={s.caption}>{caption ?? t('seen', { app: name })}</figcaption>
      <div className={s.window} data-app={app} aria-hidden="true" translate="no">
        <div className={s.bar}>{mark}<span>{sketch.kind === 'chat' ? sketch.with : sketch.title}</span></div>
        <Body g={sketch} />
      </div>
    </figure>
  );
}
