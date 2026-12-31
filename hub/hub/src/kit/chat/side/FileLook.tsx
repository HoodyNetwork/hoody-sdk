// One file beside a talk, as its kind is best looked at: text with its lines, Markdown laid out, a table, a picture, a web page without its
// scripts, sound and film. What can't be drawn here says what it is and offers its other ways (`ways`). Used for a file on a computer
// (pages/ai/beside/Files.tsx) and for one a Bot keeps in its own store.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { kitLang } from '../../agent/code';
import { Prose } from '../../agent/Reply';
import { Button } from '../../controls/Button';
import { StaticTable } from '../../data/StaticTable';
import { useStrings } from '../../strings';
import { CodeLines, type CodeLine } from './CodeLines';
import { lookMax, lookOf, tableRows, tabType } from './fileLook.pure';
import { lookPage } from './lookPage';
import strings from './side.strings.en.json';
import s from './side.module.css';

/** A table longer than this is read in Files or after a download. */
const ROWS = 300;
type Got = { k: 'reading' | 'binary' | 'big' | 'failed' | 'pdf' | 'sealed' } | { k: 'text'; text: string } | { k: 'media'; url: string };

export interface FileLookProps {
  name: string;
  /** What a remark at a line names. */
  path: string;
  /** Another value reads again. */
  of: string;
  /** Rejects with `code: 'too_large'` over `max`; null: it could not be read. */
  read: (max: number, signal: AbortSignal) => Promise<Uint8Array | null>;
  line?: number | undefined;
  onRemark: ((text: string) => void) | undefined;
  /** The other ways of a file that can't be drawn here (Download, a new tab). */
  ways?: ReactNode;
}

export function FileLook({ name, path, of, read, line, onRemark, ways }: FileLookProps) {
  const t = useStrings(strings);
  const kind = lookOf(name);
  const [got, setGot] = useState<Got>({ k: 'reading' });
  const [again, setAgain] = useState(0);
  // A line somebody named is only there in the text as written.
  const [asText, setAsText] = useState(line !== undefined);
  useEffect(() => { if (line !== undefined) setAsText(true); }, [line, of]);
  useEffect(() => {
    if (kind === 'pdf' || kind === 'sealed') { setGot({ k: kind }); return undefined; }
    const stop = new AbortController();
    let url = '';
    setGot({ k: 'reading' });
    read(lookMax(kind), stop.signal).then((b) => {
      if (stop.signal.aborted) return;
      if (!b) { setGot({ k: 'failed' }); return; }
      if (kind === 'picture' || kind === 'sound' || kind === 'film') {
        url = URL.createObjectURL(new Blob([b as BlobPart], { type: tabType(name) }));
        setGot({ k: 'media', url });
      } else if (b.subarray(0, 4000).includes(0)) setGot({ k: 'binary' });
      else setGot({ k: 'text', text: new TextDecoder().decode(b) });
    }, (e: unknown) => { if (!stop.signal.aborted) setGot({ k: (e as { code?: string } | null)?.code === 'too_large' ? 'big' : 'failed' }); });
    return () => { stop.abort(); if (url) URL.revokeObjectURL(url); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `of` names what `read` reads
  }, [of, kind, name, again]);

  if (got.k === 'media') {
    return (
      <div className={s.picture}>
        {kind === 'picture' ? <img src={got.url} alt={name} onError={() => setGot({ k: 'binary' })} />
          : kind === 'sound' ? <audio controls src={got.url} aria-label={name} onError={() => setGot({ k: 'binary' })} />
            : <video controls src={got.url} aria-label={name} onError={() => setGot({ k: 'binary' })} />}
      </div>
    );
  }
  if (got.k === 'text') {
    const laid = kind === 'markdown' || kind === 'table' || kind === 'web';
    const lines = (): CodeLine[] => got.text.replace(/\n$/u, '').split('\n').map((text, i) => ({ n: i + 1, text }));
    return (
      <>
        {laid && (
          <div className={s.lookBar}>
            <span className={s.two} role="group" aria-label={t('look.how')}>
              <button type="button" aria-pressed={!asText} onClick={() => setAsText(false)}>{t(kind === 'table' ? 'look.table' : 'look.page')}</button>
              <button type="button" aria-pressed={asText} onClick={() => setAsText(true)}>{t('look.text')}</button>
            </span>
          </div>
        )}
        {!laid || asText ? <CodeLines path={path} lines={lines()} lang={kitLang('', name)} line={line} onRemark={onRemark} />
          : kind === 'markdown' ? <div className={s.look}><Prose text={got.text} presentation="reply" /></div>
            : kind === 'table' ? <Table name={name} text={got.text} />
              : <WebPage name={name} text={got.text} />}
      </>
    );
  }
  return (
    <div className={s.none}>
      <p role="status" /* reason: a file being read, or why it does not show */>{t(got.k === 'pdf' ? 'look.pdf' : got.k === 'sealed' ? 'look.sealed' : `files.${got.k}`)}</p>
      {got.k === 'failed' && <Button size="sm" variant="secondary" onPress={() => setAgain((n) => n + 1)}>{t('again')}</Button>}
      {got.k !== 'reading' && ways}
    </div>
  );
}

/** No right at all: its scripts don't run, it can't reach the Hub around it, and it loads nothing and leads nowhere (lookPage.ts). */
function WebPage({ name, text }: { name: string; text: string }) {
  const page = useMemo(() => lookPage(text), [text]);
  return <iframe className={s.lookPage} title={name} sandbox="" referrerPolicy="no-referrer" allow="" srcDoc={page} />;
}

function Table({ name, text }: { name: string; text: string }) {
  const t = useStrings(strings);
  const all = tableRows(text, /\.tsv$/iu.test(name) ? '\t' : ',');
  const [head = [], ...rows] = all;
  const wide = Math.max(1, ...all.slice(0, ROWS).map((r) => r.length));
  const columns = Array.from({ length: wide }, (_, i) => ({ id: String(i), label: head[i] ?? '' }));
  return (
    <div className={s.look}>
      <StaticTable label={name} columns={columns} rows={rows.slice(0, ROWS).map((r, i) => ({ id: String(i), cells: columns.map((_, c) => r[c] ?? '') }))} />
      {rows.length > ROWS && <p className={s.quiet}>{t('look.rows', { n: ROWS, all: rows.length })}</p>}
    </div>
  );
}
