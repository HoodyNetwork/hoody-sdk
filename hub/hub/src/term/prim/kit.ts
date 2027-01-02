// kit.ts: what a KIT terminal file (src/kit/**: a `.term` sibling or a terminal-only kit module, termFiles.ts) may
// import beyond `@term/prim`, as `@term/kit`. The kit draws controls, so it needs interaction
// primitives a page never touches: pressing, focus and keys, a focused control's ink, the hover ground of a part that is no Pressable, scrolling, the composer, colour tiers, safe text and
// wrapping, pane sizes, what an agent reads of a node (useSem, mergeRefs), and the engine's renderable TYPES (no engine value). Pages get `@term/prim` only (page.ts:
// layout and text); scripts/lint/term-imports.cjs refuses `@term/kit` outside src/kit. A kit file imports layout and
// text from `@term/prim` and the rest from here (no name is in both).
export { Pressable, type PressableProps } from './Pressable';
export { Scroll, type ScrollProps } from './Scroll';
export { useBodyKeys, useMoreBelow } from './bodyKeys';
export { Compose, type ComposeHandle, type ComposeProps } from './Compose';
export { NoTabStops, useFocusable, useKeys, isPressKey, useFocusControl, useFocusedNode, type Focusable, type Key, type KeyHandler, type FocusControl, type FocusId } from './focus';
// Keys and pastes seen beside the focus: an approval card's waiting letter is called off by any other key, or by a paste.
// `useGlobalKey`: the card's own way with Tab, which the focus would take before it; `useKeyScope`: whose keys they are.
export { useGlobalKey, useKeyScope, useKeySeen } from './Overlay';
// A layer over the page, and whether a part can be seen or stands behind one (SessionView: what counts as read).
export { Layer, useInFrontNow } from './Overlay';
export { usePasteText } from './FieldPaste';
export { focusInk } from './FocusInk';
export { useHoverFill } from './Hover';
export { colourTier, type Colour, type ColourTier, type Tone } from './tokens';
export { usePaneSize, PaneSize, type PaneDims, type PaneSizeProps } from './size';
export { safeText } from './safe';
export { wrapCells } from './TableCells';
export { mergeRefs, registerInlineIdText, useSem } from './semantics';
// The engine's renderables, as types only (a ref's type: a kit file never calls the engine).
export type { BoxRenderable, ScrollBoxRenderable } from './otui';
// The one visual language (look.ts) and the prims that draw it: a folder strip's tab and rule row.
export { TabRule, type TabRuleProps } from './TabRule';
export { TabFace, tabFaceCells, type TabFaceProps } from './TabFace';
export { ButtonFace as PressFace, PickerFace, buttonCells, type ButtonFaceProps, type ButtonKind, type PickerFaceProps } from './ButtonFace';
export { Gutter, gutterColour, gutterText, rowGround, type GutterMark } from './Gutter';
export { StateBlock, STATE_INSET, stateColour, stateMark, type StateBlockProps, type StateTone } from './StateBlock';
export { StatusCell, statusCells, statusMark, type StatusCellProps } from './StatusCell';
export { Measure, type MeasureProps } from './Measure';
// The Hoody mark in cells (BrandMark).
export { Mark, type MarkProps } from './Mark';
export { CardFrame, CardNest, FRAME_MIN_COLS, useCardFramed, useInCard, type CardFrameProps, type CardTone as CardFrameTone } from './CardFrame';
// The shell's content pane on the screen (a side sheet stays inside it).
export { usePaneRect, type PaneRect } from './paneRect';
// What the status line says the keys do while a kit surface has them (a dialog, a drawer, a menu, a table).
export { useKeyHint, type KeyHint } from './hintScope';
export { GLYPH, MEASURE, PAGE_STRIP_MIN, TAB_FRAME_CELLS, TAB_LEAD_CELLS, tabUnder, tabRuleText } from './look';
// One press per read (a dialog's primary, the button of a drawer's primary slot).
export { useOncePerRead } from './paint';
// What holds the page's own table: that table takes the first focus.
export { TableHome } from './TableHome';
// Whose key `/` is: a search field's while one is drawn, else the commands' of a message box.
export { commandsKeyNamed, registerCommands, useSearchFieldPresent } from './searchPresence';
