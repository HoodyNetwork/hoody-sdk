// Lines of a file or of a change, each with its number where it is known. A press on a line opens one small field under it: what is typed there goes
// into the chat's message box with the file, the line and its text. Nothing is sent. A chat without a message box shows the lines only;
// words typed before the box went stay in their field, and words typed at one line go along to the next one pressed. When the lines change
// under them they stay with their own line, or stand above the lines when that one is gone (remarks.ts).
import { useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '../../controls/Button';
import { sidedLines, tooLongForColours } from '../../data/codeLines';
import { useStrings } from '../../strings';
import { placeNow, remarkKey, RemarksContext, type Remark } from './remarks';
import strings from './side.strings.en.json';
import s from './side.module.css';

export interface CodeLine { n: number | null; text: string; t?: '=' | '-' | '+' }
export interface CodeLinesProps { path: string; /** Where the file is, when that is not the chat's own computer. */ computer?: string | undefined; lines: readonly CodeLine[]; lang: string; /** The line it opens at: brought into view and marked. */ line?: number | undefined; /** Absent: the chat has no message box. */ onRemark: ((text: string) => void) | undefined }

/** Another chat or another file is another list: nothing written at one of them stands in the next. */
export function CodeLines(p: CodeLinesProps) {
  const id = remarkKey(useContext(RemarksContext)?.chat ?? '', p.path, p.computer);
  return <Lines key={id} id={id} {...p} />;
}

function Lines({ id, path, lines, lang, line, onRemark }: CodeLinesProps & { id: string }) {
  const t = useStrings(strings);
  const remarks = useContext(RemarksContext);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (line !== undefined) box.current?.querySelector('[data-asked]')?.scrollIntoView?.({ block: 'center' });
  }, [path, line]);
  const [now, setNow] = useState<Remark | null>(() => remarks?.kept.get(id) ?? null);
  const keep = (r: Remark | null) => {
    if (r) remarks?.kept.set(id, r); else remarks?.kept.delete(id);
    setNow(r);
  };
  const words = now?.words ?? '', at = now ? placeNow(now, lines) : null;
  const open = now !== null && !now.folded && (onRemark !== undefined || words.trim() !== '');
  // The field takes the keyboard at a press, and keeps it when its line moves (it is drawn anew there). It never takes it by itself.
  const typing = useRef(false);
  const press = (l: CodeLine, i: number) => {
    typing.current = true;
    if (now && at === i && !now.folded) return keep({ ...now, folded: true });
    keep({ line: l, i, words });
    remarks?.onOpen();
  };
  // Each side of a change is read by itself: a line taken away never colours the one put in its place.
  const tooLong = useMemo(() => tooLongForColours(lines.map((l) => l.text).join('\n'), lang), [lines, lang]);
  const colour = useMemo(() => (tooLong ? null : sidedLines(lines, lang)), [lines, lang, tooLong]);
  const drop = () => keep(null);
  const put = (l: CodeLine) => {
    if (!onRemark) return;
    onRemark(`${l.n === null ? t('remark.in', { path }) : t('remark.at', { path, line: l.n })}\n\`${l.text.trim().slice(0, 300)}\`\n${words.trim()}`.trim());
    drop();
  };
  const keys = (e: KeyboardEvent, l: CodeLine) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); drop(); }
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); put(l); }
  };
  const field = (l: CodeLine) => (
    <div className={s.remark}>
      {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the person pressed the line to write here */}
      <textarea autoFocus={typing.current} onFocus={() => { typing.current = true; }} onBlur={(e) => { const field = e.currentTarget; queueMicrotask(() => { if (field.isConnected) typing.current = false; }); }} rows={2} value={words} placeholder={t('remark.hint')} aria-label={l.n === null ? t('remark.open') : t('remark.label', { line: l.n })} onChange={(e) => { if (now) keep({ ...now, words: e.target.value }); }} onKeyDown={(e) => keys(e, l)} />
      <span className={s.remarkEnd}>
        <Button size="sm" variant="ghost" onPress={drop}>{t('remark.cancel')}</Button>
        <Button size="sm" variant="secondary" isDisabled={!onRemark} onPress={() => put(l)}>{t('remark.add')}</Button>
      </span>
    </div>
  );
  // Its line is not there any more: the words stand above the lines, with the line they were written at and no number, which would be of another one.
  const gone = open && now && at === -1 ? { ...now.line, n: null } : null;
  return (
    <div ref={box} className={s.code} data-plain={lines.every((l) => l.n === null) || undefined} role="group" aria-label={path} translate="no" dir="ltr">
      {tooLong && <p className={s.tooLarge}>{t('code.tooLarge')}</p>}
      {gone && (
        <div className={s.lineWrap}>
          <div className={s.codeLine} data-t={gone.t}><span className={s.lineNo} /><span className={s.lineSign} aria-hidden="true" /><span className={s.lineText}>{gone.text || ' '}</span></div>
          {field(gone)}
        </div>
      )}
      {lines.map((l, i) => {
        const tokens = colour?.[i];
        const on = open && at === i;
        const marks = { className: s.codeLine, 'data-t': l.t, 'data-on': on || undefined, 'data-asked': (line !== undefined && l.n === line) || undefined };
        const text = (
          <>
            <span className={s.lineNo}>{l.n ?? ''}</span>
            <span className={s.lineSign} aria-hidden="true">{l.t === '+' ? '+' : l.t === '-' ? '−' : ''}</span>
            <span className={s.lineText}>{tokens?.length ? tokens.map((x, k) => (x.kind === 'text' || x.kind === 'punct' ? x.text : <span key={k} data-hl={x.kind}>{x.text}</span>)) : l.text || ' '}</span>
          </>
        );
        return (
          <div key={i} className={s.lineWrap}>
            {onRemark ? <button type="button" {...marks} title={t('remark.open')} aria-expanded={on} onClick={() => press(l, i)}>{text}</button> : <div {...marks}>{text}</div>}
            {on && field(l)}
          </div>
        );
      })}
    </div>
  );
}
