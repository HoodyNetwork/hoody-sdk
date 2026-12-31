// Images on the web: what is on this computer as large tiles with the system's own mark, each with "Create VM";
// what is on its way as lines with how far each one is. The terminal draws both as lists (Images.tsx).
import { ActionMenu, Button, Icon, Meter, PixelSign, StatusPill, type IconName, type MenuList, type Tone } from '@kit';
import { useStrings } from '@kit';
import strings from '../strings.en.json';
import { systemMark } from '../images-logic';
import s from './ImageTiles.module.css';

/** The system's own mark where the kit has it (from its name or the file's), else our drawn sign. */
function Mark({ words, size }: { words: string; size: number }) {
  const mark = systemMark(words);
  return (
    <span className={s.mark} data-mark={mark} data-size={size} aria-hidden="true">
      {mark === 'windows' ? <PixelSign name="screen" size={size === 48 ? 40 : 24} /> : mark === 'other' ? <PixelSign name="disk" size={size === 48 ? 40 : 24} /> : <Icon name={mark as IconName} size="lg" />}
    </span>
  );
}

export interface ImageTile {
  id: string;
  name: string;
  /** What its mark is read from: the system and the image's own name. */
  words: string;
  /** Its own label, where the name shown is a shorter one. */
  full?: string | undefined;
  line: string;
  /** Only where it is not simply ready. */
  state?: { tone: Tone; label: string } | undefined;
  /** Why no VM can be made from it. */
  why?: string | undefined;
  menu: MenuList;
  onMake?: (() => void) | undefined;
}

export function ImageTiles({ items, label }: { items: readonly ImageTile[]; label: string }) {
  const t = useStrings(strings);
  return (
    <ul className={s.tiles} aria-label={label}>
      {items.map((i) => (
        <li key={i.id} className={s.tile}>
          <Mark words={i.words} size={48} />
          <div className={s.words}>
            <h3 className={s.name} title={i.full}><bdi>{i.name}</bdi></h3>
            <p className={s.line}>{i.line}</p>
          </div>
          <span className={s.menu}><ActionMenu items={i.menu} size="sm" title={i.name} titleIsData /></span>
          <div className={s.foot}>
            {i.onMake ? <Button size="sm" iconEnd="chevron-right" aria-label={t('images.makeFor', { name: i.name })} onPress={i.onMake}>{t('images.make')}</Button>
              : <>{i.state && <StatusPill tone={i.state.tone} dot>{i.state.label}</StatusPill>}{i.why && <span className={s.line}>{i.why}</span>}</>}
          </div>
        </li>
      ))}
    </ul>
  );
}

export interface ComingRow {
  id: string;
  name: string;
  line: string;
  state: { tone: Tone; label: string };
  /** 0 to 100; null: its whole size is not known. Absent: it is not being fetched. */
  percent?: number | null;
  /** Its one action: Cancel or Clear. */
  act?: { label: string; name: string; onPress: () => void; off?: string | undefined } | undefined;
}

export function ComingRows({ items, label }: { items: readonly ComingRow[]; label: string }) {
  return (
    <ul className={s.rows} aria-label={label}>
      {items.map((i) => (
        <li key={i.id} className={s.row}>
          <Mark words={i.name} size={24} />
          <div className={s.words}>
            <p className={s.rowName}><bdi>{i.name}</bdi></p>
            <p className={s.line}>{i.line}</p>
          </div>
          <div className={s.far}>
            {i.percent !== undefined && <Meter label={i.name} tone="neutral" {...(i.percent === null ? { indeterminate: true } : { value: i.percent })} />}
            <StatusPill tone={i.state.tone} dot>{i.state.label}</StatusPill>
          </div>
          <span className={s.act}>{i.act && <Button size="sm" variant="ghost" aria-label={i.act.name} isDisabled={i.act.off !== undefined} disabledReason={i.act.off} onPress={i.act.onPress}>{i.act.label}</Button>}</span>
        </li>
      ))}
    </ul>
  );
}
