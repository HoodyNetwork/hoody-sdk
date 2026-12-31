// Sample data only: there is no computer behind it, so the screen shows a drawn page for the site that is open. It is
// laid out as wide as a real browser's window (inside/start.ts SCREEN) and drawn smaller as a whole, as a real picture is: a tile
// and the large screen show the same.
import { Fragment, type ReactNode } from 'react';
import { useStrings } from '@kit';
import { PAGES, type SamplePage } from './sample/pages';
import strings from './strings.en.json';
import s from './sample.module.css';

const LIGHT = __HUB_FIXTURES__ ? new URL('./sample/home-light.webp', import.meta.url).href : '';
const DARK = __HUB_FIXTURES__ ? new URL('./sample/home-dark.webp', import.meta.url).href : '';

export function SampleScreen({ captcha, approval = false, site }: { captcha: boolean; approval?: boolean; site: string }) {
  const t = useStrings(strings);
  // The page doesn't know the site of a long unused browser; its screen shows one all the same.
  const page = PAGES[captcha ? 'check' : approval ? 'approve' : site || 'duckduckgo.com'];
  if (page) return <div className={s.frame} role="img" aria-label={t('sample')}><div className={s.page} data-kind={page.kind} aria-hidden="true">{'top' in page && <div className={s.top}>{page.top}</div>}<Drawn page={page} /></div></div>;
  if (site === 'about:blank') return <div className={s.frame} role="img" aria-label={t('emptyTab')} />;
  return (
    <div className={s.frame}>
      <img className={s.light} src={LIGHT} alt={t('sample')} />
      <img className={s.dark} src={DARK} alt="" />
    </div>
  );
}

const Rows = ({ rows }: { rows: readonly (readonly [string, string, string])[] }) =>
  <div className={s.table}>{rows.map(([name, words, end]) => <p key={name}><b>{name}</b><span>{words}</span><i>{end}</i></p>)}</div>;

const Pairs = ({ rows, className, children }: { rows: readonly (readonly [string, string])[]; className?: string; children?: ReactNode }) =>
  <div className={className}>{children}{rows.map(([name, value]) => <p key={name}><span>{name}</span><b>{value}</b></p>)}</div>;

function Drawn({ page }: { page: SamplePage }) {
  switch (page.kind) {
    case 'repo': return <>
      <div className={s.tabs}>{page.tabs.map(tab => <span key={tab}>{tab}</span>)}</div>
      <div className={s.beside}>
        <div className={s.text}><h4>{page.name}</h4><Rows rows={page.rows} /><div className={s.good}>{page.note}</div></div>
        <Pairs className={s.about} rows={page.side}><p>{page.about}</p></Pairs>
      </div>
    </>;
    case 'docs': return (
      <div className={s.split}>
        <div className={s.nav}>{page.nav.map((row, i) => <span key={row} data-on={i === 2 || undefined}>{row}</span>)}</div>
        <div className={s.text}>{page.parts.map(([name, text, code]) => <Fragment key={name}><h4>{name}</h4><p>{text}</p><pre>{code}</pre></Fragment>)}</div>
      </div>
    );
    case 'numbers': return <>
      <Pairs className={s.figures} rows={page.figures} />
      <h5>{page.name}</h5>
      <svg className={s.bars} viewBox={`0 0 ${page.bars.length * 10} 100`} preserveAspectRatio="none">
        {page.bars.map((n, i) => <rect key={i} x={i * 10} y={100 - n} width="7" height={n} data-high={n > 50 || undefined} />)}
      </svg>
      <Rows rows={page.rows} />
    </>;
    case 'results': return <>
      <div className={s.query}>{page.query}</div>
      <div className={s.results}>{page.rows.map(([site, name, words]) => <p key={site}><i>{site}</i><b>{name}</b><span>{words}</span></p>)}</div>
    </>;
    case 'ask': return <>
      <h4>{page.name}</h4>
      <p className={s.line}>{page.text}</p>
      <pre>{page.lines.map(([sign, line]) => <span key={line} data-sign={sign}>{sign + ' ' + line}</span>)}</pre>
      <div className={s.button}>{page.button}</div>
    </>;
    case 'check': return <><h4>{page.name}</h4><p>{page.text}</p><div className={s.box}><i />{page.box}</div></>;
  }
}
