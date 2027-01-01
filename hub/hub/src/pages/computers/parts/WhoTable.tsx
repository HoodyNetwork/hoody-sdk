// Who can open what, as one table: a row for each who, and at its right what it can open, each with its sign. The answer
// over it, and the marked lines under it (the project's rules, scripts, rules made elsewhere), have their form here too.
// The words come from AccessSites.tsx (whoRows) and AccessDrawer.tsx; the terminal draws the same ones (WhoTable.term.tsx).
import { Disclosure, Icon, InfoTip, PixelSign, SR_ONLY, type IconName, type PixelSignName } from '@kit';
import { StateWord } from '@kit/look';
import { useId, useState, type ReactNode } from 'react';
import s from './WhoTable.module.css';

/** The browser shows the table first and the choices on a press; the terminal shows the choices right away. */
export const TABLE_FIRST: boolean = true;

/** One program or port somebody can open. */
export interface WhoThing { id: string; text: string; icon: IconName }
export interface WhoRow {
  id: string;
  sign: PixelSignName;
  who: string;
  /** What changes the answer: "Not a range these rules can match, so this rule counts for nobody". */
  line?: string | undefined;
  /** A second such line, where one doesn't say it all. */
  also?: string | undefined;
  /** What explains them, behind an "i": "Everybody on the same connection too". */
  tip?: string | undefined;
  /** `unknown`: the rules read here don't settle it, `text` says so. */
  can: { is: 'all' | 'none' | 'unknown'; text: string } | { is: 'some'; things: readonly WhoThing[] };
  /** What their own rule refuses them. */
  not: readonly WhoThing[];
}
export interface WhoTableProps {
  label: string;
  head: { who: string; can: string };
  /** Read out before what somebody can open, and shown before what is refused. */
  words: { can: string; not: string };
  rows: readonly WhoRow[];
  /** The rows say who gets in, worked out: only then the check and the lock stand before an answer. Else they are the rules as
   *  they stand, and a rule that names a program may still let nobody in. */
  settled: boolean;
}

const words = (of: readonly WhoThing[]): string => of.map((x) => x.text).join(', ');
const What = ({ strong, children }: { strong: boolean; children: string }) => (strong ? <strong>{children}</strong> : <span>{children}</span>);
export function WhoTable({ label, head, words: say, rows, settled }: WhoTableProps) {
  return (
    <div className={s.table}><div className={s.grid} data-settled={settled || undefined}>
      <p className={s.head} aria-hidden="true"><span>{head.who}</span><span>{head.can}</span></p>
      <ul className={s.rows} aria-label={label}>
        {rows.map((r) => (
          <li key={r.id} className={s.row} data-can={r.can.is}>
            <span className={s.mark}><PixelSign name={r.sign} size={24} /></span>
            <span className={s.who}>
              <span className={s.name}><strong>{r.who}</strong>{r.tip ? <InfoTip subject={r.who} text={r.tip} /> : null}</span>
              {r.line ? <> <span className={s.line}>{r.line}</span></> : null}
              {r.also ? <> <span className={s.line}>{r.also}</span></> : null}
            </span>
            {' '}
            <span className={s.can}>
              <span className={SR_ONLY}>{say.can} </span>
              <span className={s.what}>
                {!settled || r.can.is === 'unknown' ? null : r.can.is === 'none' ? <Icon name="lock" size="sm" /> : <Icon name="check" size="sm" tone="ok" />}
                <What strong={settled && r.can.is !== 'none' && r.can.is !== 'unknown'}>{r.can.is === 'some' ? words(r.can.things) : r.can.text}</What>
              </span>
              {r.not.length > 0 ? <span className={s.not}>{say.not} {words(r.not)}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div></div>
  );
}

/** The answer over the table: who gets in now, in one sentence. `unsure`: why the rules read here don't settle it. `notes`:
 *  what must be known without a press, a quiet line each. */
export function Answer({ label, sign, unsure, next, notes = [], children }: { label: string; sign: PixelSignName; unsure?: string | undefined; next?: string | undefined; notes?: readonly string[]; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-label={label} aria-describedby={id} className={s.answer}>
      <PixelSign name={sign} size={32} />
      <div id={id} className={s.says}>
        <p className={s.say}>{children}</p>
        {unsure ? <p className={s.next}><StateWord tone="unsure" label={unsure} /></p> : null}
        {next ? <p className={s.next}>{next}</p> : null}
        {notes.map((x) => <p key={x} className={s.next}>{x}</p>)}
      </div>
    </div>
  );
}

export interface MarkedLine {
  id: string;
  sign: PixelSignName;
  title: string;
  /** The same in two or three words, beside the closed line: "a script". */
  short: string;
  line: string;
  /** Its one way on. */
  action?: ReactNode;
}
/** What else decides, under one quiet closed line (`title`): what it is, what it does to who gets in, and at the right where
 *  to see it. `open`: one of them changes the answer above, so they stand open until the person closes them. */
export function MarkedLines({ title, label, lines, open, children }: { title: string; label: string; lines: readonly MarkedLine[]; open: boolean; children?: ReactNode }) {
  const [pressed, setPressed] = useState<boolean | null>(null);
  if (lines.length === 0) return null;
  return (
    <Disclosure title={title} aside={lines.map((x) => x.short).join(', ')} heading={false} isExpanded={pressed ?? open} onExpandedChange={setPressed}>
      <div className={s.more}><Lines label={label} lines={lines} />{children}</div>
    </Disclosure>
  );
}
function Lines({ label, lines }: { label: string; lines: readonly MarkedLine[] }) {
  return (
    <ul className={s.lines} aria-label={label}>
      {lines.map((x) => (
        <li key={x.id} className={s.fact}>
          <span className={s.mark}><PixelSign name={x.sign} size={24} /></span>
          <span className={s.who}><strong>{x.title}</strong> <span className={s.line}>{x.line}</span></span>
          {x.action ? <span className={s.way}>{x.action}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** The main button and the quiet ways beside it. While the choices are open (`on` false) it is a plain box, so that what
 *  stands in it is not mounted again. */
export function Ways({ on, first, children }: { on: boolean; first?: ReactNode; children?: ReactNode }) {
  return <div className={on ? s.ways : undefined}>{on ? first : null}{children}</div>;
}
