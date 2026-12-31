// The field of a question that asks for a photo or a file: the box of the Bot's own chat (bots/parts/AnswerBox.tsx), with the words
// where the Feed keeps them (own.ts). It stays while its answer can be taken back, so the files are there again after an Undo.
import { useStrings } from '@kit';
import { createContext, useContext, type Ref } from 'react';
import { AnswerBox, type AnswerBoxHandle, type AnswerBoxProps, type AnswerFile } from '../../bots/links';
import type { Card } from '../types';
import { OwnWords } from './OneCard';
import { useReaders } from './readers';
import strings from './Run.strings.en.json';
import s from './Run.module.css';

/** The Bot of a card, as the Bots page names it, and the folder of the Feed. null: nobody knows it here, so words alone are asked for. */
const Place = createContext<{ botKey: (bot: string) => string; folder: string } | null>(null);
export const FilesPlace = Place.Provider;

export interface CardFilesProps {
  card: Card;
  wants: NonNullable<Card['wants']>;
  stage: 'open' | 'sent' | 'over';
  sent?: AnswerBoxProps['sent'];
  text: string;
  max: number;
  onText: (v: string) => void;
  /** false: not taken, so everything stays. */
  onSend: (files: readonly AnswerFile[]) => boolean;
  ref?: Ref<AnswerBoxHandle>;
}

export function CardFiles({ card, wants, stage, sent, text, max, onText, onSend, ref }: CardFilesProps) {
  const t = useStrings(strings);
  const { description } = useReaders();
  const place = useContext(Place);
  const label = t(wants === 'photo' ? 'card.withPhoto' : 'card.withFile');
  if (!place || card.bot === '') return stage === 'open' ? <OwnWords label={label} text={text} takesFocus={false} onText={onText} onSend={() => { if (text.trim() !== '') onSend([]); }} /> : null;
  return (
    <div className={stage === 'open' ? s.files : undefined}>
      <AnswerBox ref={ref} botKey={place.botKey(card.bot)} place={card.id} wants={wants} folder={place.folder} stage={stage} sent={sent} label={label}
        readers={description} text={text} onText={onText} max={max} onSend={onSend} />
    </div>
  );
}
