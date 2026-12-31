// A section of a computer's Notes in the menu, as a folder: it closes, its notes stand under it, and the "+" for a new note in it. Where this
// person may only read it, the "+" stays and says why. The browser remembers whether it is folded.
import { useStrings } from '@kit';
import { AreaGroup } from '@kit/layouts/AreaGroup';
import type { ReactNode } from 'react';
import strings from '../strings.en.json';
import type { Section } from '../types';

export function MenuSection({ at, name, section, count, holds, onNew, children }: {
  /** The computer it stands on, by id. */
  at: string; name: string; section: Section | undefined; count: string | undefined;
  /** The open note in it: the folder opens for it. */
  holds: string | undefined; onNew: ((section: Section) => void) | null; children: ReactNode;
}) {
  const t = useStrings(strings);
  return (
    // By its name: the sections' ids are read after the notes, and a closed folder would stand open until then.
    <AreaGroup id={`notes.${at}.${name}`} name={name} small calm count={count} first={false} holds={holds}
      add={section && onNew ? { label: t('list.newIn', { section: name }), onPress: () => onNew(section), off: section.canAdd ? undefined : t('section.readOnly') } : undefined}>
      {children}
    </AreaGroup>
  );
}
