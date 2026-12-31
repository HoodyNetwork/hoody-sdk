// The reads and changes behind a link to one file (oneFile.pure.ts). Its window opens through oneFileAsk.ts.
//
//   - `links` is the computer's alias list, `able` the features its Files names. Both are read once a folder's rows, a file card's menu
//     or the window ask. Only when both say yes is such a link offered: an older API or an older Files leaves the entry out.
//   - `file` asks the computer's own Files for the id of one file. It is read by the window alone, and says why a file can have no link.
//   - Making and taking back hold core's shared alias lock, as every change of an alias in the Hub: nothing is sent twice, and a lost
//     answer is read back from the list.
import { useEffect } from 'react';
import { aliasLock, aliasRoutes, coreSource, defineRoute, recordOrUndefined as rec, stringOrEmpty as str, type SourceTable, type Target } from '@core';
import { filesCan, makeBody, makeProves, oneFileList, oneFileOf, takeProves, type MakeVars, type OneFileLink, type OneFileList, type TakeVars } from './oneFile.pure';

const files = { scope: 'kit', kit: 'files', index: 1 } as const;
export const fileIdRoute = defineRoute({ method: 'GET', path: '/api/v1/file-link/id', ...files, query: ['file'] });
export const filesVersionRoute = defineRoute({ method: 'GET', path: '/api/v1/version', ...files, maxBytes: 64 * 1024 });
/** The make's own route: the shared one carries only the fields every other alias has. A refusal keeps the field it names (makeFull). */
export const makeLinkRoute = defineRoute({
  method: 'POST', path: '/proxy/aliases', scope: 'realm', body: ['computer_id', 'program', 'file_path', 'file_id', 'expires_at'],
  codes: ['VALIDATION_ERROR'], keepDataOn: { VALIDATION_ERROR: { field: 'key' } },
});
/** Whether a make was refused because the computer's server has all the links to files it can have. */
export const makeFull = (r: { readonly refusalData?: Readonly<Record<string, readonly string[]>> } | undefined): boolean => r?.refusalData?.field?.[0] === 'file_link_limit';

const table: SourceTable = {
  reads: {
    links: {
      route: aliasRoutes.list,
      input: (p: { computer: string }) => ({ query: { computer_id: p.computer } }),
      select: (raw, p: { computer: string }) => oneFileList(raw, p?.computer ?? ''),
    },
    able: {
      route: filesVersionRoute,
      input: (p: { target?: Target }) => (p.target ? { target: p.target } : {}),
      select: filesCan,
    },
    file: {
      route: fileIdRoute,
      input: (p: { target?: Target; path: string }) => (p.target ? { target: p.target, query: { file: p.path } } : {}),
      select: (raw) => str(rec(raw)?.file_id) || null,
      staleTime: 0,
    },
  },
  changes: {
    make: {
      route: makeLinkRoute,
      input: (v: MakeVars) => ({ body: makeBody(v) }),
      select: (raw) => oneFileOf(rec(raw)?.data),
      reads: ['links'],
      lock: aliasLock.lock,
      lockKey: (v: MakeVars) => ({ computer: v.computer, file: v.path }),
      identity: (v: MakeVars) => ({ computer: v.computer, path: v.path, until: v.until }),
      proves: makeProves,
    },
    take: {
      route: aliasRoutes.remove,
      input: (v: TakeVars) => ({ params: { id: v.id } }),
      reads: ['links'],
      lock: aliasLock.lock,
      lockKey: (v: TakeVars) => aliasLock.key(v.id),
      identity: (v: TakeVars) => ({ ...aliasLock.key(v.id), computer: v.computer, path: v.path }),
      proves: takeProves,
    },
  },
};

const source = coreSource('one-file-links', table);

export const useOneFileLinks = (computer: string | undefined, enabled: boolean) =>
  source.useQuery<OneFileList | null, { computer: string }>('links', { computer: computer ?? '' }, { enabled: enabled && !!computer });
export const useFileId = (target: Target | null, path: string, enabled: boolean) =>
  source.useQuery<string | null, { target?: Target; path: string }>('file', { ...(target ? { target } : {}), path }, { enabled: enabled && target !== null });
export const useMakeLink = () => source.useMutation<OneFileLink | null, MakeVars>('make');
export const useTakeLink = () => source.useMutation<unknown, TakeVars>('take');

/** Whether a link to one file can be made on this computer. False until both answers are in, and when either can't be read. */
export function useCanOneFile(target: Target | null, enabled: boolean): boolean {
  const links = useOneFileLinks(target?.container.id, enabled && target !== null);
  const can = links.data?.can === true;
  const able = source.useQuery<boolean, { target?: Target }>('able', target ? { target } : {}, { enabled: enabled && can && target !== null });
  return can && able.data === true;
}

/** The same answer handed up by a part of its own, for a menu that should read nothing before it is opened. */
export function CanOneFile({ target, onCan }: { target: Target; onCan: (can: boolean) => void }): null {
  const can = useCanOneFile(target, true);
  useEffect(() => onCan(can), [can, onCan]);
  return null;
}
