// From a computer… of the composers' add menu: files on any computer of the shown realm (attachComputers.ts), added to the message as
// copies. Each chosen file's folder is listed fresh (the path must still name a file there, and its size is known before a byte is
// read), the file is read once through the Files read and handed to the composer's own add path as a File that knows where it came
// from. Nothing is attached when a read fails, and nothing is sent. A host with rules of its own (a Bot's chat) says how large a file
// may be: one over that size is handed back. Its rules are the ones of the moment: whether a computer may be used is asked again before
// a file is read and after it, so a window that stood open while a right was taken away takes nothing.
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { FileChooser, fileOriginText, formatBinaryBytes, formatNumber, useStrings, type ChooserEntry, type ChooserResult } from '@kit';
import { attach as A } from '@ask/io';
import { FILE_READ_MAX, blockedPath, chooserAbs, freshListing, parentOf, readFileBytes, type FilesComputer } from '../files/links';
import { useAttachComputers, type AttachPlace, type ComputerRules } from './attachComputers';
import { fileFrom, type FileAt } from './attachOrigin';
import { useReading, type OnReading } from './reading';
import strings from './Attach.strings.en.json';

/** A host's rules of files that are added. */
export interface AttachHost extends ComputerRules {
  /** The most bytes of a file by that name the message takes. */
  maxBytes: (name: string) => number;
  /** One line under the chooser: what the message takes. */
  note: string;
  /** Says of a file that it was not taken, and why (`reach`'s words, or the list's). */
  notTaken: (name: string, why: string) => string;
  /** Files chosen to be added that are too large for the message. */
  onTooLarge: (files: readonly LargeFile[]) => void;
  /** The chosen files, a note's or a page's, begin to be read. */
  onReading?: OnReading;
}

export interface AttachComputerProps {
  /** The chat's computer and folder while it is the computer shown: the dialog opens there. */
  at: AttachPlace;
  /** The composer's own add path (its rules decide what is kept); its promise answers the files it kept. */
  onAdd: (files: readonly File[]) => void | Promise<readonly File[]>;
  /** How many more files the message takes (images and text files together). */
  room?: number;
  host?: AttachHost;
  onClose: () => void;
}

/** A file that was not read because it is too large, with the way to read it once the host takes it after all. null: it can't be read. */
export type LargeFile = FileAt & { read: (maxBytes: number) => Promise<File | null> };

/** What a picked file is sent as, by its name's ending. The composer reads the bytes themselves (an image by its first bytes,
 *  anything else as text), so this only labels the File. */
const TYPES: Readonly<Record<string, string>> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
  md: 'text/markdown', json: 'application/json', csv: 'text/csv', html: 'text/html', xml: 'application/xml', yaml: 'application/yaml', yml: 'application/yaml',
};
export function typeOfName(name: string): string {
  const ext = /\.([A-Za-z0-9]+)$/u.exec(name)?.[1]?.toLowerCase() ?? '';
  return TYPES[ext] ?? 'text/plain';
}

type Problem = { k: 'folder' | 'missing' | 'path'; name: string } | { k: 'big'; name: string; size: number } | { k: 'right'; name: string; why: string };

export function AttachComputerDialog({ at, onAdd, room = A.IMG_MAX, host: rules, onClose }: AttachComputerProps) {
  const t = useStrings(strings);
  const { computerOf, refusedNow, current, reads, computers, computersStatus, places, start, elsewhere, recents } = useAttachComputers(at, rules);
  const [problem, setProblem] = useState<Problem | null>(null);
  const reading = useReading(rules?.onReading);

  // A read that ends after the dialog left (closed, or another chat) adds nothing.
  const alive = useRef(true);
  useLayoutEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  // What the composer could never take is refused in the list, before anything is read: a file past the read bound, and a
  // file that is no picture by its name and is past a text file's size. A host's file over its size can be chosen: it is handed back
  // (`onTooLarge`), and the host says what can be done.
  const accept = useCallback((e: ChooserEntry): string | null => {
    if (rules || e.size === null || e.size === undefined) return null;
    if (e.size > FILE_READ_MAX) return t('conv.add.computer.why.bigRow', { max: formatBinaryBytes(FILE_READ_MAX) });
    if (!typeOfName(e.name).startsWith('image/') && e.size > A.TXT_BYTES) return t('conv.add.computer.why.textBig', { max: formatBinaryBytes(A.TXT_BYTES) });
    return null;
  }, [rules, t]);

  // `false`: nothing was attached (the problem says why, or the composer's own notes), so the chooser keeps no recent file
  // for it; when the composer kept only some files, the chooser is told which, and keeps only those.
  const choose = async (picked: readonly ChooserResult[]) => {
    setProblem(null);
    const files: File[] = [];
    const from: ChooserResult[] = [];
    const large: LargeFile[] = [];
    const tooLarge = (c: FilesComputer, place: FileAt, x: ChooserResult): void => {
      large.push({ ...place, read: async (maxBytes) => {
        const bytes = await readFileBytes(c, place.path, { maxBytes: Math.min(FILE_READ_MAX, maxBytes) }).catch(() => null);
        return bytes ? fileFrom(new File([bytes as BlobPart], x.name, { type: typeOfName(x.name) }), fileOriginText(x), { ...place, size: bytes.length }) : null;
      } });
    };
    /** Whether a host may not use the computer now; said in the window, and nothing of the choice is taken. */
    const refused = (x: ChooserResult): boolean => {
      const why = rules && x.computer ? refusedNow(x.computer.id) : null;
      if (why !== null) setProblem({ k: 'right', name: x.name, why });
      return why !== null;
    };
    reading.begin(picked.map((x) => x.name), picked.map((x) => `${x.computer?.id ?? ''}:${chooserAbs(x.path)}`));
    try {
      for (const x of picked) {
        const c = x.computer ? computerOf(x.computer.id) : undefined;
        const full = chooserAbs(x.path);
        if (refused(x)) return false;
        if (!c || blockedPath(full) || !c.project_id || !c.server_name) { setProblem({ k: 'path', name: x.name }); return false; }
        const now = await freshListing(c, parentOf(full));
        if (!alive.current) return false;
        if (now === 'failed') throw { kind: 'unavailable' }; // core's rejection shape, shown by the chooser with its details
        const e = now.entries.find((y) => y.name === x.name);
        if (!e) { setProblem({ k: 'missing', name: x.name }); return false; }
        if (e.dir) { setProblem({ k: 'folder', name: x.name }); return false; }
        const place: FileAt = { name: x.name, computer: { id: c.id, name: x.computer?.name ?? c.name }, path: full, size: e.size };
        const most = rules ? Math.min(FILE_READ_MAX, rules.maxBytes(x.name)) : FILE_READ_MAX;
        if (rules && e.size !== null && e.size > most) { tooLarge(c, place, x); continue; }
        if (e.size !== null && e.size > FILE_READ_MAX) { setProblem({ k: 'big', name: x.name, size: e.size }); return false; }
        const bytes = await readFileBytes(c, full, { maxBytes: FILE_READ_MAX }).catch((error: unknown) => {
          // A size the listing did not say: the read finds out.
          if (rules && (error as { kind?: unknown } | null)?.kind === 'too_large') return 'large' as const;
          throw error;
        });
        if (!alive.current || refused(x)) return false;
        if (!bytes) { setProblem({ k: 'path', name: x.name }); return false; }
        if (bytes === 'large' || (rules && bytes.length > most)) { tooLarge(c, place, x); continue; }
        files.push(fileFrom(new File([bytes as BlobPart], x.name, { type: typeOfName(x.name) }), fileOriginText(x), rules ? { ...place, size: bytes.length } : undefined));
        from.push(x);
      }
    } finally {
      reading.end();
    }
    const took = files.length > 0 || large.length === 0 ? await onAdd(files) : [];
    if (large.length > 0 && alive.current) rules?.onTooLarge(large);
    onClose();
    if (took === undefined) return;
    // files[i] was read from from[i]: every pick is read or too large, or the choice ended above.
    const kept = from.filter((_, i) => took.includes(files[i]!));
    return kept.length > 0 ? kept : false;
  };

  const why = problem === null ? undefined
    : problem.k === 'right' ? rules?.notTaken(problem.name, problem.why)
      : problem.k === 'big' ? t('conv.add.computer.why.big', { name: problem.name, size: formatBinaryBytes(problem.size), max: formatBinaryBytes(FILE_READ_MAX) })
        : t(`conv.add.computer.why.${problem.k}`, { name: problem.name });
  const maxFiles = Math.max(1, room);
  return (
    <FileChooser
      reads={reads}
      computers={computers}
      computersStatus={computersStatus}
      current={current}
      rootLabel="/"
      start={start}
      elsewhere={elsewhere}
      places={places}
      recents={recents}
      isOpen
      onClose={onClose}
      onChoose={choose}
      problem={why}
      overlayId="ai-attach-computer"
      mode="files"
      title={t('conv.add.computer.title')}
      primaryLabel={t('conv.add.attach')}
      accept={accept}
      // A host's sizes are the Hub's own (formatBytes), as on its chips; the AI chat's limits are kept in 1024s.
      limits={rules ? { maxFiles, note: rules.note }
        : { maxFiles, sizes: 'binary', note: t('conv.add.computer.note', { img: formatBinaryBytes(A.IMG_BYTES), text: formatBinaryBytes(A.TXT_BYTES), texts: formatNumber(A.TXT_MAX) }) }}
    />
  );
}
