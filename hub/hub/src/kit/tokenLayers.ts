// The three token layers of kit/tokens.css, by name. An entry ending in `*` is a
// prefix; any other entry is one exact name. Every declared token matches exactly one entry (tokenLayers.test.ts).
//   primitive: raw values (palette colours, scales). Read by the kit and the shell look owners.
//   role:      meanings (type roles, tones, ink and lines, spacing roles, elevation). Read by the kit and the shell
//              look owners; consumer CSS reads only the spacing and z roles.
//   component: kit-private values, read only by the kit part that owns them (the shell frame also reads --hx-nav-*
//              and --hx-app*).

export type TokenLayer = 'primitive' | 'role' | 'component';

export const TOKEN_LAYERS: Readonly<Record<TokenLayer, readonly string[]>> = {
  primitive: [
    '--hx-r-*',
    '--hx-code-*',
    '--hx-blue',
    '--hx-blue-shade',
    '--hx-blue-auth-meter', // the sign-up strength meter's fourth step (standalone/PasswordStrength.module.css)
    '--hx-acc',
    '--hx-ok',
    '--hx-brand-yellow', // the Hoody yellow of a mark plate: one fixed value in both themes, whatever the highlight
    '--sp-*',
    '--fs-*',
    '--fw-*',
    '--lh-*',
    '--font-*',
    '--r-*',
    '--bw*',
    '--notch*',
    '--more-*',
    '--dur-0',
    '--dur-1',
    '--dur-2',
    '--dur-3',
    '--dur-4',
    '--ease-*',
    '--z-*',
    '--bp-*',
  ],
  role: [
    '--t-*',
    '--dur-press',
    '--dur-hover',
    '--dur-enter',
    '--dur-exit',
    '--dur-loop',
    '--dur-pulse',
    '--dur-blink',
    '--hx-acc-*',
    '--hx-ok-*',
    // --hx-warn/--hx-danger/--hx-info resolve to their role inks (var(--hx-warn-text) ...), so they are roles.
    '--hx-warn',
    '--hx-warn-*',
    '--hx-danger',
    '--hx-danger-*',
    '--hx-notice-*',
    '--hx-stripe-gap', // the dark band of the warning stripe (--hx-warn-stripe), a role beside it
    '--hx-info',
    '--hx-blue-text',
    '--hx-blue-hover',
    '--hx-blue-t2',
    '--hx-bg',
    '--hx-card',
    '--hx-raised',
    '--hx-sidebar',
    '--hx-fill',
    '--hx-hover',
    '--hx-press',
    '--hx-scrim',
    '--hx-frame',
    '--hx-grey*',
    '--hx-dim',
    '--hx-faint',
    '--hx-heading',
    '--hx-ink',
    '--hx-title',
    '--hx-muted*',
    '--hx-line*',
    '--hx-scroll-thumb', // every scroller's thumb (kit base.css)
    '--hx-scroll-thumb-hover', // the same thumb under the pointer
    '--hx-rule',
    '--hx-tile-fill',
    '--hx-link*',
    '--hx-do-*',
    '--hx-focus',
    '--hx-selected*',
    '--hx-on-*',
    '--hx-input-*',
    '--hx-panel-*',
    '--hx-sec-*',
    '--hx-swatch-*',
    '--focus-ring*',
    '--ring-gap',
    '--gap-*',
    '--tracking-*',
    '--case-*',
    '--sh-*',
    '--measure',
    '--pad-surface*',
    '--pad-row-*',
    '--pad-page',
    '--pad-menu',
    '--pad-drawer',
    '--surface-inset',
    '--shape-*', // the outline of a card, a menu, a field, a small screen, as a clip-path
    '--strip-bg', // the menu with areas: its strip and the one filled tile on it
    '--strip-tile*',
    '--here-*', // the chosen place in a menu: ground, words, mark
    '--tab-here',
    '--ask-focus', // the frame of a request that waits, with the keyboard on it
    '--link-line', // the line of a link at rest, of a word that explains itself
    '--term-line',
    '--count-radius',
    '--count-size', // a number in its circle or box, and its digits
    '--count-font',
    '--face-radius',
    '--face-ground',
    '--menu-*', // a menu or a list to choose from: frame, rules inside, the row under the pointer, depth
    '--me-*', // what the person said in a chat: ground and line
    '--ask-bg', // what waits for the person's decision: its ground, in chats, on Bots and on their tiles
    '--run-*', // an app that runs, on its card: ground, line, points, word, the plate under its logo
    // The signs of a state, one shape each (kit/chat/Lamp draws the same).
    '--sign-works',
    '--sign-needs',
    '--sign-failed',
    '--sign-unsure',
    '--sign-off',
    '--sign-soon',
    '--sign-row-*', // a sign's size and gap in a row (cells, tables, menus of sections)
    '--column-head-h', // the height of the head over a page's columns (PageHeader, ListDetailPage, Files)
  ],
  component: [
    '--btn-*',
    '--ctl-*',
    '--touch-*',
    '--hit-*',
    '--row-h*',
    '--table-row-h',
    '--tile-head-h', // the Board tile head (the small control plus its line)
    '--strip-btn', // a Board strip icon button's drawn width
    '--xs-press-out', // how far an xs control's press reaches out of its box (0 with a mouse)
    '--xs-press-h', // the whole height of an xs control's press (its box plus the reach each way)
    '--group-control-h', // shared height for fields and actions in a row
    '--group-row-h*',
    '--pad-card*',
    '--card-*',
    '--conversation-width',
    '--pop-*',
    '--pane-*',
    '--hx-btn-*',
    '--hx-bubble-*',
    '--hx-chart-acc', // a chart's marks in the accent, at a lightness that reads on both cards (kit/widgets/Chart, a dashboard's tile)
    '--hx-count-line', // the accent CountBadge's edge (a grey line under the chalk highlight in light)
    '--hx-mark-needs-edge', // the AI list's Needs you square's inset edge (pages/ai/parts/Pane.module.css): none by default, ink where a look's accent is pale
    '--hx-ask-plate', // Home's Ask card plate over its content box (pages/home/parts/home.module.css): none by default, the card colour where a look's dots are strong
    '--hx-mark-lit', // a Hoody or Hub mark lit on a neutral ground: ink in light, the highlight in dark
    '--hx-cc-*',
    '--hx-tag-*',
    '--hx-nav-*',
    '--nav-*', // the shell sidebar's light, charcoal and dark palettes
    '--hx-section-*', // the kit SectionMenu (SettingsPage rail, Guide index)
    '--hx-app*',
    '--hx-paper*', // kit MailFrame: a white sheet under a formatted email, with its ink, in both themes
    '--hx-field-*', // the toolbar field look (DataTable toolbar, Button size="toolbar")
    '--hx-faq-*', // the Questions well (kit/layouts/Faq)
    '--hx-switch-*',
    '--hx-meter-*', // the kit Meter's ten blocks
    '--hx-card-rail*', // the kit DataTable's rail card (tint and dashed divider)
    '--hx-ledger-*', // the kit DataTable ledger (lines="dashed"): row line, head line, head fill
    '--dt-mark-*', // the kit DataTable row mark (rowMark): bar width, bar and wash per tone
    '--hx-folder-*',
    '--hx-tog-*',
    '--hx-topbar-*', // the top bar's search fill, picker fill and zone hairline
    '--hx-plate-*', // the Guide Connect rail plate
    '--hx-verdict-*', // the ink marks (yuzu glyph on ink) and the dark feature plate's values
    '--hx-feature-*', // the feature plate: white with a yuzu top line and olive edge in light, the ink plate in dark
    '--hx-plan-*', // the billing plan cards, their frame, edge, well and field
    '--hx-table-*', // the plan comparison table's head fill, strong line and stripe
    '--hx-rail-tile-*', // the rail tile's current frame, fill and text
    '--hx-start-cell-*', // the start strip's cell line
    '--window-list-bg', // the ground of a window's or panel's left list
    '--head-row-h', // a page or section head row's height (the kit layouts)
    '--scrollbar-*', // the scroller's track size and inset (kit base.css)
    '--table-cut*', // the cut corner of a kit table frame and the room it clears
    '--auth-card-w', // the widest a sign-in card grows (the one-file Hub's card)
    '--auth-meter-*', // the sign-up strength meter's four steps and track (standalone/PasswordStrength.module.css)
    '--bar-*',
    '--bell-*',
    '--bottom-nav-*',
    '--brand-h', // the Hoody Hub logo's height (kit BrandMark sm)
    '--codeline-*', // the step code line's height and copy cell width
    '--col-*',
    '--content-*',
    '--detail-*',
    '--dialog-*',
    '--drawer-*',
    '--fab-*',
    '--field-*',
    '--flow-*', // WizardPage variant="flow": the side card width and the page block cap
    '--form-*',
    '--list-*',
    '--cards-*',
    '--head-art',
    '--head-art-phone',
    '--action-cut',
    '--icon-*',
    '--kbd-*',
    '--hand-*', // the drawn signs in the Hub's own hand (kit/pro/HandSign): line, mark, core, dots, side, cut
    '--sign-line', // the height a sign stands in beside words, its size and its gap in a line
    '--sign-text-*',
    '--sign-edge', // the edge around a pixel sign on a dark ground (kit/PointSign)
    '--item-title-basis', // the width an item's title keeps before what stands beside it wraps (kit/layouts/anatomy)
    '--option-row-h', // a ModelChooser option row
    '--picker-*',
    '--plate-*', // the rail plate's sizes
    '--track-node', // a Track step's node and the spine's column
    '--popover-*',
    '--rail-*',
    '--rc',
    '--safe-*',
    '--savebar-*',
    '--search-*',
    '--section-*',
    '--seg-pad-inline',
    '--setting-*',
    '--sidebar-*',
    '--skeleton-*',
    '--star-count-w', // the least width of StarButton's number
    '--stat-*',
    '--stepper-*',
    '--strip-more-w', // a scrolling strip's chevron
    '--summary-*',
    '--swatch', // a ColorPicker swatch
    '--switch-*',
    '--tabs-*',
    '--tb-*', // a toolbar control's height (--tb-ctl-h)
    '--tag-h', // a StatusPill or Tag box's height
    '--th-*',
    '--toast-*',
    '--tog-*',
    '--toggle-box', // the Checkbox box and Radio dot
    '--toolbar-*',
    '--topbar-*',
    '--wizard-*',
    '--viewer-h-*', // MarkdownViewer and CodeBlock scroll heights
    '--hx-ticket-*', // the kit ticket (CutFrame ticket, PlanCard, DataTable's blank ticket): face, stub, lines, the tickets behind
    '--ticket-*', // the ticket's sizes: owner edge, pip, stack step, compact cut, entry line height
    '--hx-tour-*', // the former setup tour's card, stage and running stripe: no rule reads them, the themes still set them
    '--dur-tour-*', // the former setup tour's topic time and stripe step (0 under reduced motion and Performance mode)
    '--flag-*', // the language marks' fixed colours (kit/pickers/LanguageFlag)
    '--page-wallpaper', // the picture behind the page (shell/AppShell.module.css .main): none unless a look sets one
    '--page-wallpaper-clear', // the same picture under a thinner veil, for a page that asks for it (kit/page.ts wallpaper)
    '--page-plate', // the ground under words that stand on that picture off a card
    '--page-light', // the lit picture for the band under the mouse (shell/BandLight.tsx)
    '--lining-*', // the drawings a look can name for these (kit/assets/lining)
    '--label-*', // how a label beside an icon is trimmed to its capitals (kit base.css)
    '--widget-row-*', // a row of a widget's list and a button in it (kit WidgetRow)
  ],
};

/** The entries of TOKEN_LAYERS that `name` matches, with their layer. */
export function tokenLayerMatches(name: string): { layer: TokenLayer; entry: string }[] {
  const out: { layer: TokenLayer; entry: string }[] = [];
  for (const layer of Object.keys(TOKEN_LAYERS) as TokenLayer[]) {
    for (const entry of TOKEN_LAYERS[layer]) {
      const hit = entry.endsWith('*') ? name.startsWith(entry.slice(0, -1)) : name === entry;
      if (hit) out.push({ layer, entry });
    }
  }
  return out;
}
