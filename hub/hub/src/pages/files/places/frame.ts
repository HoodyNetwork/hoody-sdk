// What the Files page hands to the page around it when the places list draws it (PlacesPage.tsx): its parts, each as
// the page before draws them, without its header, tabs and questions. And the places a pane's folder may be in, so its folder
// bar starts at the place ("MEGA / Documents") instead of at the computer's own path to it. Nothing here draws anything; with
// no frame and no places the Files page draws its panes alone.
import type { AgentHintFacts, FaqItem, RowActionEntry } from '@kit';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { FilesComputer, FilesComputers } from '../data';
import type { ShareRow } from '../shares/wire';
import type { PanesMode } from '../viewmode';

/** Whether the page with the places list is drawn: always, unless the address asks for the one before it (?files=old). */
export const placesOn = (search: Readonly<Record<string, string>>): boolean => search.files !== 'old';

export interface FrameParts {
  readonly computers: FilesComputers;
  readonly mode: PanesMode;
  /** The computers are still being read. */
  readonly loading: boolean;
  /** What Use with your agent names: the computer the first pane shows. */
  readonly agent: AgentHintFacts;
  /** Shows one pane or two (on a phone one at a time); null where no folder is shown. */
  readonly setPanes: ((m: PanesMode) => void) | null;
  /** The page's notices, and the open tab or the panes. */
  readonly notices: ReactNode;
  readonly body: ReactNode;
  readonly faq: readonly FaqItem[];
}
export interface FilesFrame {
  /** The width the frame takes beside the panes, px: two panes stand side by side only in what is left. */
  readonly taken: number;
  readonly render: (parts: FrameParts) => ReactNode;
}

/** Whether the page around the folders is the one with the places list. Its folders have one search field and sort by name. */
const Around = createContext(false);
export const InFrame = Around.Provider;
export const useInFrame = (): boolean => useContext(Around);

/** The place in the page's header where the only folder shown draws its buttons (New folder, Upload, More), so they stand beside the
 *  name and not on a line of their own. undefined: the header has none (two panes), and they stay in the folder's bar; null: the
 *  header is not drawn yet. */
const Head = createContext<HTMLElement | null | undefined>(undefined);
export const HeadSlot = Head.Provider;
/** Where the head keeps a folder's Upload: apart from its quiet buttons, so it never goes behind the phone's "...". */
const HeadMain = createContext<HTMLElement | null>(null);
export const HeadMainSlot = HeadMain.Provider;
export const useHeadMainSlot = (): HTMLElement | null => useContext(HeadMain);
export const useHeadSlot = (): HTMLElement | null | undefined => useContext(Head);

/** Only already-read shares for the visible computers are available to the inspector. */
const Shares = createContext<{ first: string; rows: readonly ShareRow[]; computers: readonly FilesComputer[] } | null>(null);
export const FolderShares = Shares.Provider;
export const useFolderShares = () => useContext(Shares);

/** The area beside the only folder shown. `looking`: a file is open in it (else it says what the folder can do); `wide`: the file has the
 *  whole desk. */
const Side = createContext<{ slot: HTMLElement | null; closePreview: { current: (() => void) | null }; show: (visible: boolean) => void; looking: boolean; wide: boolean; setWide: (wide: boolean) => void } | null>(null);
export const PreviewSlot = Side.Provider;
export const usePreviewSlot = () => useContext(Side);

/** Page actions for the header menu, combined with folder actions on a phone or in two panes. `live`: the folder can be read now; `alone`: it is the only pane.
 *  `computer`: undefined in a pane that has none yet. */
export interface MenuAt { readonly computer: FilesComputer | undefined; readonly path: string; readonly live: boolean; readonly alone: boolean }
export interface PageItems { readonly first: readonly RowActionEntry[]; readonly last: readonly RowActionEntry[] }
const Items = createContext<((at: MenuAt) => PageItems) | null>(null);
export const FolderMenu = Items.Provider;
const NO_ITEMS: PageItems = { first: [], last: [] };
export function usePageItems(at: MenuAt): PageItems {
  return useContext(Items)?.(at) ?? NO_ITEMS;
}

/** A place on a computer that holds files: the folder it starts at, its name, and whether it was shared with that computer to be
 *  read alone. `service`: a cloud storage's kind, for its logo. `key`: the list's own ('home', 'top', else one storage or share). */
export interface PlaceRoot { readonly key?: string; readonly computer: string; readonly path: string; readonly name: string; readonly readOnly?: boolean; readonly service?: string }
const Roots = createContext<readonly PlaceRoot[]>([]);
export const PlaceRoots = Roots.Provider;

/** The innermost of these places that holds `path` on that computer (its own first folder included). */
export function rootOf<T extends PlaceRoot>(roots: readonly T[], computer: string, path: string): T | undefined {
  const holds = (r: T) => r.computer === computer && (r.path === '/' || path === r.path || path.startsWith(`${r.path}/`));
  return roots.filter(holds).sort((x, y) => y.path.length - x.path.length)[0];
}
export function usePlaceRoot(computer: string, path: string): PlaceRoot | undefined {
  return rootOf(useContext(Roots), computer, path);
}
/** Every place that is known on one computer, in the list's own order. */
export function useRootsOn(computer: string): readonly PlaceRoot[] {
  const roots = useContext(Roots);
  return useMemo(() => roots.filter((r) => r.computer === computer), [roots, computer]);
}
export const readOnlyIn = (roots: readonly PlaceRoot[], computer: string, path: string): boolean => rootOf(roots, computer, path)?.readOnly === true;
/** Whether a folder was shared to be read alone, as far as the shares of its computer are known; the computer itself refuses a
 *  change there either way. */
export function useReadOnly(): (computer: string, path: string) => boolean {
  const roots = useContext(Roots);
  return (computer, path) => readOnlyIn(roots, computer, path);
}

/** Asked right before a change is sent (data.ts useFilesChange, the upload's confirmation): why it may not go now, for a dialog
 *  that was opened while it still might. `path`: what it changes; `dest`: where it puts something. null: it may go. */
export type WriteCode = 'FOLDER_READ_ONLY' | 'SIDE_READ_ONLY' | 'NOT_RUNNING';
export interface Write { readonly computer: string; readonly path?: string | undefined; readonly dest?: string | undefined }
const Guard = createContext<((w: Write) => WriteCode | null) | null>(null);
export const WriteGuard = Guard.Provider;
export const useWriteGuard = (): ((w: Write) => WriteCode | null) | null => useContext(Guard);
