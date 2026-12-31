// The places that take files from outside, and the one a dragged file is over now. Every message box says where it is and what it
// does with files; its place is the nearest element marked `data-file-zone` around it (a whole conversation), else the dialog it
// stands in, else the box itself. The files go to the box that is on the screen at the moment of the drop: nothing is kept
// here, so a file cannot reach a conversation that was left.
// One set of listeners for the Hub, on <html>: whatever takes files itself (a table of files, inside or beside a conversation) has
// done so by then and is left alone, and a file dropped where nothing takes it never opens in place of the Hub.

export interface Room {
  readonly box: () => HTMLElement | null;
  /** Takes files at all. One that does not only says so. */
  readonly takes: () => boolean;
  readonly drop: (files: readonly File[]) => void;
}

/** What the browser tells before the drop: how many (null: not told), and whether all are pictures. */
export interface Over { readonly id: string; readonly count: number | null; readonly images: boolean }

const DETAILS = '[data-details-panel]';
/** A drag that left the window is over after this long; the next event over the page takes that back (some browsers name no
 *  place when the pointer only goes from one part to another). */
const LEFT_MS = 120;
/** Browsers repeat dragover while the pointer rests, the slowest about twice a second. None for this long: the drag ended unseen. */
const SILENT_MS = 1500;

const rooms = new Map<string, Room>();
const hears = new Set<() => void>();
let over: Over | null = null;
let ends: ReturnType<typeof setTimeout> | undefined;

export function zoneOf(box: HTMLElement): HTMLElement {
  return box.closest<HTMLElement>('[data-file-zone], [role="dialog"]') ?? box;
}

function roomAt(target: EventTarget | null): string | null {
  if (!(target instanceof Node)) return null;
  let best: { id: string; box: HTMLElement; zone: HTMLElement } | null = null;
  for (const [id, room] of rooms) {
    const box = room.box();
    // Covered or put away (a side panel fills the place, a dialog is open): it takes nothing.
    if (!box || box.closest('[inert], [hidden]')) continue;
    if (box.contains(target)) return id;
    const zone = zoneOf(box);
    if (!zone.contains(target)) continue;
    const side = (target instanceof Element ? target : target.parentElement)?.closest(DETAILS);
    if (side && zone.contains(side) && !side.contains(box)) continue;
    // The innermost place; of two boxes in one place the last, which is the conversation's own at its foot.
    const isNearer = !best || (best.zone === zone
      ? (best.box.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
      : best.zone.contains(zone));
    if (isNearer) best = { id, box, zone };
  }
  return best?.id ?? null;
}

function set(next: Over | null): void {
  if (next === null) clearTimeout(ends);
  if (over === next || (over && next && over.id === next.id && over.count === next.count && over.images === next.images)) return;
  over = next;
  for (const hear of hears) hear();
}
function endIn(ms: number): void {
  clearTimeout(ends);
  ends = setTimeout(() => { set(null); }, ms);
}

const hasFiles = (e: DragEvent): e is DragEvent & { dataTransfer: DataTransfer } => Array.from(e.dataTransfer?.types ?? []).includes('Files');

function onOver(e: DragEvent): void {
  if (!hasFiles(e)) return;
  if (e.defaultPrevented) { set(null); return; }
  e.preventDefault();
  const id = roomAt(e.target);
  e.dataTransfer.dropEffect = id !== null && rooms.get(id)?.takes() ? 'copy' : 'none';
  if (id === null) { set(null); return; }
  const files = Array.from(e.dataTransfer.items ?? []).filter((x) => x.kind === 'file');
  set({ id, count: files.length || null, images: files.length > 0 && files.every((x) => x.type.startsWith('image/')) });
  endIn(SILENT_MS);
}
function onLeave(e: DragEvent): void {
  if (over && !e.relatedTarget) endIn(LEFT_MS);
}
function onDrop(e: DragEvent): void {
  if (!hasFiles(e)) return;
  set(null);
  if (e.defaultPrevented) return;
  e.preventDefault();
  const id = roomAt(e.target);
  const room = id === null ? undefined : rooms.get(id);
  const files = Array.from(e.dataTransfer.files);
  if (room?.takes() && files.length > 0) room.drop(files);
}

export function addRoom(id: string, room: Room): () => void {
  const page = document.documentElement;
  if (rooms.size === 0) {
    page.addEventListener('dragover', onOver);
    page.addEventListener('dragleave', onLeave);
    page.addEventListener('drop', onDrop);
  }
  rooms.set(id, room);
  return () => {
    rooms.delete(id);
    if (over?.id === id) set(null);
    if (rooms.size > 0) return;
    page.removeEventListener('dragover', onOver);
    page.removeEventListener('dragleave', onLeave);
    page.removeEventListener('drop', onDrop);
  };
}

export function onRooms(hear: () => void): () => void {
  hears.add(hear);
  return () => { hears.delete(hear); };
}
export const overOf = (id: string): Over | null => (over?.id === id ? over : null);

/** Where the layer of a place is drawn: the part of it in the window, without the details beside the conversation. */
export function areaOf(box: HTMLElement): { left: number; top: number; width: number; height: number } {
  const zone = zoneOf(box);
  const z = zone.getBoundingClientRect();
  let left = Math.max(0, z.left), right = Math.min(window.innerWidth, z.right);
  for (const side of zone.querySelectorAll(DETAILS)) {
    const p = side.getBoundingClientRect();
    if (side.contains(box) || p.width === 0 || p.width >= z.width) continue;
    if (p.left + p.right > z.left + z.right) right = Math.min(right, p.left);
    else left = Math.max(left, p.right);
  }
  const top = Math.max(0, z.top), bottom = Math.min(window.innerHeight, z.bottom);
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}
