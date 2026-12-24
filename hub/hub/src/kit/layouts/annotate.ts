// A page's template with a theme's arrangement beside it (the annotation form): the page writes every slot prop as a
// literal (so the anatomy check reads what each slot holds) and names, per slot prop, the block it carries; the
// template drops a slot prop whose block the arrangement leaves out, orders and filters a list slot's items (a
// DetailPage's tabs, a SettingsPage's sections) by that slot, and, on SettingsPage (`nav`), WizardPage (`variant`) and
// RailPane (`navAt`), takes the arrangement's variant over the page's own prop (Dashboard, ListDetail and Detail
// variants are Composed's: kit/layouts/composed/arrangement.ts). No arrangement (FULL, no theme, a hand-written screen):
// every prop as the page set it.

/** What a template reads of an arrangement: the blocks each slot places, in order, and the template's variant
 *  ("default" or absent: the page's own; kit/layouts/composed TemplateArr). */
export interface ArrangedSlots {
  slots: Readonly<Record<string, readonly { block: string }[]>>;
  variant?: string;
}

/** The arrangement's variant when it is one of `allowed`; undefined for "default", no arrangement or anything else
 *  (the template keeps the page's own prop). */
export function arrangedVariant<V extends string>(arr: ArrangedSlots | null | undefined, allowed: readonly V[]): V | undefined {
  const v = arr?.variant;
  return v !== undefined && (allowed as readonly string[]).includes(v) ? (v as V) : undefined;
}

/** Whether the arrangement places `block` in any slot. No arrangement: placed (the page draws as today). */
export function placed(arr: ArrangedSlots | null | undefined, block: string): boolean {
  if (!arr) return true;
  return Object.values(arr.slots).some((items) => items.some((it) => it.block === block));
}

/** The slot prop's value, or undefined when `blocks` names its block and the arrangement leaves that block out. */
export function keepSlot<T>(value: T, slot: string, arr: ArrangedSlots | null | undefined, blocks: Readonly<Record<string, string>> | undefined): T | undefined {
  const block = blocks && Object.hasOwn(blocks, slot) ? blocks[slot] : undefined;
  return block === undefined || placed(arr, block) ? value : undefined;
}

/** The tabs the arrangement's `tabs` slot names, in its order; a tab without a `block` keeps its own place among them,
 *  and a tab whose block the slot leaves out is dropped. No arrangement: the tabs as given. */
export function arrangeTabs<T extends { block?: string }>(tabs: readonly T[] | undefined, arr: ArrangedSlots | null | undefined): readonly T[] | undefined {
  return arrangeItems(tabs, 'tabs', arr);
}

/** A list slot's items (DetailPage tabs, SettingsPage sections) in the order the arrangement's `slot` names their
 *  blocks; an item without a `block` keeps its own place, an item whose block the slot leaves out is dropped. No
 *  arrangement: the items as given. */
export function arrangeItems<T extends { block?: string }>(tabs: readonly T[] | undefined, slot: string, arr: ArrangedSlots | null | undefined): readonly T[] | undefined {
  return orderItems(tabs, slotOrder(arr, slot));
}

/** The blocks of `slot`, in order, as one string (a stable memo key: a page's arrangement object may be new on every
 *  render); null without an arrangement. Block ids hold no newline. */
export function slotOrder(arr: ArrangedSlots | null | undefined, slot: string): string | null {
  if (!arr) return null;
  return (Object.hasOwn(arr.slots, slot) ? arr.slots[slot] ?? [] : []).map((it) => it.block).join('\n');
}

/** arrangeItems over a slotOrder key (for a useMemo keyed on the string). */
export function orderItems<T extends { block?: string }>(tabs: readonly T[] | undefined, key: string | null): readonly T[] | undefined {
  if (!tabs || key === null) return tabs;
  const order = key === '' ? [] : key.split('\n');
  const byBlock = new Map(tabs.flatMap((t) => (t.block !== undefined ? [[t.block, t] as const] : [])));
  const blocked = order.flatMap((b) => {
    const t = byBlock.get(b);
    return t ? [t] : [];
  });
  // Each blocked tab's place in the page's list is taken, in turn, by the arrangement's next tab; the rest go.
  const out: T[] = [];
  let next = 0;
  for (const t of tabs) {
    if (t.block === undefined) out.push(t);
    else if (next < blocked.length) out.push(blocked[next++]!);
  }
  return out;
}

/** The canvas presets a theme may pick (catalogue TEMPLATES.canvas; the Board's board/model/geom.ts Preset names). */
export const CANVAS_PRESETS = ['one', 'two-side', 'one-two', 'grid'] as const;
export type CanvasPreset = (typeof CANVAS_PRESETS)[number];

/** A Canvas arrangement's preset for a page's tiles; undefined (the page's own layout by its tile count) for "default"
 *  or no arrangement. Applying it, and what to do where it does not fit, is the Board's (board/model/geom.ts). */
export function canvasPreset(arr: ArrangedSlots | null | undefined): CanvasPreset | undefined {
  return arrangedVariant(arr, CANVAS_PRESETS);
}
