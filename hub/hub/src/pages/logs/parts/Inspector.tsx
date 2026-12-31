// The inspector: what happened (the title, with when, how long and where from as one quiet line under it), a script run's
// recent output and the technical details in two blocks (the request, then the rest), always open (that is what the
// inspector is for), each a spec sheet of facts.
// The actions are the pane's: Explain (the one primary, last) with "Around this moment" beside it in the sticky footer
// (InspectorFooter, ListDetailPage `detailFooter`), and the places ("This computer" first) plus "Copy for support" in
// the header's ⋯: three buttons did not fit the pane's width and broke into two rows.
import { Band, Button, DetailBody, DetailFooter, DetailHeader, EndOutput, ErrorState, Facts, RowNote, Skeleton, Stack, StatusPill, SubSection, formatNumber, maskId, webAddress, type Fact } from '@kit';
import { Fragment, type ReactNode } from 'react';
import type { OutState } from '../controller';
import { durationOf, leadOf, outcomeOf, sourceOf, supportLine, techGroups, titleOf, toneOf, type BotRow, type DataItem } from '../logic';
import s from './Logs.module.css';
import { asTx, formatDuration, shortClock, type T } from './words';

export interface InspectorProps {
  t: T;
  /** A short terminal replaces the list and its header with the open row. Keep its problem counts in view. */
  kinds?: number | undefined;
  item: DataItem;
  out: OutState | undefined;
  /** The footer's Around this moment and Explain (InspectorFooter); the inspector itself does not draw them. */
  onAround: (ms: number) => void;
  onExplain: (it: DataItem) => void;
  /** Read this run's output again. */
  onRetryOut?: () => void;
  /** Where this row's computer, program, Bot or script live. */
  links?: ReadonlyArray<{ id: string; label: string; onPress: () => void }>;
  /** The lines before and after this one (Nearby). */
  nearby?: ReactNode;
  /** The error lines of the program that answered a failed request (Wrote). */
  wrote?: ReactNode;
}

export function Inspector({ t, kinds, item, out, onRetryOut, links, nearby, wrote, onExplain }: InspectorProps) {
  const tx = asTx(t);
  const o = outcomeOf(item);
  const lead = leadOf(item);
  const d = durationOf(item);
  // The header names the outcome; its quiet line gives the time, duration and source.
  const src = t(`src.${sourceOf(item)}`);
  const rest = d !== null ? t('ins.restTook', { time: shortClock(item.t), took: formatDuration(d, t), source: src }) : t('ins.rest', { time: shortClock(item.t), source: src });
  const tone = toneOf(o) === 'danger' ? 'danger' : toneOf(o) === 'ok' ? 'ok' : 'warn';
  // The places, in rowLinks' order, then the copy: the header's ⋯.
  const place = (id: string) => links?.find((l) => l.id === id);
  const computer = place('computer');
  const bots = place('bots');
  const programs = place('programs');
  const script = place('script');
  return (
    <div>
      <DetailHeader
        // A request is named by what was asked, as its row is; who answered it stands in the line below.
        titleWraps
        // A long address breaks before a "/", not inside a word.
        title={lead ? [`${lead.method} `, ...lead.path.split(/(?=\/)/).map((x, i) => <Fragment key={i}>{i > 0 && <wbr />}{x}</Fragment>)] : titleOf(item, tx)}
        {...(o === 'neutral' ? {} : { status: <span className={s.outcome}><StatusPill tone={tone} dot>{t(`out.${o}`)}</StatusPill></span> })}
        menu={[
          { id: 'explain', label: t('act.explain'), icon: 'sparkle' as const, onAction: () => onExplain(item) },
          ...(computer ? [{ id: 'computer', label: computer.label, onAction: computer.onPress }] : []),
          ...(bots ? [{ id: 'bots', label: bots.label, onAction: bots.onPress }] : []),
          ...(programs ? [{ id: 'programs', label: programs.label, onAction: programs.onPress }] : []),
          ...(script ? [{ id: 'script', label: script.label, onAction: script.onPress }] : []),
          ...(computer || bots || programs || script ? ['-' as const] : []),
          { id: 'copy', label: t('act.copy'), icon: 'copy' as const, copy: supportLine(item, tx), onAction: () => undefined },
        ]}
      />
      <DetailBody>
        <Stack gap={4}>
          <RowNote>{lead ? `${titleOf(item, tx).split(': ')[0]} · ${rest}` : rest}</RowNote>
          {kinds ? <RowNote>{t('kinds', { count: kinds, n: formatNumber(kinds) })}</RowNote> : null}
          {item.row.truncated === true && <Band size="table" tone="warn" /* noDetails: says the row was cut short, not a failed request */>{t('row.bigWhy')}</Band>}
          {item.kind === 'script' && <RunOutput key={item.k} t={t} out={out} onRetry={onRetryOut} />}
          {wrote}
          {nearby}
          {techGroups(item)
            .map((g) => ({ ...g, rows: g.rows.filter((r) => r.key !== 'time') }))
            .filter((g) => g.rows.length > 0)
            .map((g) => (
              <SubSection key={g.id} title={t(`det.group_${g.id}`)}>
                <Facts layout="spec" columns={1} label={t(`det.group_${g.id}`)} items={g.rows.map(factOf(t))} />
              </SubSection>
            ))}
        </Stack>
      </DetailBody>
    </div>
  );
}

export type InspectorFooterProps = Pick<InspectorProps, 't' | 'item' | 'onAround' | 'onExplain'> & { onAgent?: ((it: DataItem) => void) | undefined };

/** The pane's sticky footer: "Around this moment" (not for an AI helper line), then the agent, the one primary, last (Explain where
 *  no agent can be asked). Each button keeps its own key, so a row change never carries focus over. */
export function InspectorFooter({ t, item, onAround, onExplain, onAgent }: InspectorFooterProps) {
  return (
    <div className={s.footerGroup} role="group" aria-label={t('act.group')}>
      <DetailFooter>
        {item.kind !== 'helper' && (
          <Button key="around" variant="secondary" onPress={() => onAround(item.t)}>
            {t('act.around')}
          </Button>
        )}
        {onAgent
          ? <Button key="agent" variant="primary" icon="agent" onPress={() => onAgent(item)}>{t('agent.look')}</Button>
          : <Button key="explain" variant="primary" icon="sparkle" onPress={() => onExplain(item)}>{t('act.explain')}</Button>}
      </DetailFooter>
    </div>
  );
}

/** Resource, request and run ids are shown masked and copied whole. */
const ID_KEYS: ReadonlySet<string> = new Set(['item', 'request', 'exec']);

/** A long address, message or error takes the whole width under the grid. */
const WIDE_KEYS: ReadonlySet<string> = new Set(['address', 'message', 'error']);

/** Values drawn in monospace; other spec values use body font. */
const MONO_KEYS: ReadonlySet<string> = new Set(['address']);

function factOf(t: T) {
  return (r: BotRow): Fact => {
    const label = t(`det.${r.key}` as never);
    if (ID_KEYS.has(r.key) || r.id) return { label, value: maskId(r.value), copy: r.value };
    // A whole web address is a link whose ids show masked (it can grant access); Copy still takes all of it.
    if (r.key === 'address' && webAddress(r.value)) return { label, url: r.value, secretUrl: true, copy: r.value, wide: true };
    return {
      label,
      value: r.value,
      ...(MONO_KEYS.has(r.key) ? { mono: true } : {}),
      ...(r.key === 'ip' ? {} : { copy: r.value }),
      ...(WIDE_KEYS.has(r.key) ? { wide: true } : {}),
    };
  };
}

function RunOutput({ t, out, onRetry }: { t: T; out: OutState | undefined; onRetry?: () => void }) {
  if (!out) return null;
  if ('busy' in out) return <Skeleton variant="detail" />;
  if ('err' in out) return out.err === 'needs_update' || out.err === 'gone' ? null : <ErrorState size="sm" title={t('row.outErr')} {...(onRetry ? { onRetry } : {})} />;
  const label = t('lbl.recent_output');
  // A run that wrote nothing says so as the section's own sentence, with no empty block under it.
  if (!out.out.lines.length) return <SubSection title={label} description={t('row.noOut')} />;
  return (
    <SubSection title={label}>
      <EndOutput code={out.out.text} label={label} />
    </SubSection>
  );
}
