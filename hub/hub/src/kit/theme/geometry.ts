// Where things are and how big they are: the tokens.css lengths the shell and the kit layouts size and place boxes with,
// split in two. A theme made from seeds may set the SEED class (line weight, the density paddings and gaps, the type
// sizes: they only go up from Hoody's; and the card corner, a look's shape); it never sets a KEPT token, so under it
// every shell box keeps Hoody's size and place. The split is checked against the stylesheets (geometry.test.ts): a
// token the shell or a layout starts to size with is unclassed until it is put in one class. Pure data, no imports.

/** Tokens a made theme may derive from its seeds (the page gutter is not one: the top bar and the pages' container
 *  rules are drawn against it). The card corner (--r-card) and a control's corner (--r-1) are a look's shape (a look
 *  sets them): what is placed by them, the FAQ's forced-colours start bar that stops above a round corner, follows them
 *  in every look. */
export const SEED_GEOMETRY: readonly RegExp[] = [/^--bw$/, /^--bw-2$/, /^--pad-(?!page$)/, /^--gap-/, /^--fs-/, /^--form-pad$/, /^--r-card$/, /^--r-1$/];

/** Tokens a made theme never sets: the shell's frame, the layouts' widths and heights, the control and target sizes,
 *  the spacing scale, the line boxes, and the start bar's width (a current-row cue the kit owns). */
export const KEPT_GEOMETRY: readonly string[] = [
  // The shell's frame.
  '--topbar-h', '--topbar-zone-inset', '--topbar-zone-pad', '--sidebar-w', '--sidebar-w-collapsed', '--rail-w', '--rail-gap', '--rail-lead', '--rail-pad',
  '--topbar-account-pad-end', '--topbar-split-inset', '--nav-bar-inset', '--topbar-phone',
  '--bottom-nav-h', '--safe-bottom', '--content-max', '--content-max-centered', '--content-gutter-small', '--content-subtitle-max', '--savebar-h', '--toolbar-h', '--xs-press-out', '--pad-page',
  // Layout widths and heights.
  '--auth-card-w', '--card-head-h', '--card-level-head', '--card-level-row', '--card-level-rows', '--detail-head-h', '--detail-min', '--dialog-w', '--drawer-head-h', '--drawer-sm', '--drawer-md', '--drawer-lg', '--drawer-foot-h',
  '--flow-aside-w', '--flow-block-max', '--form-max', '--head-row-h', '--pane-grip-h', '--pane-grip-w', '--pane-list-min', '--pane-strip-row','--popover-w', '--popover-w-lg', '--popover-w-sm',
  '--section-bar-w', '--section-rail-w', '--section-row-h', '--stepper-w', '--summary-w', '--surface-inset', '--wizard-body-max', '--wizard-foot-h',
  '--ticket-owner-edge', '--cards-bleed', '--form-cards-gap', '--head-art', '--head-art-phone', '--action-cut', '--column-head-h', '--item-title-basis', '--toolbar-pad-y',
  // The sign of a state in a row (its size and the gap to the name beside it), and the small button.
  '--sign-row-size', '--sign-row-gap', '--btn-h-sm',
  // Controls, rows and targets.
  '--btn-cut', '--btn-gap', '--btn-h', '--ctl-h', '--ctl-h-compact', '--ctl-h-md', '--ctl-h-sm', '--ctl-h-xs', '--fab-h', '--field-pad-x', '--hit-narrow', '--icon-md', '--icon-sm',
  '--pop-row-h', '--row-h', '--table-row-h', '--tabs-h','--tag-h', '--touch-gap', '--touch-min', '--tb-ctl-h', '--group-control-h',
  // The spacing scale and the line boxes.
  '--sp-0', '--sp-half', '--sp-1', '--sp-2', '--sp-3', '--sp-4', '--sp-5', '--sp-6', '--sp-7', '--sp-8', '--sp-9', '--sp-10',
  '--lh-box-body', '--lh-box-heading', '--lh-box-small', '--label-pad',
  // The start bar of a current row or a notice.
  '--bw-notice',
  // The step of a stepped corner.
  '--notch',
];

/** Whether a made theme may set a token. */
export const seedMaySet = (name: string): boolean => SEED_GEOMETRY.some((re) => re.test(name)) && !KEPT_GEOMETRY.includes(name);

/** The declarations that size or place a box (their var() reads are geometry). */
export const GEOMETRY_PROP =
  /^(?:(?:min-|max-)?(?:width|height|inline-size|block-size)|inset(?:-.*)?|top|bottom|left|right|margin(?:-.*)?|padding(?:-.*)?|gap|row-gap|column-gap|grid(?:-.*)?|flex|flex-basis|translate|transform|scroll-padding(?:-.*)?|scroll-margin(?:-.*)?)$/;
