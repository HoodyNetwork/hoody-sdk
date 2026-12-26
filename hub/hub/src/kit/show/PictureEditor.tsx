// PictureEditor: the picture before it goes. A box drawn on it blacks a part out, or keeps only that part. What is on the canvas is
// the picture itself after every change so far (pixels.ts applyEdits), the same pixels the file is made from, so what the person
// sees black is black in what is sent.
//   - Pointer: press, drag, let go. Undo takes the last box back.
//   - Keyboard: the picture is one stop. Arrows place a box, Shift and arrows size it, Enter uses it, Escape removes it (and only
//     then, so a second Escape closes the dialog as everywhere). A box that still stands when the picture is added is used with it
//     (`open`): what the person sees dark or cut never goes out whole.
//   - The box is drawn on the canvas, in the picture's own pixels: a picture is never mirrored, whatever the page's direction.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import agentStrings from '../agent/Conversation.strings.en.json';
import { TextButton } from '../controls/Link';
import { SegmentedControl } from '../controls/SegmentedControl';
import { SR_ONLY } from '../controls/SrOnly';
import { formatPercent } from '../format';
import { Row, Stack } from '../layouts/Stack';
import { ScrollRegion } from '../layouts/ScrollRegion';
import { useStrings } from '../strings';
import { applyEdits, type Box, type Edit, type Pixels } from './pixels';
import { canvasWith } from './screen';
import strings from './Show.strings.en.json';
import s from './Show.module.css';

/** A drag shorter than this many screen pixels is a click, not a box. */
const SLIP = 4;
/** A crop drawn with the pointer narrower or lower than this many pixels of the picture is a slip of the hand, not a picture. */
const CUT_MIN = 16;
/** One key press moves the box by this share of the picture. */
const NUDGE = 0.02;

const within = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
/** The keyboard's first box, in the middle; and a box moved or sized by one key press, kept inside the picture. */
export const firstBox = (width: number, height: number): Box => ({ x: width * 0.35, y: height * 0.4, w: width * 0.3, h: height * 0.2 });
export function nudged(b: Box, key: string, size: boolean, width: number, height: number): Box {
  const dx = key === 'ArrowLeft' ? -width * NUDGE : key === 'ArrowRight' ? width * NUDGE : 0;
  const dy = key === 'ArrowUp' ? -height * NUDGE : key === 'ArrowDown' ? height * NUDGE : 0;
  return size
    ? { ...b, w: within(b.w + dx, width * NUDGE, width - b.x), h: within(b.h + dy, height * NUDGE, height - b.y) }
    : { ...b, x: within(b.x + dx, 0, width - b.w), y: within(b.y + dy, 0, height - b.h) };
}

/** The picture, and over it the box being drawn: for black a dark box, for a cut everything else dimmed. */
function draw(c: HTMLCanvasElement, base: HTMLCanvasElement, box: Box | null, tool: Edit['do']): void {
  const g = c.getContext('2d');
  if (!g) return;
  g.globalAlpha = 1;
  g.drawImage(base, 0, 0);
  if (!box) return;
  // Pixels of a picture, not of the page: no theme colour.
  g.fillStyle = 'black';
  g.globalAlpha = 0.7;
  g.beginPath();
  if (tool === 'cut') g.rect(0, 0, c.width, c.height);
  g.rect(box.x, box.y, box.w, box.h);
  g.fill('evenodd');
  // A white line on a black one: it is seen on every picture.
  const line = Math.max(1, c.width / Math.max(1, c.clientWidth));
  g.globalAlpha = 1;
  for (const [colour, wide] of [['black', 4], ['white', 2]] as const) {
    g.strokeStyle = colour;
    g.lineWidth = line * wide;
    g.strokeRect(box.x, box.y, box.w, box.h);
  }
}

export function PictureEditor({ px, edits, busy, open, onEdit, onUndo, onAgain }: {
  px: Pixels; edits: readonly Edit[]; busy: boolean;
  /** Written here: the box that stands on the picture and is not used yet, for the button that adds the picture. */
  open: RefObject<Edit | null>;
  onEdit: (e: Edit) => void; onUndo: () => void; onAgain: () => void;
}) {
  const t = useStrings(strings);
  const tt = useStrings(agentStrings);
  const [tool, setTool] = useState<Edit['do']>('black');
  const [actual, setActual] = useState(false);
  const [box, setBox] = useState<Box | null>(null);
  /** The box was placed with the keys: it stands until Enter or Escape, and the line above the picture says so. */
  const [keyed, setKeyed] = useState(false);
  /** What a change did, for a screen reader. */
  const [told, setTold] = useState('');
  const from = useRef<{ x: number; y: number } | null>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  const hintId = useId();
  const now = useMemo(() => applyEdits(px, edits), [px, edits]);
  const base = useMemo(() => canvasWith(now), [now]);
  // `actual` too: the canvas is another element then.
  useEffect(() => { if (ref.current) draw(ref.current, base, box, tool); }, [base, box, tool, actual]);
  // A box belongs to the picture it was drawn on.
  useEffect(() => { from.current = null; setBox(null); }, [now]);
  useEffect(() => {
    open.current = box && { do: tool, box };
    return () => { open.current = null; };
  }, [open, box, tool]);

  /** The pointer's place in the picture; outside it, the nearest edge. */
  const at = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: within((e.clientX - r.left) / r.width, 0, 1) * now.width, y: within((e.clientY - r.top) / r.height, 0, 1) * now.height, scale: now.width / r.width };
  };
  const change = (b: Box) => { setBox(null); onEdit({ do: tool, box: b }); setTold(t('picture.changed')); };
  const spanned = (a: { x: number; y: number }, b: { x: number; y: number }): Box => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (busy || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    from.current = at(e);
    setBox(null);
    setKeyed(false);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    // Not while the picture is being added or taken again: a box drawn then would be seen and not be in it.
    if (!from.current || busy) return;
    const b = spanned(from.current, at(e));
    setBox(b.w > 0 && b.h > 0 ? b : null);
  };
  const onUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const a = from.current, b = at(e);
    from.current = null;
    if (!a) return;
    const drawn = spanned(a, b);
    const slip = Math.max(drawn.w, drawn.h) < SLIP * b.scale || (tool === 'cut' && Math.min(drawn.w, drawn.h) < CUT_MIN);
    if (busy || slip) setBox(null); else change(drawn);
  };
  const onKey = (e: KeyboardEvent<HTMLCanvasElement>) => {
    if (busy) return;
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const next = box ? nudged(box, e.key, e.shiftKey, now.width, now.height) : firstBox(now.width, now.height);
      setBox(next);
      setKeyed(true);
      const part = (n: number, of: number) => formatPercent(Math.round((n / of) * 100));
      setTold(t('picture.box', { x: part(next.x, now.width), y: part(next.y, now.height), w: part(next.w, now.width), h: part(next.h, now.height) }));
    } else if (box && (e.key === 'Enter' || e.key === 'Escape')) {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Enter') change(box); else { setBox(null); setTold(''); }
    }
  };
  const canvas = (
    <canvas
      ref={ref}
      className={actual ? s.actual : s.fit}
      width={now.width}
      height={now.height}
      // eslint-disable-next-line jsx-a11y/no-interactive-element-to-noninteractive-role -- it takes the arrow keys itself, and only this role makes a screen reader pass them on; its keys are its description
      role="application"
      tabIndex={0}
      aria-label={t('picture.alt')}
      aria-describedby={hintId}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={() => { from.current = null; setBox(null); }}
      onKeyDown={onKey}
    />
  );
  return (
    <Stack gap={2}>
      <Row justify="between" wrap>
        <SegmentedControl<Edit['do']>
          label={t('picture.tool')}
          items={[{ id: 'black', label: t('picture.black') }, { id: 'cut', label: t('picture.cut') }]}
          value={tool}
          onChange={(v) => { setTool(v); setBox(null); }}
          fit="content"
          isDisabled={busy}
        />
        <Row gap={3} wrap>
          <TextButton isDisabled={busy || edits.length === 0} onPress={() => { onUndo(); setTold(t('picture.changed')); }}>{t('picture.undo')}</TextButton>
          <TextButton onPress={() => setActual((v) => !v)}>{tt(actual ? 'agent.attFit' : 'agent.attActual')}</TextButton>
          <TextButton isDisabled={busy} onPress={onAgain}>{t('picture.again')}</TextButton>
        </Row>
      </Row>
      <p id={hintId} className={s.hint}>{t(box && keyed ? 'picture.standing' : tool === 'black' ? 'picture.black.hint' : 'picture.cut.hint')} <span className={SR_ONLY}>{t('picture.keys')}</span></p>
      {actual ? <ScrollRegion label={t('picture.alt')} axis="both" className={s.view}>{canvas}</ScrollRegion> : <div className={s.view}>{canvas}</div>}
      <p className={SR_ONLY} role="status">{told}</p>
    </Stack>
  );
}
