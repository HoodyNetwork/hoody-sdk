// The programs of the Hoody Kit on the first page of a computer. Their look is the kit's (look/ProgramTags); here stands what each of them
// does on this computer, and which ones are in front.
import { useSearchParam, useShellData, useStrings } from '@kit';
import { useProgramFront } from '@kit/look/programFront';
import { useProgramTags, type ProgramForm, type ProgramTagsParts } from '@kit/look/ProgramTags';
import { useRef } from 'react';
import type { Computer } from '../../../types';
import { useAsCurrent } from '../../elsewhere';
import { FIRST, GROUPS } from './list';
import strings from './strings.en.json';
import { useKit } from './useKit';

/** Two forms of the same programs: tags over the screen, a bar on it. */
export function useKitForm(): ProgramForm {
  const [asked] = useSearchParam('kit');
  return asked === 'bar' ? 'bar' : 'tags';
}

/** The options that open the program (useKit): they count as using it. */
const OPENS: ReadonlySet<string> = new Set(['open', 'tab', 'more']);

/** null: a computer without the Hoody Kit. */
export function useKitParts(c: Computer, form: ProgramForm): ProgramTagsParts | null {
  const t = useStrings(strings);
  const qr = useRef<(() => void) | null>(null);
  const kit = useKit(c, () => qr.current?.());
  const { front, isFavorite, toggleFavorite, noteUse } = useProgramFront((kit?.items ?? []).map((x) => x.key), FIRST);
  const items = (kit?.items ?? []).map((x) => ({
    ...x,
    onPress: () => { noteUse(x.key); x.onPress(); },
    options: [...x.options.map((o) => (typeof o === 'object' && 'id' in o && OPENS.has(o.id) ? { ...o, onAction: () => { noteUse(x.key); o.onAction?.(); } } : o)), '-' as const, { id: 'favorite', label: t(isFavorite(x.key) ? 'do.unfavorite' : 'do.favorite'), icon: 'star' as const, onAction: () => toggleFavorite(x.key) }],
  }));
  // Gray because of the realm: the press that changes it stands right there.
  const { setRealm } = useShellData();
  const { why } = useAsCurrent(c);
  const realm = c.realm_ids?.[0];
  const way = why && setRealm && kit?.note?.includes(why) ? { action: { label: t(realm ? 'do.realm' : 'do.realms'), onPress: () => setRealm(realm ?? 'all') } } : {};
  const note = kit?.note ? { text: kit.note, ...way } : undefined;
  const parts = useProgramTags({ form, title: t('title', { name: c.name }), items, front, groups: GROUPS.map((id) => ({ id, title: t(`group.${id}`) })), note, of: c.id, qr });
  return kit ? parts : null;
}
