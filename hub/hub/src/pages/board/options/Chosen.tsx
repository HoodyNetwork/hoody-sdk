// What a tile opens on, chosen from what its computer has: a folder or a file, one of the editor's extensions, a notebook
// and its page. Nobody types an id. `null` from ChosenField: this field has no list (a page's alias, a table's name), or its
// computer does not run and can't be read; the panel then draws its text field.
import { computerState } from '@core';
import { useEffect } from 'react';
import { FolderPick, PlainPick } from '../../../kit/pick';
import { chooserAbs, chooserDir, useFileChooserHost } from '../../files/links';
import { useCodeExtensions } from '../codeExtensions';
import type { BoardComputer } from '../computers';
import type { EmbedValue } from '../embed/build';
import type { TileProgram } from '../embed/catalog';
import { useNotebooks, useNotesPages } from '../notesPages';
import { useT } from './Rows.pure';

interface FieldProps {
  computer: BoardComputer;
  label: string;
  value: string | undefined;
  onChange: (value: string) => void;
  invalid: boolean;
  describedBy: string | undefined;
}

/** How many pages of a notebook its list reads by itself. */
const PAGES_READ = 500;

const PATHS: Partial<Record<TileProgram, Readonly<Record<string, 'folder' | 'file'>>>> = {
  terminal: { cwd: 'folder' },
  files: { directory: 'folder' },
  code: { folder: 'folder' },
  sqlite: { db: 'file' },
};

/** Whether a running computer has a list for this field. */
export const hasList = (program: TileProgram, id: string): boolean =>
  (program === 'files' && id === 'path') || !!PATHS[program]?.[id] || (program === 'code' && id === 'extension')
  || (program === 'notes' && (id === 'userId' || id === 'nodeId' || id === 'modalNodeId'));

/** Whether this field is chosen from that list now. */
export function isChosen(program: TileProgram, id: string, computer: BoardComputer | null | undefined): computer is BoardComputer {
  return !!computer && computerState(computer.status) === 'running' && hasList(program, id);
}

export function ChosenField({ program, id, view, params, ...field }: FieldProps & { program: TileProgram; id: string; view: string | undefined; params: Readonly<Record<string, EmbedValue>> }) {
  if (program === 'code' && id === 'extension') return <ExtensionField {...field} />;
  if (program === 'notes') return id === 'userId' ? <NotebookField {...field} /> : <PageField {...field} userId={typeof params.userId === 'string' ? params.userId : undefined} />;
  return <PathField {...field} mode={program === 'files' && id === 'path' ? (view === 'editor' ? 'file' : 'folder') : PATHS[program]?.[id] ?? 'folder'} />;
}

function PathField({ computer, label, value, onChange, invalid, describedBy, mode }: FieldProps & { mode: 'folder' | 'file' }) {
  const t = useT();
  const host = useFileChooserHost();
  const placeholder = t(mode === 'file' ? 'choose.file' : 'choose.folder');
  // FolderPick reads only while it is open, so closed with nothing chosen it would say "Loading..." for good: these are
  // the words it shows then. Goes once the kit part does it by itself.
  const closed = { loadingText: placeholder };
  return (
    <FolderPick
      {...closed}
      placeholder={placeholder}
      label={label}
      mode={mode}
      // A tile may open on what is made later (a database, a folder of a project to come).
      allowMissing
      reads={host.reads}
      computer={computer.id}
      computerName={computer.name}
      value={value === undefined ? undefined : mode === 'folder' ? chooserDir(value) : value.replace(/^\/+/u, '')}
      onChange={(path) => onChange(chooserAbs(path))}
      isInvalid={invalid}
      aria-describedby={describedBy}
    />
  );
}

/** A kept value the list does not hold still shows: in words where it is only an id (`gone`; the id stands small below), else as it is. */
const withKept = (rows: { value: string; label: string; description?: string }[], value: string | undefined, gone?: string) =>
  value && !rows.some((r) => r.value === value) ? [gone ? { value, label: gone, description: value } : { value, label: value }, ...rows] : rows;

function ExtensionField({ computer, label, value, onChange, invalid, describedBy }: FieldProps) {
  const t = useT();
  const list = useCodeExtensions(computer);
  const rows = Array.isArray(list.rows) ? list.rows : undefined;
  return (
    <PlainPick
      label={label}
      placeholder={t('choose.extension')}
      options={rows && withKept(rows.map((e) => ({ value: e.id, label: e.name, description: e.publisher })), value)}
      value={value}
      onChange={onChange}
      status={list.rows === 'failed' || list.incomplete ? { error: true, onRetry: list.retry } : undefined}
      isInvalid={invalid}
      aria-describedby={describedBy}
    />
  );
}

function NotebookField({ computer, label, value, onChange, invalid, describedBy }: FieldProps) {
  const t = useT();
  const list = useNotebooks(computer);
  const rows = Array.isArray(list.rows) ? list.rows : undefined;
  return (
    <PlainPick
      label={label}
      placeholder={t('choose.notebook')}
      options={rows && withKept(rows.map((b) => ({ value: b.userId, label: b.name || t('choose.untitledNotebook') })), value, t('choose.goneNotebook'))}
      value={value}
      onChange={onChange}
      status={list.rows === 'failed' ? { error: true, onRetry: list.retry } : undefined}
      isInvalid={invalid}
      aria-describedby={describedBy}
    />
  );
}

function PageField({ computer, label, value, onChange, invalid, describedBy, userId }: FieldProps & { userId: string | undefined }) {
  const t = useT();
  const books = useNotebooks(computer);
  const book = Array.isArray(books.rows) ? books.rows.find((b) => b.userId === userId) : undefined;
  const list = useNotesPages(computer, book?.id ?? null);
  const { hasMore, loading, failed, more } = list;
  const read = list.pages.length;
  // The list reads on by itself; past PAGES_READ it says that some are missing.
  useEffect(() => { if (book && hasMore && !loading && !failed && read < PAGES_READ) more(); }, [book, hasMore, loading, failed, read, more]);
  const waiting = !!userId && (books.rows === null || (!!book && loading && !read));
  return (
    <PlainPick
      label={label}
      placeholder={t(userId ? 'choose.page' : 'choose.notebookFirst')}
      options={waiting ? undefined : withKept(list.pages.map((p) => ({ value: p.id, label: p.name || t('choose.untitled') })), value, t('choose.gonePage'))}
      value={value}
      onChange={onChange}
      status={books.rows === 'failed' ? { error: true, onRetry: books.retry } : failed ? { error: true, onRetry: more } : undefined}
      more={hasMore && !failed ? { state: loading || read < PAGES_READ ? 'loading' : 'missing' } : undefined}
      isDisabled={!userId}
      isInvalid={invalid}
      aria-describedby={describedBy}
    />
  );
}
