// The downloads of the chosen computer, under the window's fields: what runs now with how far it is and its Cancel, then the last ones
// that ended, each with Again. Whoever started them: this tab's own come from its memory (data.ts), the rest from the computer's list
// of running downloads and its history. The link is never shown; Again reads it from the record at the press (data.ts again).
// A send whose answer was lost says "Not sure" here; checking it is Transfers' row.
import { Band, Meter, Row, TextButton, formatBytes, formatRelative, useSearchParam, useStrings } from '@kit';
import { useState } from 'react';
import { Area, Rows, ThingRow, type ThingState } from '@kit/look';
import { useCanChange, type FilesComputer } from '../data';
import { displayName } from '../logic';
import { again, cancel, cancelRunning, usePast, useRunning, type AfterResult, type LinkEntry } from './data';
import { folderName, progressOf, useLinkLines } from './LinkBand';
import type { FailReason, LinkRecord } from './logic';
import { unsentWords } from './unsent';
import strings from './link.strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;
/** Ended ones shown; the rest is in the computer's history. */
const PAST = 3;

const TONE: Record<LinkEntry['state'], ThingState['tone']> = {
  sending: 'soon', waiting: 'soon', accepted: 'soon', done: 'on', unchecked: 'on', missing: 'bad', failed: 'bad', cancelled: 'off', unknown: 'unsure', gone: 'unsure', refused: 'bad', busy: 'bad', notSent: 'bad',
};
const RECORD: Record<LinkRecord['status'], LinkEntry['state']> = { downloading: 'accepted', completed: 'done', failed: 'failed', cancelled: 'cancelled' };
const NOT_STARTED: ReadonlySet<LinkEntry['state']> = new Set(['refused', 'busy', 'notSent']);

function stateOf(t: T, state: LinkEntry['state'], e?: LinkEntry): ThingState {
  if (e?.step) return { tone: 'soon', label: t(`st.${e.step}`) };
  if (e?.after?.sum === 'other') return { tone: 'bad', label: t('st.done') };
  return { tone: TONE[state], label: NOT_STARTED.has(state) ? t('st.notStarted') : t(`st.${state}` as 'st.done') };
}

function afterWords(t: T, a: AfterResult | undefined): string[] {
  if (!a) return [];
  return [
    a.sum === 'ok' ? t('after.sumOk') : a.sum === 'other' ? t('after.sumOther') : a.sum === 'unread' ? t('after.sumUnread') : '',
    a.replace === 'done' ? t('after.replaced') : a.replace === 'kept' ? t('after.kept') : a.replace === 'unsure' ? t('after.replaceUnsure') : '',
    a.unpack === 'done' ? t('after.unpacked', { into: displayName(a.into ?? '') }) : a.unpack === 'failed' ? t('after.unpackFailed') : a.unpack === 'unsure' ? t('after.unpackUnsure') : '',
  ].filter(Boolean);
}

interface Line {
  readonly id: string;
  readonly name: string;
  readonly folder: string;
  readonly state: LinkEntry['state'];
  readonly rec: LinkRecord | undefined;
  readonly e?: LinkEntry;
  readonly why: FailReason | null;
}

export function LinkList({ c, isDisabled, onLeave }: { c: FilesComputer; isDisabled: boolean; onLeave: () => void }) {
  const t = useStrings(strings);
  const canChange = useCanChange();
  const [, setTab] = useSearchParam('tab');
  const { mine } = useLinkLines(c);
  const running = useRunning(c, true);
  const past = usePast(c, true);
  const [asked, setAsked] = useState<ReadonlySet<string>>(new Set());
  const [said, setSaid] = useState<{ readonly id: string; readonly words: string } | null>(null);

  const own = new Set(mine.map(({ e }) => e.id));
  const lines: Line[] = mine.map(({ e, rec }) => ({ id: e.id, name: e.savedAs ?? (rec?.filename || e.filename), folder: e.folder, state: e.state, rec, e, why: e.why ?? null }));
  const seen = new Set(own);
  for (const r of [...(running.data ?? []).filter((x) => x.status === 'downloading'), ...(past.data ?? [])]) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    lines.push({ id: r.id, name: r.filename || 'download', folder: r.directory || '/', state: RECORD[r.status], rec: r, why: r.why });
  }
  const goes = (l: Line) => l.state === 'sending' || l.state === 'waiting' || l.state === 'accepted' || !!l.e?.step;
  const shown = [...lines.filter(goes), ...lines.filter((l) => !goes(l)).slice(0, PAST)];
  if (shown.length === 0) {
    return running.isError && past.isError ? <Band tone="warn" size="table" error={past.error}>{t('list.failed', { computer: c.name })}</Band> : null;
  }

  const press = async (id: string, run: () => Promise<unknown>) => {
    setAsked((s) => new Set(s).add(id));
    setSaid(null);
    try { await run(); } finally { setAsked((s) => { const n = new Set(s); n.delete(id); return n; }); }
  };
  const stop = (l: Line) => press(l.id, () => (l.e || !l.rec ? cancel(c, l.id) : cancelRunning(c, l.rec)));
  const repeat = (l: Line) => press(l.id, async () => {
    const r = await again(c, l.id);
    if (r.code === 'NO_LINK' || r.code === 'NO_RECORD') setSaid({ id: l.id, words: t('row.noLink', { computer: c.name }) });
    // One with an id has a line of its own, which says why it did not start.
    else if (!r.id) setSaid({ id: l.id, words: unsentWords(t, r, c.name) });
  });

  const wordsOf = (l: Line): string => {
    if (said?.id === l.id) return said.words;
    if (l.e?.stopFailed) return t('cancelFailed');
    const at = l.rec?.endedAt ?? l.rec?.startedAt ?? null;
    const size = l.e?.size ?? l.rec?.fileSize ?? null;
    const parts = l.state === 'accepted' ? [progressOf(t, l.rec).words]
      : NOT_STARTED.has(l.state) ? [unsentWords(t, { id: l.id, state: l.state, ...(l.e?.code ? { code: l.e.code } : {}) }, c.name)]
        : l.state === 'failed' ? [l.why ? t(`why.${l.why}`) : '', at === null ? '' : formatRelative(at * 1000)]
          : l.state === 'done' || l.state === 'unchecked' ? [...afterWords(t, l.e?.after), size === null ? '' : formatBytes(size), at === null || l.e ? '' : formatRelative(at * 1000)]
            : [at === null || l.e ? '' : formatRelative(at * 1000)];
    return [...parts, NOT_STARTED.has(l.state) ? '' : t('row.to', { folder: folderName(c, l.folder) })].filter(Boolean).join(' · ');
  };

  return (
    <Area title={t('list.title', { computer: c.name })} action={<TextButton onPress={() => { onLeave(); setTab('transfers'); }}>{t('list.all')}</TextButton>}>
        <Rows label={t('list.title', { computer: c.name })}>
          {shown.map((l) => {
            const name = displayName(l.name);
            const pct = l.state === 'accepted' ? progressOf(t, l.rec).pct : null;
            const off = isDisabled || !canChange || asked.has(l.id);
            const ended = !goes(l) && l.state !== 'unknown' && !NOT_STARTED.has(l.state);
            return (
              <ThingRow
                key={l.id} name={name} line={wordsOf(l)} state={stateOf(t, l.state, l.e)}
                actions={l.state === 'accepted' ? (
                  <Row gap={2}>
                    {pct === null ? null : <Meter value={pct} tone="neutral" label={name} />}
                    <TextButton aria-label={t('row.cancel', { name })} isDisabled={off} onPress={() => void stop(l)}>{t('cancel')}</TextButton>
                  </Row>
                ) : ended ? <TextButton aria-label={t('row.againName', { name })} isDisabled={off} onPress={() => void repeat(l)}>{t('row.again')}</TextButton> : undefined}
              />
            );
          })}
        </Rows>
    </Area>
  );
}
