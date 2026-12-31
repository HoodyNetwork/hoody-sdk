// "Ask AI" in the open note's head: opens the Hub's AI panel beside the note, with this note attached and on the note's computer (kit
// askAbout). It sends nothing. The panel offers the first requests; "Hand to a Bot" copies the task and opens the Bots.
// What is selected in the note goes along by its place, never by its words. The Hub follows the frame from page to page; something else
// opened there (a database, a folder) is what the panel is told of while it stands there.
import { useState } from 'react';
import { computerSel } from '@core';
import { Button, IconButton, askAbout, copyText, showToast, useAskAbout, useAskDock, useGo, usePageLink, useStrings } from '@kit';
import { links as bots } from '../../bots/links';
import type { Api, RemoveApi } from '../api';
import { pageContext, partOf } from '../aware';
import { agentCommand } from '../logic';
import strings from '../strings.en.json';
import type { Computer, Row } from '../types';
import type { NoteHead } from './noteHead';
import { aboutId, useNode, useNoteView } from './noteView';

export interface NoteAskProps {
  row: Row;
  computer: Computer;
  nb: string | undefined;
  api: Api & Partial<Pick<RemoveApi, 'present'>>;
  narrow: boolean;
  /** The name the frame's tab carries; null: this Notes does not tell what is open in it. */
  label: string | null;
  /** What the frame says it shows; null: an older Notes, or no word yet. */
  head: NoteHead | null;
  /** The person's role in the notebook. */
  role?: string;
}

export function NoteAsk({ row, computer, nb, api, narrow, label, head, role = '' }: NoteAskProps) {
  const t = useStrings(strings);
  const go = useGo();
  const botsLink = usePageLink('bots');
  const dock = useAskDock();
  const byHead = head?.nodeId && head.kind !== null && head.kind !== 'page' && head.nodeId !== row.note.id ? head.nodeId : null;
  const told = useNoteView(api, computer, nb, byHead ?? row.note.id, label, dock.isOpen);
  // Another note chosen in the list while the panel is open loads the frame again, as a new tab, and the tabs of the notes before it may
  // still be told, also late: only a tab that has shown this note since (`own`) says what was opened from it.
  const [chosen, setChosen] = useState<{ note: string; moved: boolean; own: string | null }>({ note: row.note.id, moved: false, own: null });
  if (chosen.note !== row.note.id) setChosen({ note: row.note.id, moved: dock.isOpen, own: null });
  else if (chosen.moved && !dock.isOpen) setChosen({ ...chosen, moved: false, own: null });
  else if (chosen.moved && told.node === row.note.id && told.tab !== chosen.own) setChosen({ ...chosen, own: told.tab });
  // A Notes that says what is open but sends no head: a link followed in the frame is known by its tab alone.
  const byTab = head === null && (!chosen.moved || told.tab === chosen.own) && told.node !== row.note.id ? told.node : null;
  const other = byHead ?? byTab;
  const node = useNode(api, computer, nb, other, told.view !== null);
  const id = other ?? row.note.id;
  const title = (other ? node.title : row.title) || t('note.title');
  const view = told.view?.nodeId === id ? told.view : null;
  const part = partOf(view?.selection);
  // A listed row is a page; the search opens entries of tables too.
  const type = other ? head?.kind ?? node.type : row.entry ? 'record' : row.title !== '' ? 'page' : null;
  const context = nb === undefined ? null : pageContext({ computer: computer.id, notebook: nb, role, id, type, view });
  const command = nb === undefined || other ? null : agentCommand(computer.id, nb, id);
  const ready = context !== null && computer.state === 'running';
  const toBot = async (): Promise<void> => {
    const done = await copyText(t('bot.words', { title, computer: computer.name, command: command ?? '' }));
    if (done === false) { showToast({ title: t('bot.notCopied'), tone: 'error', action: { label: t('action.tryAgain'), onAction: () => void toBot() } }); return; }
    showToast({ title: t('bot.copied'), body: t('bot.paste'), tone: 'ok' });
    go(bots.byComputer(computerSel(computer)));
  };
  // A guest may only be able to read the page.
  const idea = part ? (role === 'guest' ? 'explain' as const : 'improve' as const) : null;
  useAskAbout(ready && !told.ended ? {
    id: aboutId(computer.id, id),
    sign: 'book',
    kind: t('ask.kind'),
    title,
    ...(part ? { part: t(part === 'text' ? 'note.partText' : 'note.partBlocks') } : {}),
    context,
    computer: { id: computer.id, name: computer.name, project_id: computer.projectId, ...(computer.serverName ? { server_name: computer.serverName } : {}) },
    asks: [
      ...(idea ? [{ id: idea, label: t(`idea.${idea}`), words: t(`idea.${idea}Ask`) }] : []),
      { id: 'sum', label: t('ask.sum'), words: t('ask.sumWords') },
      ...(idea ? [] : [{ id: 'tasks', label: t('ask.tasks'), words: t('ask.tasksWords') }]),
      ...(botsLink?.kind === 'hub' && command ? [{ id: 'bot', label: t('side.bot'), onPress: () => void toBot() }] : []),
    ],
  } : null);
  const off = { isDisabled: !ready, disabledReason: ready ? undefined : t('ask.off', { computer: computer.name }) };
  // On a phone the sign alone: the note's title needs the line.
  return narrow
    ? <IconButton icon="ai" label={t('ask.ai')} onPress={() => { askAbout(); }} {...off} />
    : <Button size="sm" chip={false} icon="ai" onPress={() => { askAbout(); }} {...off}>{t('ask.ai')}</Button>;
}
