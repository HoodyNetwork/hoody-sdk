// A mention as a chip: sign, name and its computer. In the message box it stands over the words with a button that takes it away; in a
// sent message it stands in the words, where the "@" was written, and opens what it names. The full place is its title.
import type { ReactNode } from 'react';
import { IconButton, cx } from '../controls/Button';
import { Icon, type IconName } from '../icons';
import { useStrings } from '../strings';
import { mentionLabel, mentionPieces, type Mentioned, type MentionKind } from './mention.pure';
import strings from './strings.en.json';
import s from './mention.module.css';

const MENTION_SIGN: Readonly<Record<MentionKind, IconName>> = {
  file: 'file', folder: 'files', note: 'kit-notes', program: 'kit-daemon', terminal: 'terminal', computer: 'computer',
};

/** The whole place in one line, for the title: "Note, on borealis: Roadmap". */
export function useMentionPlace(): (m: Mentioned) => string {
  const t = useStrings(strings);
  return (m) => {
    const on = t('chip.on', { computer: m.computer.name });
    return m.kind === 'computer' ? `${t('kind.computer')}: ${m.computer.name}` : `${t(`kind.${m.kind}`)}, ${on}: ${m.path ?? m.name}`;
  };
}

export interface MentionChipProps {
  mention: Mentioned;
  /** Stands in a sentence. */
  inline?: boolean;
  /** Where it opens in the Hub; without it the chip is plain. */
  href?: string;
  onRemove?: () => void;
}

export function MentionChip({ mention: m, inline, href, onRemove }: MentionChipProps) {
  const t = useStrings(strings);
  const place = useMentionPlace()(m);
  const inside = (
    <>
      <Icon name={MENTION_SIGN[m.kind]} size="sm" />
      <bdi className={s.chipName}>{m.name}</bdi>
      {m.kind !== 'computer' && <bdi className={s.chipOn}>{t('chip.on', { computer: m.computer.name })}</bdi>}
      {onRemove && <IconButton icon="x" size="sm" label={t('chip.remove', { name: m.name })} onPress={onRemove} />}
    </>
  );
  const props = { className: cx(s.chip, inline && s.inline), title: place, 'data-mention': m.kind, 'data-end': onRemove ? '' : undefined };
  return href && !onRemove ? <a {...props} href={href}>{inside}</a> : <span {...props}>{inside}</span>;
}

/** The mentions of a draft, over its words; without `onRemove` those of a sent message, under them. */
export function MentionChips({ list, onRemove }: { list: readonly Mentioned[]; onRemove?: (m: Mentioned) => void }) {
  const t = useStrings(strings);
  if (list.length === 0) return null;
  return (
    <ul className={s.chips} aria-label={t('chips')}>
      {/* Two computers of one name are told apart as in the words. */}
      {list.map((m) => <li key={m.text}><MentionChip mention={{ ...m, computer: { id: m.computer.id, name: mentionLabel(m.computer, list.map((x) => x.computer)) } }} {...(onRemove ? { onRemove: () => onRemove(m) } : {})} /></li>)}
    </ul>
  );
}

/** A sent message's words with its mentions as chips. `hrefOf`: where one opens in the Hub. */
export function MentionText({ words, list, hrefOf }: { words: string; list: readonly Mentioned[]; hrefOf?: (m: Mentioned) => string | undefined }): ReactNode {
  return mentionPieces(words, list).map((x, i) => (typeof x === 'string' ? x : <MentionChip key={i} mention={x} inline href={hrefOf?.(x)} />));
}
