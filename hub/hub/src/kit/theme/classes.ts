// Every tokens.css token, put by hand in one of three classes for a theme made from seeds:
// - DERIVED: derive() writes it from the seeds (grouped by the seed that sets it). Nothing else is ever written.
// - FOLLOWS: never written; its tokens.css value reads a derived token (directly or through other tokens), so it moves
//   with the seeds the way it moves under a shipped look today.
// - KEPT: never written, and its value reads only kept tokens, so it is Hoody's value under any seed set. Every status
//   and fixed colour (realm, flags, brand yellow, danger, warn, the verdict plate, the terminal, the sign-in meter) is
//   kept by default; so is the shell's frame (geometry.ts KEPT_GEOMETRY) and every size, step, layer and speed that no
//   seed names.
// classes.test.ts holds the table to tokens.css: each token in exactly one class, the follows and kept split exactly
// as the references fall, no derived token in the shell's frame, no status colour derived. A new token fails it until
// it is put here. Pure data, no imports.

export type TokenClass = 'derived' | 'follows' | 'kept';

/** The tokens derive() writes, by the seed that sets them. */
export const DERIVED = {
  /** The colour roles of each mode: grounds and the plates drawn on them. */
  grounds: [
    '--hx-bg', '--hx-sidebar', '--hx-card', '--hx-raised', '--hx-fill', '--hx-input-bg', '--hx-table-head-bg', '--hx-ledger-head-bg', '--hx-grey',
    '--hx-bubble-plate', '--hx-rail-tile-now-bg', '--bottom-nav-bg', '--hx-tog-track', '--hx-tog-thumb', '--hx-btn-plate', '--hx-btn-plate-hover',
    '--hx-btn-plate-press', '--hx-btn-pager-hover', '--hx-switch-off', '--hx-switch-thumb', '--hx-tile-fill', '--hx-faq-well', '--hx-faq-bar-bg',
    '--hx-meter-track',
  ],
  /** Text and icon colours. */
  inks: [
    '--hx-ink', '--hx-title', '--hx-muted-text', '--hx-faint', '--hx-heading', '--hx-btn-text', '--hx-btn-icon', '--hx-do-text', '--hx-faq-answer', '--hx-plate-pick-text',
    '--hx-rail-tile-text', '--hx-on-ink', '--hx-muted-fill',
  ],
  /** Lines, frames and the see-through washes over a ground. */
  lines: [
    '--hx-line', '--hx-line-2', '--hx-line-strong', '--hx-panel-line', '--hx-rule', '--hx-field-line', '--hx-btn-line', '--hx-btn-line-hover', '--hx-do-line',
    '--hx-frame', '--hx-nav-line', '--hx-nav-line-item', '--hx-notice-line', '--hx-start-cell-line', '--hx-switch-line', '--hx-tog-on-line',
    '--hx-tag-edge-soft', '--hx-faq-border', '--hx-hover', '--hx-press', '--hx-selected', '--hx-card-rail', '--hx-scroll-thumb', '--hx-scroll-thumb-hover',
    '--skeleton-hi', '--dt-mark-wash-ink', '--hx-ticket-line',
  ],
  /** The accent and what is drawn on it. */
  accent: [
    '--hx-acc', '--hx-acc-edge', '--hx-acc-hover', '--hx-acc-press', '--hx-acc-soft', '--hx-acc-soft-lt', '--hx-acc-ink', '--hx-acc-text-on',
    '--hx-btn-primary-line', '--hx-mark-needs-edge',
  ],
  /** Links and the focus ring. */
  link: ['--hx-blue', '--hx-blue-hover', '--hx-blue-shade', '--hx-blue-t2', '--hx-blue-text', '--hx-focus'],
  /** The ok role and the neutral tags and notices. */
  ok: [
    '--hx-ok', '--hx-ok-t', '--hx-notice-ok', '--hx-notice-ok-bar', '--hx-notice-ok-line', '--hx-tag-ok-bg', '--hx-tag-ok-dot', '--hx-tag-ok-edge',
    '--hx-tag-ok-ink', '--hx-tag-neutral-bg', '--hx-tag-neutral-dot', '--hx-tag-neutral-edge', '--hx-tag-neutral-ink', '--hx-notice-calm-bar',
  ],
  /** The navigation (the current-row mark is a layout seed; the top bar follows the card ground). */
  layout: ['--nav-count-bg', '--nav-hover', '--nav-ink', '--nav-muted', '--nav-pick', '--nav-pick-ink', '--nav-pick-line', '--nav-pick-count-bg', '--nav-rule', '--nav-text'],
  /** Corners: cut, square or round. */
  shape: [
    '--r-0', '--r-1', '--r-2', '--r-swatch', '--r-pill', '--r-round', '--r-mark-square', '--topbar-avatar-r', '--card-cut', '--table-cut', '--hx-bubble-cut',
    '--card-clip',
  ],
  /** The line weight. */
  line: ['--bw'],
  /** The type scale (sizes and the shorthands built on them) and the heading and text faces (mono stays Geist Mono). */
  type: [
    '--fs-2xl', '--fs-bubble', '--fs-lg', '--fs-md', '--fs-sm', '--fs-tag', '--fs-xl', '--fs-xs', '--t-body', '--t-body-strong', '--t-display', '--t-group',
    '--t-heading', '--t-hour', '--t-label', '--t-mono', '--t-price', '--t-readout', '--t-section', '--t-small', '--t-stat', '--t-title', '--font-head', '--font-text',
  ],
  /** Density: the paddings and gaps inside a surface that a shipped look varies (never the page gutter, the spacing
   *  scale, or a padding or gap the shell's frame reads). */
  density: [
    '--pad-card', '--pad-card-y', '--pad-row-x', '--pad-row-y', '--gap-actions', '--gap-between-sections', '--gap-block', '--gap-category', '--gap-line',
    '--gap-section',
  ],
  /** Motion: how long the common moves take. */
  motion: ['--dur-enter', '--dur-exit', '--dur-hover', '--dur-press'],
  /** Depth: the shadows of surfaces and controls (never those of overlays). */
  depth: ['--sh-2', '--sh-control', '--sh-surface', '--sh-tog'],
} as const;

/** Tokens never written whose tokens.css value reads a derived token. */
export const FOLLOWS = {
  density: ['--form-pad'],
  type: ['--t-nav', '--t-title-phone', '--field-size', '--count-font'],
  depth: ['--sh-topbar'],
  /** Shell sizes that put the line inside the box: a heavier line keeps the outer size by Hoody's own formula
   *  (as under the shipped look that sets the line weight); only the line weight reaches them. */
  lineWeight: ['--card-level-row', '--xs-press-out', '--xs-press-h', '--tile-head-h', '--tog-h', '--tog-h-default'],
  /** The first screen's own type sizes: each names a step of the type scale. */
  firstScreen: ['--t-setup', '--t-intro', '--t-card-lead', '--t-step-now'],
  /** Shapes drawn from the corner tokens. */
  shape: ['--tog-radius', '--tog-flush-radius', '--r-action', '--r-btn-wide', '--r-btn-small', '--r-sheet', '--r-tile', '--r-card', '--r-chip', '--nav-group-r', '--table-cut-clear', '--table-cut-shape', '--table-cut-shape-rtl', '--table-cut-shape-round-cut', '--table-cut-shape-round-cut-rtl',
    '--list-frame-round', '--list-frame-shape', '--list-frame-shape-rtl', '--cards-frame-round', '--cards-frame-shape', '--cards-frame-shape-rtl', '--form-shape'],
  /** Status surfaces whose tokens.css value reads the ink, the accent or a line (checked on their own plates). */
  status: [
    '--hx-do-danger-pressed', '--hx-feature-accent', '--hx-feature-bg', '--hx-feature-control-line', '--hx-feature-edge', '--hx-feature-frame',
    '--hx-feature-good', '--hx-feature-hatch', '--hx-feature-ink', '--hx-feature-muted', '--hx-feature-next', '--hx-feature-seg', '--hx-feature-tile-edge',
    '--hx-verdict-good', '--hx-verdict-ink',
  ],
  /** Colours, rings and shadows named after a role. */
  colour: [
    '--hx-topbar-bg', '--bar-bg', '--card-body', '--card-head', '--card-head-line', '--card-rim', '--col-line', '--ctl-line-field', '--ctl-line-toggle', '--dt-mark-bar-acc', '--dt-mark-bar-ink',
    '--dt-mark-wash-acc', '--field-bg', '--field-light', '--field-on-card', '--field-line-hover', '--field-off-bg', '--field-off-ink', '--focus-ring', '--focus-ring-inset', '--hx-btn-off-line',
    '--hx-btn-off-plate', '--hx-btn-off-text', '--hx-card-rail-line', '--hx-cc-body', '--hx-cc-head', '--hx-cc-icon', '--hx-chart-acc', '--hx-count-line', '--hx-dim',
    '--hx-do-pressed', '--hx-faq-bar-line', '--hx-faq-hover', '--hx-faq-open-bg', '--hx-field-bg', '--hx-field-ink', '--hx-folder-line', '--hx-folder-on',
    '--hx-folder-on-text', '--hx-folder-tab', '--hx-folder-tab-line', '--hx-folder-text', '--hx-info', '--hx-ledger-head-line', '--hx-ledger-line', '--hx-link',
    '--hx-mark-lit', '--hx-meter-edge', '--hx-meter-fill', '--hx-meter-tone', '--hx-muted', '--hx-notice-calm', '--hx-notice-text', '--hx-on-check',
    '--hx-plan-card', '--hx-plan-card-calm', '--hx-plan-card-lift', '--hx-plan-edge', '--hx-plan-frame', '--hx-plate-bg', '--hx-plate-line',
    '--hx-plate-pick-bar', '--hx-plate-rule', '--hx-plate-text', '--hx-rail-tile-now-line', '--hx-sec-bg', '--hx-section-bar', '--hx-section-rail',
    '--hx-section-text', '--hx-section-text-hover', '--hx-selected-bar', '--hx-selected-fill', '--hx-switch-on', '--hx-switch-on-line', '--hx-ticket-face',
    '--hx-ticket-stub', '--hx-tog-ink', '--hx-tog-line', '--hx-tog-text', '--hx-topbar-pick-bg', '--hx-topbar-search-bg', '--hx-topbar-zone-line',
    '--hx-tour-plate', '--hx-tour-run-alt', '--hx-tour-stage', '--nav-focus', '--nav-pick-bar', '--nav-rent-bg', '--nav-rent-bg-hover', '--nav-rent-ink', '--nav-rent-line', '--nav-rent-line-hover', '--pop-band', '--pop-bg', '--pop-hover',
    '--pop-line', '--pop-off', '--pop-sep', '--ring-gap', '--sh-feature-plate', '--sh-feature-top',
    '--hx-btn-more-line', '--hx-topbar-btn-line', '--hx-topbar-btn-line-hover', '--hx-topbar-btn-plate', '--hx-topbar-line', '--nav-group-line',
    '--hx-topbar-pick-hover', '--hx-topbar-split-line',
    '--list-frame-fill', '--list-frame-line', '--list-head-fill', '--list-group-fill', '--list-ring-gap', '--list-bar-line',
    '--cards-ground', '--cards-group-fill', '--cards-foot-fill', '--cards-foot-line', '--cards-frame-fill', '--cards-frame-line', '--cards-ring-gap', '--cards-bar-line',
    '--form-line', '--form-fill',
    '--window-list-bg',
  ],
  /** The menu with areas (its strip, the chosen place, the lists and menus it opens) and what the person said in a chat. */
  menu: [
    '--strip-bg', '--strip-tile', '--strip-tile-over', '--strip-tile-ink', '--here-bg', '--here-ink', '--menu-line', '--menu-sep', '--menu-hover',
    '--me-bg', '--me-line', '--ask-bg', '--ask-focus',
  ],
  /** The card of an app that runs. */
  runs: ['--run-ground', '--run-line', '--run-mint', '--run-word'],
  /** Lists: the corners and the type of a row, and the picked row. */
  list: ['--list-tile-radius', '--list-nav-radius', '--list-pick', '--t-list-name', '--t-list-group', '--t-list-counter', '--t-side-item', '--t-open-name'],
  /** The outline of a card, a floating panel and a field. */
  outline: ['--shape-card', '--shape-pop', '--shape-field'],
  /** The names of the night (kit/night.css): in every look but Studio each gives that look's own colour. */
  night: [
    '--night-strip', '--night-ground', '--night-fill', '--night-card', '--night-raised', '--night-plate', '--night-plate-hover', '--night-plate-press',
    '--night-plate-line', '--night-tint', '--night-off', '--night-track', '--night-pop-line', '--night-pop-sep', '--night-pop-hover', '--night-ink',
    '--night-dim', '--night-muted', '--night-muted-fill', '--night-field', '--night-frame', '--night-blue', '--night-here', '--night-pick', '--night-me',
    '--night-me-line', '--night-yellow', '--night-yellow-hover', '--night-yellow-press', '--night-ok-ground', '--night-ok-line',
  ],
} as const;

/** Tokens always at Hoody's value under a made theme. */
export const KEPT = {
  /** Status and fixed colours: realm marks, flags, brand yellow, danger, warn, the verdict plate, the terminal, the
   *  sign-in meter, the paper plate, the live and machine marks of the navigation. */
  status: [
    '--auth-meter-1', '--auth-meter-2', '--auth-meter-3', '--auth-meter-4', '--auth-meter-track', '--hx-blue-auth-meter',
    '--flag-blue', '--flag-gold', '--flag-green', '--flag-ink', '--flag-navy', '--flag-red', '--flag-script', '--flag-script-ink', '--flag-spain-red', '--flag-white',
    '--hx-app', '--hx-app-hover', '--hx-app-ink', '--hx-app-muted', '--hx-brand-yellow',
    '--hx-cc-head-bad', '--hx-danger', '--hx-danger-deep', '--hx-danger-fill', '--hx-danger-on', '--hx-danger-quiet', '--hx-danger-solid', '--hx-danger-t',
    '--hx-danger-text', '--hx-on-danger', '--hx-notice-danger', '--hx-notice-danger-line', '--hx-tag-bad-bg', '--hx-tag-bad-dot', '--hx-tag-bad-edge',
    '--hx-tag-bad-ink', '--hx-feature-danger', '--hx-feature-stripe', '--hx-feature-warn',
    '--hx-warn', '--hx-warn-fill', '--hx-warn-quiet', '--hx-warn-stripe', '--hx-warn-t', '--hx-warn-text', '--hx-on-warn', '--hx-notice-warn',
    '--hx-notice-warn-line', '--hx-tag-warn-bg', '--hx-tag-warn-dot', '--hx-tag-warn-edge', '--hx-tag-warn-ink',
    '--hx-verdict-bg', '--hx-verdict-danger', '--hx-verdict-edge', '--hx-verdict-hatch', '--hx-verdict-muted', '--hx-verdict-next', '--hx-verdict-seg',
    '--hx-verdict-stripe', '--hx-verdict-warn',
    '--hx-paper', '--hx-paper-ink', '--hx-r-blue', '--hx-r-green', '--hx-r-orange', '--hx-r-pink', '--hx-r-purple', '--hx-r-red', '--hx-r-teal', '--hx-r-yellow',
    '--rc', '--nav-live', '--nav-machine-ground',
  ],
  /** The picture behind the page, the plate under words on it and the drawings a look can name: a made theme draws none. */
  wallpaper: ['--page-wallpaper', '--page-wallpaper-clear', '--page-plate', '--lining-day', '--lining-night', '--page-light', '--lining-day-lit', '--lining-night-lit'],
  /** The signs of a state, one drawing each and the same in every look, and the edge around a dark sign at night. */
  signs: [
    '--sign-works', '--sign-needs', '--sign-failed', '--sign-unsure', '--sign-off', '--sign-soon', '--list-wait-dot', '--list-working-dot', '--sign-edge',
    '--hand-line', '--hand-mark', '--hand-core', '--hand-dots', '--hand-side', '--hand-cut',
    '--hand-tool-claude', '--hand-tool-coding', '--hand-tool-chat', '--hand-tool-cli', '--hand-tool-sdk', '--hand-tool-ssh', '--hand-tool-api', '--hand-tool-browser',
  ],
  /** The names of the night (kit/night.css) that stay as they are: the plate of a Bot, the glass and frame of a computer
   *  (drawings), the grounds of a warning and an error, and what a shadow is made of. */
  night: [
    '--night-bot', '--night-bot-edge', '--night-screen', '--night-case', '--night-warn-ground', '--night-warn-line', '--night-bad-ground', '--night-bad-line',
    '--night-shade',
  ],
  /** What a shipped look draws in its own way and a made theme leaves alone: the mark of the chosen place, the line under a
   *  link, how an icon is drawn, a face's outline, the depth of a menu, the outline of a phone's tray. */
  drawn: [
    '--here-edge', '--here-row-edge', '--here-cut', '--tab-here', '--link-line', '--term-line', '--icon-line', '--icon-line-sm', '--icon-cap', '--icon-join',
    '--count-radius', '--count-size', '--face-radius', '--face-ground', '--menu-depth', '--shape-tray', '--sh-here', '--run-plate',
  ],
  /** How a label beside an icon is trimmed to its capitals (base.css): the font's own figures, never a theme's. */
  label: ['--label-box', '--label-pad'],
  /** Other fixed colours: the overlay scrim, code colours, the ticket backs and pips, swatch and tag-mark edges. */
  fixedColour: [
    '--hx-topbar-split-short', '--nav-switch-line', '--nav-switch-plate',
    '--hx-ask-plate', '--hx-btn-danger-hover', '--hx-code-blue', '--hx-code-pink', '--hx-code-purple',
    '--hx-code-word', '--hx-code-key', '--hx-code-str', '--hx-code-num', '--hx-code-fn', '--hx-scrim', '--hx-stripe-gap', '--hx-swatch-ring',
    '--hx-tag-mark-edge', '--hx-ticket-back-1', '--hx-ticket-back-2', '--hx-ticket-back-3', '--hx-ticket-pip-edge', '--hx-ticket-quiet-line',
  ],
  /** The shell's frame and the layouts' sizes (geometry.ts KEPT_GEOMETRY, all of it but the line-weight followers). */
  geometry: [
    '--action-cut', '--cards-bleed', '--form-cards-gap', '--head-art', '--head-art-phone', '--nav-bar-inset', '--topbar-split-inset',
    '--auth-card-w', '--bottom-nav-h', '--btn-cut', '--btn-gap', '--btn-h', '--bw-notice', '--card-head-h', '--card-level-head', '--card-level-rows',
    '--content-gutter-small', '--content-subtitle-max', '--content-max', '--content-max-centered', '--ctl-h', '--ctl-h-compact', '--ctl-h-md', '--ctl-h-sm', '--ctl-h-xs', '--detail-head-h', '--detail-min',
    '--dialog-w', '--drawer-foot-h', '--drawer-head-h', '--drawer-lg', '--drawer-md', '--drawer-sm', '--fab-h', '--field-pad-x', '--flow-aside-w',
    '--flow-block-max', '--form-max', '--group-control-h', '--head-row-h', '--hit-narrow', '--icon-md', '--icon-sm', '--lh-box-body', '--lh-box-heading',
    '--lh-box-small', '--pad-page', '--pane-grip-h', '--pane-grip-w', '--pane-list-min', '--pane-strip-row', '--pop-row-h','--popover-w', '--popover-w-lg', '--popover-w-sm', '--rail-gap', '--rail-lead',
    '--rail-pad', '--rail-w', '--row-h', '--safe-bottom', '--savebar-h', '--section-bar-w', '--section-rail-w', '--section-row-h', '--sidebar-w',
    '--sidebar-w-collapsed', '--sp-0', '--sp-1', '--sp-10', '--sp-2', '--sp-3', '--sp-4', '--sp-5', '--sp-6', '--sp-7', '--sp-8', '--sp-9', '--sp-half',
    '--stepper-w', '--summary-w', '--surface-inset', '--table-row-h', '--tag-h', '--tb-ctl-h', '--ticket-owner-edge', '--toolbar-h', '--topbar-account-pad-end',
    '--topbar-h', '--topbar-zone-inset', '--topbar-zone-pad', '--touch-gap', '--touch-min', '--wizard-body-max', '--wizard-foot-h',
  ],
  /** Every other size, step, weight, speed, curve, layer and breakpoint: no seed names it. */
  other: [
    '--btn-weight', '--topbar-phone', '--bell-w', '--bp-phone', '--brand-h', '--btn-cut-line-grow', '--btn-cut-line-soft', '--btn-cut-sm', '--btn-glyph', '--btn-glyph-gap', '--btn-h-sm',
    '--btn-pad', '--btn-pad-icon', '--btn-tracking', '--bw-2', '--case-caps', '--codeline-copy-w', '--codeline-h', '--conversation-width', '--ctl-off-opacity',
    '--dialog-w-lg', '--dialog-w-xl', '--dt-mark-w', '--dt-mark-w-ink', '--dur-0', '--dur-1', '--dur-2', '--dur-3', '--dur-4', '--dur-blink', '--dur-loop', '--dur-pulse',
    '--dur-tour-stripe', '--dur-tour-topic', '--ease-in-out', '--ease-out', '--field-date-w', '--field-hex-w', '--field-otp-h', '--field-otp-w',
    '--field-textarea-min-h', '--field-time-w', '--field-w-lg', '--field-w-md', '--field-w-sm', '--field-w-xs', '--font-mono', '--fw-bold', '--fw-head', '--fw-medium',
    '--fw-regular', '--fw-semibold', '--gap-dot', '--group-row-h', '--group-row-h-rail', '--group-row-h-tiles', '--hx-btn-off-opacity', '--hx-faq-bar-w', '--hx-tag-pad',
    '--icon-hit', '--icon-lg', '--icon-xl', '--kbd-h', '--lh-box-offer', '--lh-normal', '--lh-snug', '--lh-ticket-code', '--lh-tight', '--measure',
    '--option-row-h', '--pad-drawer', '--pad-menu', '--pad-surface', '--pad-surface-lg', '--picker-w', '--picker-w-browse', '--picker-w-wide', '--plate-pad-bottom', '--plate-pad-top', '--plate-pick-bar',
    '--plate-rail-w', '--plate-row-h', '--pop-row-gap', '--pop-row-x', '--r-live', '--row-h-2line', '--row-h-2line-dense', '--row-h-dense', '--scrollbar-inset',
    '--scrollbar-size', '--search-grow', '--search-max-w', '--seg-pad-inline', '--setting-ctl-max', '--setting-field-w', '--setting-label-w',
    '--setting-value-w', '--sh-dock', '--sh-drawer', '--sh-far', '--sh-lift', '--sh-pop', '--sp-px', '--star-count-w', '--stat-h', '--stat-pad-y', '--strip-btn', '--strip-more-w', '--swatch', '--switch-h',
    '--switch-thumb', '--switch-w', '--tabs-gap', '--tabs-h', '--tabs-lift', '--tabs-pad', '--tb-ctl-h-default', '--th-h', '--ticket-cut-compact',
    '--ticket-entry-h', '--ticket-pip', '--ticket-stack-step', '--toast-w', '--tog-gap', '--tog-pad', '--toggle-box', '--toolbar-pad-y', '--toolbar-search-min',
    '--toolbar-search-min-tight', '--toolbar-search-room', '--track-node', '--tracking-caps', '--tracking-code', '--tracking-faq', '--tracking-head', '--tracking-label', '--tracking-tag',
    '--tracking-ticket', '--tracking-title', '--viewer-h-lg', '--viewer-h-md', '--viewer-h-sm', '--widget-row-ctl', '--widget-row-h', '--z-devbar', '--z-dock', '--z-drawer', '--z-modal',
    '--z-popover', '--z-raised', '--z-sidebar', '--z-sticky', '--z-thumb', '--z-toast', '--z-tooltip', '--z-topbar',
    '--nav-switch-r', '--r-action-end', '--sh-action', '--tog-bar',
    '--notch', '--notch-start', '--notch-end', '--notch-top', '--notch-foot', '--notch-top-start', '--notch-top-end', '--more-below', '--more-above',
    '--topbar-pick-r', '--list-bar-gap', '--list-bar-inset', '--list-bar-pad', '--list-fade', '--cards-bar-inset', '--cards-bar-pad', '--cards-inset', '--form-overflow',
    '--column-head-h', '--sign-line', '--sign-text-size', '--sign-text-gap', '--sign-row-size', '--sign-row-gap', '--item-title-basis',
    '--list-row-h', '--list-part-gap', '--list-reading-width', '--list-progress-h',
  ],
} as const;

/** The class of a token, or undefined for a name tokens.css does not define. */
export const classOf = (name: string): TokenClass | undefined =>
  Object.values(DERIVED).some((l: readonly string[]) => l.includes(name))
    ? 'derived'
    : Object.values(FOLLOWS).some((l: readonly string[]) => l.includes(name))
      ? 'follows'
      : Object.values(KEPT).some((l: readonly string[]) => l.includes(name))
        ? 'kept'
        : undefined;
