// A text file laid out as what it is: Markdown as a page (the kit's Prose: React text, no outside pictures), a CSV or TSV as a table.
// Both from the lines the preview has read; nothing more is asked for. Everything else has no layout of its own (null).
import { Prose, RowNote, useStrings } from '@kit';
import type { ReactNode } from 'react';
import strings from './desk.strings.en.json';
import s from './desk.module.css';

const ROWS = 100;
const COLUMNS = 20;

/** The cells of a CSV or TSV: quoted cells may hold the separator, line ends and doubled quotes. */
export function cellsOf(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === separator) { row.push(cell); cell = ''; } else if (ch === '\n') {
      row.push(cell.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length > 0) rows.push([...row, cell]);
  return rows.filter((r) => r.some((x) => x !== ''));
}
const numeric = (x: string) => /^[-+]?[\d.,\s]*\d\s?%?$/.test(x);

export const canLay = (name: string): boolean => /\.(md|markdown|csv|tsv)$/i.test(name);

export function Laid({ name, text }: { name: string; text: string }): ReactNode {
  const t = useStrings(strings);
  if (/\.(md|markdown)$/i.test(name)) return <div className={s.prose}><Prose text={text} /></div>;
  const rows = cellsOf(text, /\.tsv$/i.test(name) ? '\t' : ',').map((r) => r.slice(0, COLUMNS));
  const [head = [], ...rest] = rows;
  const shown = rest.slice(0, ROWS);
  const right = head.map((_, i) => shown.length > 0 && shown.every((r) => !r[i] || numeric(r[i])));
  return (
    <>
      <div className={s.csv}>
        <table aria-label={t('look.table', { name })}>
          <thead><tr>{head.map((x, i) => <th key={i} scope="col" data-n={right[i] ? '' : undefined}>{x}</th>)}</tr></thead>
          <tbody>{shown.map((r, y) => <tr key={y}>{head.map((_, i) => <td key={i} data-n={right[i] ? '' : undefined}>{r[i] ?? ''}</td>)}</tr>)}</tbody>
        </table>
      </div>
      {rest.length > ROWS ? <RowNote>{t('look.rows', { count: ROWS })}</RowNote> : null}
    </>
  );
}
