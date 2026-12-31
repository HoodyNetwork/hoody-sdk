// The Map: every question of this Feed by its area, with what is decided, made, answered for the person, or still open.
// A press on a row decides it anew here; Take back opens a question again that was answered for the person.
import { Button, Drawer, Drawing, Icon, EmptyState, ErrorState, Heading, Skeleton, Stack, StatusPill, TextButton, TextField, artTodo, formatDateTime, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { changes, pageIn, useAt, useChange, useMap } from '../data';
import { keepTyped, onTheirWay, typedFor, typedLast } from '../own';
import { PLACE } from '../words';
import type { FeedPage, Place } from '../types';
import { useReaders } from './readers';
import strings from '../strings.en.json';
import { ChangeOutcome } from './ChangeOutcome';
import { Panel } from './Panel';
import { Said } from './Said';
import { useSheetFocus, useSheetNeeds } from './sheetFocus';
import s from '../feed.module.css';

export interface MapSheetProps {
  feed: string;
  /** Opens at this question, to answer it. */
  place?: string | undefined;
  /** What stands in its field at first, when it is not what the Map says: one's own words, whole. */
  text?: string | undefined;
  /** `text` is taken over and kept with what is written here (own.ts): it is not handed over again, or a Map that stands anew
   *  (the window got narrow, a tablet was turned) would begin with it once more, over what was written since. */
  onTaken?: (() => void) | undefined;
  /** In the right frame of a wide page, not over it. */
  inline?: boolean | undefined;
  onClose: () => void;
  onPage: (page: FeedPage) => void;
  /** This place was decided here, with this value; without one it was taken back. */
  onDecided: (place: string, value?: string) => void;
}

const TONE = { open: 'warn', decided: 'ok', made: 'ok', for_you: 'info', ignored: 'neutral' } as const;
/** The agent takes this many characters. */
const VALUE_MOST = 400;

export function MapSheet({ feed, place, text, onTaken, inline, onClose, onPage, onDecided }: MapSheetProps) {
  const t = useStrings(strings);
  const map = useMap(feed);
  const decide = useChange(changes.decide);
  const takeBack = useChange(changes.takeBack);
  // In the right frame nothing asks before another tab is opened, so what is written stays (own.ts) and opens again.
  const here = useAt();
  const name = `map/${typeof here === 'string' ? here : here.key}/${feed}/`;
  const opened = (id: string): { id: string; value: string | null } => ({ id, value: typedFor(name + id) });
  const [edit, setEdit] = useState<{ id: string; value: string | null } | null>(() => {
    const id = place ?? typedLast(name);
    return id ? { ...opened(id), ...(text === undefined ? {} : { value: text }) } : null;
  });
  // Words that came along are kept from the start, as what is written here is: their card has let go of them. An answer the
  // Map has already is not kept.
  useEffect(() => {
    if (place !== undefined && text !== undefined && map.data?.find((p) => p.id === place)?.value !== text) keepTyped(name + place, text);
    if (text !== undefined) onTaken?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the Map opens with them: never over what is written since
  }, []);
  const at = edit && map.data?.find((p) => p.id === edit.id);
  const value = edit?.value ?? at?.value ?? '';
  const forget = (): void => { if (at) keepTyped(name + at.id, null); };
  // Opened by itself with words kept from before: nobody pressed Change, so the keyboard stays where it is (on the tabs).
  const again = useRef(place === undefined && edit !== null);
  // Change was pressed: the next thing to do is to write. The first letter takes the place of the old answer; words that
  // were not taken before are gone on with.
  const field = useRef<HTMLTextAreaElement>(null);
  const readers = useReaders();
  const editing = at?.id;
  const goesOn = typeof edit?.value === 'string';
  useEffect(() => {
    const el = editing ? field.current : null;
    if (!again.current) el?.focus({ preventScroll: true });
    if (editing) again.current = false;
    el?.setSelectionRange(goesOn ? el.value.length : 0, el.value.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as the field opens, never while somebody writes in it
  }, [editing]);

  const took = (raw: unknown, id: string, said?: string): boolean => {
    const page = raw === null ? null : pageIn(raw);
    if (page) onPage(page);
    if (raw !== null) onDecided(id, said);
    return raw !== null;
  };
  const long = value.trim().length > VALUE_MOST;
  const save = async (): Promise<void> => {
    if (!at || value.trim() === '' || long) return;
    const said = value.trim();
    keepTyped(name + at.id, value);
    onTheirWay(name + at.id);
    // Another question opened meanwhile keeps its field and its words.
    if (!took(await decide.run({ feed, place: at.id, value: said }), at.id, said)) {
      // Not taken, or nobody knows: they stay in the field. A reload finds only what was changed since, never an answer that may be there.
      const still = typedFor(name + at.id);
      if (still !== null && still.trim() !== said) keepTyped(name + at.id, still);
      return;
    }
    // Also when another tab is shown by now; not what was written after the press.
    if (typedFor(name + at.id)?.trim() === said) forget();
    setEdit((e) => (e?.id === at.id ? null : e));
  };
  const areas = [...new Set((map.data ?? []).map((p) => p.area))];
  // Not the kit's ItemList: its second line is one line high, and an answer here can be a whole sentence.
  // The whole row is the press (its button reaches over it); only Take back stands on its own.
  const row = (p: Place) => (
    <li key={p.id} className={s.mapRow}>
      <div className={s.mapText}>
        <TextButton className={s.mapOpen!} aria-label={t(p.state === 'open' ? 'map.answerWhat' : 'map.changeWhat', { question: p.question })} onPress={() => setEdit(opened(p.id))}><span data-literal=""><Said>{p.question}</Said></span></TextButton>
        {p.value !== '' && <span className={s.mapValue} data-literal=""><Said>{p.value}</Said></span>}
        {p.at > 0 && p.state !== 'open' && <span className={s.small}>{formatDateTime(p.at)}</span>}
      </div>
      <StatusPill tone={TONE[p.state]}>{t(PLACE[p.state])}</StatusPill>
      {p.state === 'for_you' && <Button size="sm" chip={false} className={s.mapBack!} aria-label={t('map.takeBackWhat', { question: p.question })} busy={takeBack.running} onPress={() => void takeBack.run({ feed, place: p.id }).then((raw) => took(raw, p.id))}>{t('map.takeBack')}</Button>}
      <Icon name="chevron-right" size="sm" />
    </li>
  );
  const outcome = decide.outcome ? <ChangeOutcome change={decide} /> : takeBack.outcome ? <ChangeOutcome change={takeBack} /> : undefined;
  const editor = at ? {
    // Only a look at the list: what is written stays and is there when the question opens again.
    onBack: () => setEdit(null),
    primary: <Button variant="primary" busy={decide.running} isDisabled={value.trim() === '' || long} {...(long ? { disabledReason: t('map.long', { count: VALUE_MOST }) } : {})} onPress={() => void save()}>{t('map.save')}</Button>,
  } : {};
  const body = map.isError && !map.data ? <ErrorState size="sm" title={t('map.failed')} error={map.error} onRetry={() => void map.refetch()} />
    : !map.data ? <Skeleton variant="list" rows={6} />
    : at ? <TextField label={t('map.value', { question: at.question })} value={value} onChange={(v) => { keepTyped(name + at.id, v === at.value ? null : v); setEdit({ id: at.id, value: v }); }} multiline rows={3} inputRef={field} {...readers} {...(long ? { errorMessage: t('map.long', { count: VALUE_MOST }) } : {})} />
    : map.data.length === 0 ? <EmptyState size="sm" icon="board" picture={<Drawing art={artTodo} />} title={t('map.empty')} />
    : (
      <Stack gap={4}>
        {areas.map((area) => (
          <Stack gap={2} key={area}>
            <Heading>{area || t('map.noArea')}</Heading>
            <ul className={s.rows} aria-label={area || t('map.noArea')}>{map.data!.filter((p) => p.area === area).map(row)}</ul>
          </Stack>
        ))}
      </Stack>
    );

  const focus = useSheetFocus();
  const needs = useSheetNeeds();
  if (inline) return <Panel title={at ? at.question : t('map.title')} {...editor} outcome={outcome}>{body}</Panel>;
  return (
    <Drawer
      sign="feed"
      isOpen
      onOpenChange={(open) => { if (!open) { forget(); onClose(); } }}
      closeFocus={focus}
      actions={needs}
      overlayId="feed-map"
      resizeKey="feed-map"
      size="md"
      title={t('map.title')}
      subtitle={t('map.sub')}
      {...editor}
      dirty={at !== undefined && edit?.value !== null && edit?.value !== at?.value}
      {...(decide.running ? {} : { guardParams: ['sheet'] })}
      busy={decide.running}
      outcome={outcome}
    >
      {body}
    </Drawer>
  );
}
