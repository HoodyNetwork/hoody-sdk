// The last notes of each computer for the left menu, read with the page's own reads. Loaded, and read, only while the menu
// shows its part for notes and the page itself is not open.
import type { ReactNode } from 'react';
import { hostEnv } from '@core';
import { openOutside, useCopyEntry, useStrings, type MenuEntry } from '@kit';
import { useBoardAddEntry } from '../board/links';
import { noteCopies } from './copies';
import { shownOf, useApi, useComputers, useNotes } from './data';
import { agentCommand, noteLink, noteUrl } from './logic';
import { notesUrl } from './parts/NewNote.pure';
import strings from './strings.en.json';
import type { Computer, Me } from './types';

export interface MenuNotes { id: string; name: string; notes: readonly { id: string; title: string; href: string; at: number | null; menu: MenuEntry[] }[] }

/** What needs no page: the note's own address, and the way onto a Board. Moving and deleting are asked on the page. */
function useNoteEntries(): (c: Computer, me: Me, note: string) => MenuEntry[] {
  const t = useStrings(strings);
  const board = useBoardAddEntry();
  const copyEntry = useCopyEntry();
  return (c, me, note) => {
    const base = notesUrl(c);
    const url = noteUrl(base, me.userId, note);
    const link = noteLink(base, me.userId, note);
    const reads = noteLink(base, me.userId, note, true);
    const command = agentCommand(c.id, me.notebookId, note);
    const copy = (id: string, label: string, icon: 'link' | 'eye' | 'copy', text: string | null, description?: string): MenuEntry[] =>
      text ? [{ id, label, icon, copy: text, ...(description && hostEnv().browserPage ? { description } : {}), onAction: () => undefined }] : [];
    return [
      ...(url ? [{ id: 'open', label: t('action.openNote'), icon: 'external' as const, onAction: () => { openOutside(url); } }] : []),
      ...copy('copy', t('action.copyLink'), 'link', link),
      ...copy('copyReadOnly', t('action.copyReadOnly'), 'eye', reads, t('action.copyReadOnlyHint')),
      ...copy('agent', t('action.copyAgent'), 'copy', command, t('action.copyAgentHint', { computer: c.name })),
      ...copyEntry(noteCopies(note, me.notebookId, c.id)),
      ...board({ id: c.id, project: c.projectId, server: c.serverName }, { program: 'notes', open: { view: 'node', userId: me.userId, nodeId: note } }),
    ];
  };
}

/** null: not known yet, or the list of computers did not come. */
export function NoteLists({ draw }: { draw: (lists: readonly MenuNotes[] | null) => ReactNode }) {
  const { data } = useComputers();
  const shown = shownOf(data);
  const { loads } = useNotes(shown, useApi());
  const entries = useNoteEntries();
  if (!data) return draw(null);
  return draw(shown.flatMap((c) => {
    const load = loads[c.id];
    if (load?.state !== 'ok') return [];
    const { me } = load;
    return [{ id: c.id, name: c.name, notes: load.recent.items.map((n) => ({ id: n.id, title: n.title, at: n.at, href: '/notes?sel=' + encodeURIComponent(c.id + '~' + n.id), menu: me ? entries(c, me, n.id) : [] })) }];
  }));
}
