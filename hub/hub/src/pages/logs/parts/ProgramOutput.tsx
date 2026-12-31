// The Programs source: a program's recent output as one snapshot (never timed, never live), in a
// content-hugging output block with client-side find and a single aligned control bar.
import { hostEnv } from '@core';
import { programChoices } from '../pickers';
import { ActionMenu, Button, EmptyState, NumberField, ProgramPicker, Row, RowNote, SegmentedControl, Skeleton, numberFits, useBusyMark } from '@kit';
import { Fragment, useMemo, useRef, useState } from 'react';
import { ThingLink } from '../../../kit/thing';
import type { ProgramEnd, ProgramsState, SnapState } from '../controller';
import { endWords } from './programEnd';
import { HubLogsScrub } from '../scrub';
import { findLines } from '../logic';
import s from './Logs.module.css';
import { shortClock, type T } from './words';

export interface ProgramOutputProps {
  t: T;
  state: ProgramsState | null;
  channel: 'stdout' | 'stderr';
  port: number | null;
  find: string;
  /** The last read failed (the page's band says so): with no output kept, nothing is drawn as still loading. */
  failed?: boolean;
  onProgram: (id: string) => void;
  onChannel: (c: 'stdout' | 'stderr') => void;
  onPort: (p: number) => void;
  /** Kept for caller compatibility; Refresh lives once in the main Logs toolbar. */
  onRefresh?: () => void;
  onExplain: (lines: string[], name: string) => void;
  /** Hands the program and its last lines to an agent; absent where none can be asked. */
  onAgent?: (lines: string[], name: string, ended: string | null) => void;
  /** How the program stands; null: not known. */
  end?: ProgramEnd | null;
  /** The program's own page; absent where this Hub has none. */
  programHref?: ((id: string) => string) | undefined;
}

const PORT_FORMAT = { useGrouping: false, maximumFractionDigits: 0 } as const;
/** Lines drawn as one block, which the browser skips while it is out of sight: 10,000 lines cost what the visible ones do. */
const BLOCK = 100;

function Marked({ line, q }: { line: string; q: string }) {
  if (!q) return <>{line}</>;
  const low = line.toLowerCase(), at: number[] = [];
  for (let i = low.indexOf(q); i >= 0; i = low.indexOf(q, i + q.length)) at.push(i);
  if (!at.length) return <>{line}</>;
  const out: React.ReactNode[] = [];
  let last = 0;
  at.forEach((i, n) => {
    out.push(line.slice(last, i), <mark key={n} className={s.mark}>{line.slice(i, i + q.length)}</mark>);
    last = i + q.length;
  });
  out.push(line.slice(last));
  return <>{out.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</>;
}

export function outputLines(snap: SnapState, q: string): string[] {
  if (!snap || !('text' in snap)) return [];
  const all = snap.text ? snap.text.split('\n') : [];
  if (all.length && all[all.length - 1] === '') all.pop();
  return findLines(all, q);
}

/** Render a program's recent output snapshot with picker, inline port stepper, channel switch, and Explain menu. */
export function ProgramOutput({ t, state, channel, port, find, failed = false, onProgram, onChannel, onPort, onExplain, onAgent, end, programHref }: ProgramOutputProps) {
  const cur = state && state.current;
  const q = find.trim().toLowerCase();
  const snap = state && state.snap;
  const lines = useMemo(() => outputLines(snap, q), [snap, q]);
  // The agent gets the program's own last lines, also while a search shows only some of them.
  const all = useMemo(() => outputLines(snap, ''), [snap]);
  const toCopy = useMemo(() => HubLogsScrub.stripSnapshot(lines.join('\n')), [lines]);
  const ended = endWords(t, end);
  // The e2e search proofs' settle hook: the root is marked while the snapshot loads.
  const root = useRef<HTMLDivElement>(null);
  // A failed read with no output kept is not loading: the band over the page says what failed.
  const waiting = !snap ? !failed : 'busy' in snap;
  useBusyMark(root, waiting);
  // A port outside the program's range stays as typed with its field's words; the output stays that of the last good one.
  const [noPort, setNoPort] = useState<{ of: string; n: number } | null>(null);
  const shownPort = `${cur ? cur.id : ''}:${port ?? ''}`;
  if (!state || !cur) return <Skeleton variant="detail" immediate />;
  return (
    <div className={hostEnv().browserPage ? s.prog : `${s.prog} ${s.outTerm}`} ref={root}>
      <Row gap={2} wrap>
        <ProgramPicker label={t('prog.pick')} programs={programChoices(state.list, t)} value={cur.id} onChange={onProgram} />
        {/* A port is an identifier, not a quantity: never grouped ("8081", not "8,081"); inline without floating label. */}
        {cur.range && (
          <NumberField
            aria-label={t('prog.port')}
            width="xs"
            value={noPort?.of === shownPort ? noPort.n : port ?? cur.range.start}
            minValue={cur.range.start}
            maxValue={cur.range.end}
            formatOptions={PORT_FORMAT}
            onChange={(v) => {
              const fits = numberFits(v, cur.range?.start, cur.range?.end);
              setNoPort(fits ? null : { of: shownPort, n: v });
              if (fits && Number.isFinite(v)) onPort(v);
            }}
          />
        )}
        <SegmentedControl label={t('prog.channel')} value={channel} onChange={onChannel} items={[{ id: 'stdout', label: t('prog.out') }, { id: 'stderr', label: t('prog.err') }]} />
      </Row>
      {/* Whose lines these are, how it ended, and the one thing to do about it. */}
      <div className={s.whose}>
        <ThingLink
          kind="program"
          name={cur.name}
          href={programHref?.(cur.id)}
          {...(ended ? { state: { tone: 'failed' as const, label: t('prog.ended') } } : {})}
        />
        {ended && <span className={s.ended}>{ended}</span>}
        <span className={s.whoseAct}>
          {onAgent && (
            <Button variant={ended ? 'primary' : 'secondary'} icon="agent" isDisabled={!all.length} disabledReason={waiting ? t('act.explainWait') : t('act.explainEmpty')} onPress={() => onAgent(all, cur.name, ended)}>{t(ended ? 'agent.repair' : 'agent.look')}</Button>
          )}
          <ActionMenu
            plain
            size="toolbar"
            label={t('act.more')}
            items={[
              {
                id: 'explain',
                label: t('act.explain'),
                icon: 'sparkle',
                isDisabled: !lines.length,
                disabledReason: waiting ? t('act.explainWait') : t('act.explainEmpty'),
                onAction: () => onExplain(lines, cur.name),
              },
              ...(lines.length ? [{ id: 'copy', label: t('prog.copy'), icon: 'copy' as const, copy: toCopy, onAction: () => undefined }] : []),
            ]}
          />
        </span>
      </div>
      {waiting ? <Skeleton variant="detail" immediate />
        : !snap || 'busy' in snap ? null
        : 'big' in snap ? <EmptyState place="frame" icon="logs" title={t('prog.tooBig')} size="sm" />
        : !lines.length ? (
          <>
            <EmptyState place="frame" icon="logs" title={q ? t('st.noMatch') : t('prog.empty')} size="sm" />
            <RowNote>{t('prog.notTimedShort')}</RowNote>
          </>
        )
        : (
          <>
            {/* A scrolling output must be reachable by keyboard. */}
            {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
            <pre className={`${s.out} ${hostEnv().browserPage ? s.outCap : s.outTerm}`} /* reason: a program's own output lines with find marks, not code or JSON: no language to colour */ tabIndex={0} aria-label={t('prog.title')}>{Array.from({ length: Math.ceil(lines.length / BLOCK) }, (_, b) => (
              <div key={b} className={s.block} style={{ containIntrinsicBlockSize: `auto ${Math.min(BLOCK, lines.length - b * BLOCK) * 20}px` }}>
                {lines.slice(b * BLOCK, (b + 1) * BLOCK).map((l, i) => <div key={i}><Marked line={l} q={q} /></div>)}
              </div>
            ))}</pre>
            <p className={s.one} aria-live="polite">{t('prog.foot', { time: shortClock(snap.at) })}</p>
          </>
        )}
    </div>
  );
}
