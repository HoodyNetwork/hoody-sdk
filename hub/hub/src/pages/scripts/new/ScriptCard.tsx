// "Your script so far": the side card of the New script wizard's fill-in steps (What, Where, Build / Write / Fill).
// Lists only the facts decided so far (remaining steps summarized in one quiet line below), wraps long paths cleanly
// at slash boundaries, and shows the draft's state with a dot+word StatusPill. Read-only: ready when drawn.
import { AnatomySection, Facts, Row, RowNote, StatusPill, useStrings, type Fact } from '@kit';
import strings from '../strings.en.json';

export type CardState = 'draft' | 'building' | 'notBuilt' | 'ready';

export interface ScriptCardProps {
  state: CardState;
  /** The index of the step shown now (0 = What it does). */
  step: number;
  /** The way: the AI way shows the description, the idea way the idea's name. */
  what: string | null;
  route: string;
  routeOk: boolean;
  computer: string;
  runs: string;
  link: boolean;
  /** Lines of code, or null while there is none (or an idea, which the agent writes). */
  lines: number | null;
  idea: boolean;
}

const READY = { kind: 'ready' } as const;
const TONE = { draft: 'neutral', building: 'info', notBuilt: 'danger', ready: 'ok' } as const;

/** Insert a zero-width break opportunity after each slash so long routes wrap cleanly at segments, never mid-word. */
const wrapRoute = (route: string): string => route.replace(/\//g, '/\u200B');

export function ScriptCard(p: ScriptCardProps) {
  const t = useStrings(strings);
  // Values as nodes: Facts would autolink a string; the description, the name and the route are shown as written.
  const items: Fact[] = [];
  const pending: string[] = [];

  if (p.what) items.push({ label: t('flow.rail.what'), value: <>{p.what}</> });
  else pending.push(t('flow.rail.what').toLowerCase());

  if (p.routeOk) {
    const shown = wrapRoute(p.route);
    items.push({
      label: t('flow.card.at'),
      value: <>{p.step === 0 ? t('flow.card.suggested', { route: shown }) : shown}</>,
      mono: true,
    });
  } else pending.push(t('flow.card.at').toLowerCase());

  if (p.computer) items.push({ label: t('flow.rail.on'), value: <>{p.computer}</> });
  else pending.push(t('flow.rail.on').toLowerCase());

  if (p.step >= 1) {
    items.push({ label: t('flow.rail.runs'), value: <>{p.runs}</> });
    items.push({ label: t('flow.rail.link'), value: p.link ? t('flow.rail.linkOn') : t('flow.rail.linkOff') });
  } else {
    pending.push(t('flow.rail.runs').toLowerCase());
    pending.push(t('flow.rail.link').toLowerCase());
  }

  if (p.idea) items.push({ label: t('flow.card.code'), value: t('flow.card.idea') });
  else if (p.lines) items.push({ label: t('flow.card.code'), value: t('flow.card.codeLines', { count: p.lines }) });
  else pending.push(t('flow.card.code').toLowerCase());

  return (
    <AnatomySection id="new-card" title={t('flow.rail.title')} state={READY}>
      <Row>
        <StatusPill plain dot tone={TONE[p.state]}>{t(`flow.card.state.${p.state}`)}</StatusPill>
      </Row>
      {items.length > 0 ? <Facts layout="spec" columns={1} items={items} /> : null}
      {pending.length > 0 ? <RowNote>{t('flow.card.next', { items: pending.join(', ') })}</RowNote> : null}
    </AnatomySection>
  );
}
