// A computer's programs, sign and name: a few in sight, all of them one press away in the same place. Two forms of the same thing: tags in
// a line of their own, a bar on the lower edge of a screen. The host says what each program does; a press opens it, its options are behind
// "..." and a right click (Shift F10 on the keyboard).
import { useCallback, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Lamp } from '../chat/Lamp';
import { IconButton } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { Icon } from '../icons';
import { useMedia } from '../media';
import { ActionMenu, Tooltip, type MenuEntry } from '../overlays/Overlays';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { QrButton, type QrReachKind } from '../qr/Qr';
import { useStrings } from '../strings';
import s from './programTags.module.css';
import strings from './programTags.strings.en.json';

export interface ProgramTag {
  key: string;
  name: string;
  /** What a person uses it for, in a few words. */
  what: string;
  sign: PixelSignName;
  group: string;
  /** Something of it is open, or it does not work. Nothing at all where the computer does not say. */
  state?: { lamp: 'working' | 'failed'; label: string };
  /** Why it can't be opened now. */
  off?: string;
  onPress: () => void;
  options: MenuEntry[];
  /** Its address, for the QR code; '' without one. */
  url: string;
  reach: QrReachKind;
}

export type ProgramForm = 'tags' | 'bar';

export interface ProgramTagsProps {
  form: ProgramForm;
  /** The name of the list for a screen reader. */
  title: string;
  items: readonly ProgramTag[];
  /** The keys in sight before the list is opened, in their order (programFront.ts). */
  front: readonly string[];
  /** The groups of the open list, in their order. */
  groups: readonly { id: string; title: string }[];
  /** One sentence over the open list, with the one press that changes it. */
  note?: { text: string; action?: { label: string; onPress: () => void } } | undefined;
  /** Which computer these belong to: another one closes what was open for the earlier. */
  of: string;
  /** Filled with what shows the code of the program whose options were asked for. */
  qr?: RefObject<(() => void) | null>;
}

export interface ProgramTagsParts {
  /** The few in sight, and the button for the others. */
  row: ReactNode;
  /** All of them in their groups, while they are open. */
  all: ReactNode;
}

export function useProgramTags({ form, title, items, front, groups, note, of, qr }: ProgramTagsProps): ProgramTagsParts {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  // A finger has no pointer to rest on a program: the open list then has the first ones too, with their options in sight.
  const touch = useMedia('(hover: none)');
  const panel = useId();
  // One menu and one code for all of them: each stands at the program it was asked for.
  const [asked, setAsked] = useState<{ key: string; menu: boolean } | null>(null);
  const at = useRef<HTMLElement | null>(null);
  const [shown, setShown] = useState(of);
  if (shown !== of) { setShown(of); setOpen(false); setAsked(null); }
  const keepQr = useCallback((f: (() => void) | null) => { if (qr) qr.current = f; }, [qr]);
  const ask = (item: ProgramTag, el: HTMLElement) => { at.current = el; setAsked({ key: item.key, menu: true }); };
  const now = asked && items.find((x) => x.key === asked.key);
  const draw = (item: ProgramTag) => <Program key={item.key} item={item} onOptions={ask} asked={asked?.menu === true && asked.key === item.key} />;
  const first = front.flatMap((k) => items.find((x) => x.key === k) ?? []);
  // Every program a favorite: nothing is left to open, but under a finger the list has their options.
  const more = open || touch || first.length < items.length;
  return {
    row: (
      <div className={s.kit} data-form={form}>
        <ul className={s.row} aria-label={title}>
          {open && touch ? null : first.map(draw)}
          {more ? <li className={s.program}>
            <TextButton literal look="row" className={s.press} aria-expanded={open} aria-controls={open ? panel : undefined} onPress={() => setOpen(!open)}>
              {open ? <span className={s.close} aria-hidden="true"><Icon name="x" /></span> : <PixelSign name="program" size={form === 'tags' ? 16 : 24} />}
              <span className={s.name}>{open ? t(form === 'tags' ? 'fewer.tags' : 'fewer') : t('all')}</span>
            </TextButton>
          </li> : null}
        </ul>
        {now ? (
          <>
            <ActionMenu key={now.key} trigger={null} anchor={at} items={now.options} label={t('options', { what: now.name })} about={{ name: now.name, sign: now.sign }} placement="bottom start"
              isOpen={asked.menu} onOpenChange={(o) => { if (!o) setAsked({ key: now.key, menu: false }); }} />
            {now.url ? <QrButton url={now.url} name={now.name} reach={now.reach} resetKey={of} anchor={at} openRef={keepQr} /> : null}
          </>
        ) : null}
      </div>
    ),
    all: open ? (
      <div id={panel} className={s.all} data-form={form} role="group" aria-label={t('all')}>
        {note ? <p className={s.note}>{note.text}{note.action ? <> <TextButton onPress={note.action.onPress}>{note.action.label}</TextButton></> : null}</p> : null}
        {groups.map((g) => {
          // What is in sight already is not said a second time.
          const list = items.filter((x) => x.group === g.id && (touch || !front.includes(x.key)));
          return list.length ? (
            <section key={g.id} className={s.group} aria-label={g.title} data-group={g.id}>
              <h3 className={s.groupName}>{g.title}</h3>
              <ul className={s.row}>{list.map(draw)}</ul>
            </section>
          ) : null;
        })}
      </div>
    ) : null,
  };
}

function Program({ item, asked, onOptions }: { item: ProgramTag; asked: boolean; onOptions: (item: ProgramTag, el: HTMLElement) => void }) {
  const t = useStrings(strings);
  const own = useRef<HTMLLIElement>(null);
  const press = (
    <TextButton literal look="row" className={s.press} isDisabled={!!item.off} {...(item.off ? { disabledReason: item.off } : {})} onPress={item.onPress}>
      <PixelSign name={item.sign} size={24} />
      <span className={s.name}>{item.name}</span>
      {item.state ? <Lamp state={item.state.lamp} className={s.lamp} label={item.state.label} /> : null}
    </TextButton>
  );
  return (
    <li ref={own} className={s.program} data-asked={asked || undefined} onContextMenu={(e) => { if (!own.current) return; e.preventDefault(); onOptions(item, own.current); }}>
      {item.off ? press : <Tooltip content={item.state ? `${item.what}. ${item.state.label}.` : item.what}>{press}</Tooltip>}
      <span className={s.dots}><IconButton icon="dots" size="sm" label={t('options', { what: item.name })} aria-haspopup="menu" aria-expanded={asked} onPress={() => { if (own.current) onOptions(item, own.current); }} /></span>
    </li>
  );
}
