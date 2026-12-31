// Improve: what should be different. One press on a wish counts at once and closes the sheet; own words need "Use this".
import { Band, Button, Drawer, Heading, Stack, TextButton, TextField, useStrings } from '@kit';
import { useState } from 'react';
import { changes, pageIn, useChange } from '../data';
import { useHere } from '../here';
import { refusedOf } from '../parse';
import { WISHES, oneLine } from '../words';
import type { Feed, FeedPage } from '../types';
import { useReaders } from './readers';
import strings from '../strings.en.json';
import tips from './Tips.strings.en.json';
import { ChangeOutcome } from './ChangeOutcome';
import { Panel } from './Panel';
import { useSheetFocus, useSheetNeeds } from './sheetFocus';
import s from '../feed.module.css';

/** The agent takes this many characters. */
const WISH_MOST = 200;
/** It keeps this many wishes of a Feed. */
const WISHES_MOST = 10;

export interface ImproveSheetProps {
  feed: Feed;
  /** In the card's place, not over it (Panel.tsx Instead). */
  inline?: boolean | undefined;
  onClose: () => void;
  /** The wish is taken: its line stands on the next card. `preset` is its string key, null for own words. */
  onWish: (id: string, text: string, preset: string | null) => void;
  onPage: (page: FeedPage) => void;
  /** To the list where a wish can be removed. */
  onLearned: () => void;
}

export function ImproveSheet({ feed, inline, onClose, onWish, onPage, onLearned }: ImproveSheetProps) {
  const t = useStrings(strings);
  const tip = useStrings(tips);
  const closeFocus = useSheetFocus();
  const needs = useSheetNeeds();
  const add = useChange(changes.addWish);
  const [text, setText] = useState('');
  const here = useHere();
  const readers = useReaders();
  // The agent refuses one more: a wish has to go first.
  const full = feed.settings.wishes.length >= WISHES_MOST;
  const say = async (words: string, preset: string | null): Promise<void> => {
    const raw = await add.run({ feed: feed.id, text: words });
    if (raw === null) return;
    const page = pageIn(raw);
    if (page) onPage(page);
    onWish(wishIdIn(page, words), words, preset);
    // Closed meanwhile: what stands open now is another sheet, and it stays.
    if (here()) onClose();
  };
  const use = (): void => {
    // One line, as the agent keeps it.
    const words = oneLine(text);
    if (words && !add.running && !full) void say(words, null);
  };
  const primary = <Button variant="primary" busy={add.running} isDisabled={full || text.trim() === ''} disabledReason={t(full ? 'improve.full' : 'improve.empty')} onPress={use}>{t('improve.use')}</Button>;
  /** What was said before, to read it and to remove one. */
  const before = feed.settings.wishes.length > 0 && !full ? <Button chip={false} onPress={onLearned}>{t('top.learned')}</Button> : undefined;
  const outcome = add.outcome ? <ChangeOutcome change={add} words={refusedOf(add.error).code === 'too_many' ? t('improve.full') : undefined} /> : undefined;
  const body = (
    <Stack gap={4}>
      {full && <Band size="table" actions={<TextButton onPress={onLearned}>{t('top.learned')}</TextButton>}>{t('improve.full')}</Band>}
      <TextField label={t('improve.label')} placeholder={t('improve.placeholder')} value={text} onChange={setText} onEnter={use} maxLength={WISH_MOST} {...readers} />
      {/* With no room for one more, none of them can be pressed: the band above says what to do first. */}
      {!full && (
        <Stack gap={2}>
          <Heading>{t('improve.wishes')}</Heading>
          <div className={s.wishes}>
            {WISHES.map((w) => <Button key={w.key} variant="bubble" isDisabled={add.running} onPress={() => void say(w.text, w.key)}>{t(w.key)}</Button>)}
          </div>
        </Stack>
      )}
    </Stack>
  );
  if (inline) return <Panel title={t('improve.title')} primary={primary} secondary={before} outcome={outcome}>{body}</Panel>;
  return (
    <Drawer
      sign="feed"
      isOpen
      onOpenChange={(o) => { if (!o) onClose(); }}
      closeFocus={closeFocus}
      actions={needs}
      overlayId="feed-improve"
      resizeKey="feed-improve"
      size="sm"
      title={t('improve.title')}
      why={tip('improve')}
      primary={primary}
      secondary={before}
      dirty={text.trim() !== ''}
      {...(add.running ? {} : { guardParams: ['sheet'] })}
      busy={add.running}
      outcome={outcome}
    >
      {body}
    </Drawer>
  );
}

/** The new wish's id, from the page the agent answers with; '' when it cannot be read (the line then has no Undo). */
const wishIdIn = (page: FeedPage | null, text: string): string => page?.feed.settings.wishes.findLast((w) => w.text === text)?.id ?? '';
