// Table S: the slot type of each kit component prop that takes caller content, and what each type admits.
// Plain data: the anatomy detector (hub/scripts/lint/anatomy.cjs loadRegistry) evaluates this file without imports, and
// a layout test pins it. It equals the detector's DEFAULT_REGISTRY, plus the strict anatomy's own
// entries: AnatomySection `notices`, and ActionBar as an `actions` content; plus the list-detail pane
// header: DetailHeader `title`, `status` and `meta` are header text, `actions` are header
// actions: the text and actions lists without the pieces a pane header cannot hold (AddressRow renders an <li>, Fab is a
// fixed-position portal).
// The page banner above both panes: ListDetailPage and DetailPage `banner` hold page-level notices.
// PlanCard's slots: its text beside the name and under the price, a retention Band, the one action or its quiet line.
// PlanGrid's switch row: a field each (the switch, its note or server choice, the billing term).
// A RailPane's `handle` takes the one kit PaneSeparator.
// The kit Composer's Talk slots: each takes exactly its one kit voice part.
// The list-detail panes: ListDetailPage `list` and `detail` take `pane` content, the `body` parts
// plus the states a pane shows and the pane's own header, body and footer; its `detailFooter` takes the one kit DetailFooter,
// as a DetailPage's `footer` does (the actions that stay in reach under the body: kit/layouts/Layouts.tsx DetailPage).
// The overlay and banner props: a Dialog, ConfirmDialog or DangerConfirm `body` is the consequence in one
// or two sentences (inline text) and `titleMark` the computer's colour mark beside the title (mark: aria-hidden, no text of its own, so a ComputerMark only); Dialog
// `outcomeDetail` and OutcomeBanner `body` are inline text on the outcome's line (a span; the component draws its own
// ErrorDetails from `error`); a Drawer's `subtitle` is its one line of inline text (a <p>). Inline text is the text list
// without the pieces that render block markup: AddressRow (an <li>), ErrorDetails (a disclosure) and IpInfo (a <dl>); `actions`/`primary`/`secondary` its buttons,
// `outcome` the kit Outcome line and `footer` a free-form footer: a FormFooter, DrawerCancel, Outcome or the footer buttons.
// The menu trigger and the tab strip's controls: an ActionMenu `trigger` is the one kit button that opens
// it (Menu.tsx: a Button, or an IconButton like the default ⋯); Tabs `before` and `after` each hold
// one control on the strip's own row, outside the scroll, and Tabs `end` a small action or a count at the bar's end.
// The pick cards: a PickCard is one press, so nothing in it may be pressable. Its `mark` is
// the lg Monogram (card-mark), its `end` its words or a kind word (card-tag: text or a StatusPill), and its `line`, `note` and `meta` are
// card text: plain text plus the text pieces that can draw no control (no Tag, links, copy chips, tips or disclosures). A CardGrid's
// `renderCard` gives one PickCard per item and its `empty` the kit's empty states.
// A wizard's footer: WizardPage `footer` takes the one kit WizardFooter, whose `primary` and
// `secondary` are its buttons (its `back` is a handler and a flag, never content). The detector default holds the same rows.
// A WizardPage `aside` (the flow variant's side card) holds the summary's place: a side-card slot, the summary parts plus
// one AnatomySection, which draws the card itself (the flow aside has no frame of its own, unlike `summary`).
// A TextField's `prefix` and `suffix` are field affixes: words, a mark or status, or one compact control inside the border.
// A page header's actions (PageHeader `actions`, page-actions) take the actions list plus the one HeaderReadout, the figure
// plate that stands before the primary; a HeaderReadout's `value` and `note` are inline text.

export const SLOTS = {
  DataTable: {
    empty: 'empty',
    bulkActions: 'actions',
    rowActions: 'actions',
    toolbarEnd: 'toolbar',
    markAll: 'mark-all',
    toolbarNote: 'toolbar-note',
    renderExpanded: 'expanded',
    cardRender: 'card',
    cell: 'cell',
  },
  /** A message list's row (kit/data/MessageRows.tsx): its title, the short words after it, its second line and its time. */
  MessageRowBody: { title: 'text', marks: 'text', line: 'text', when: 'text' },
  // Its second line in the narrow list: the part that is never cut (a sender's address, a ticket's status).
  MessageLineFit: { keeps: 'text' },
  // actions: what stands at the row's end, a state with no control here included.
  // info: words behind the "?" after the label, or a help with a small window of its own.
  SettingRow: { label: 'text', help: 'text', info: 'row-help', actions: 'row-end', children: 'field' },
  SettingSwitch: { label: 'text', help: 'text', info: 'row-help', actions: 'actions' },
  // lead: a label pill in the icon's place; end: controls before the close (the shell's announcement bars).
  Band: { children: 'text', actions: 'actions', attach: 'attached', lead: 'text', end: 'actions' },
  // end: the controls at the end of a chat's activity line (Stop, Open Tasks).
  // mark: the picture of who is at work, in the loader's place. more: what opens the tasks at work, right after the words.
  ActivityLine: { mark: 'line-mark', more: 'line-more', end: 'actions' },
  /** A toolbar's start (kit/layouts/PageHeader.tsx Toolbar): a control of the list under it, as at a table's toolbar end. */
  Toolbar: { start: 'toolbar' },
  OutcomeBanner: { children: 'text', body: 'inline-text', actions: 'actions' },
  // picture: a drawing in the icon tile's place.
  EmptyState: { body: 'text', action: 'actions', secondary: 'actions', hint: 'text', picture: 'picture' },
  // "This computer is too old for this" (kit/states/RestartComputer.tsx): a page's frame, and the words with the restart behind them.
  RestartFrame: { body: 'text', secondary: 'actions' },
  RestartLine: { children: 'text' },
  // The kit Outcome's own words after its verdict, on the same line.
  Outcome: { detail: 'inline-text' },
  FreePlanAvailability: { action: 'actions' },
  IntroPanel: { actions: 'intro-actions', hide: 'actions', calloutAction: 'intro-actions' },
  ErrorState: { body: 'text', action: 'actions', secondary: 'actions' },
  // A panel frame keeps its navigation, actions and save status in separate regions.
  PanelFrame: { actions: 'actions', tabs: 'panel-tabs', footer: 'panel-status' },
  PageHeader: { actions: 'page-actions' },
  HeaderReadout: { value: 'inline-text', note: 'inline-text' },
  FirstUseState: { body: 'text', action: 'actions', learn: 'text', hint: 'text', picture: 'picture' },
  NoAccessState: { body: 'text', action: 'actions' },
  // limitOffer: the way on under a turn that met its model's limit.
  SessionView: { empty: 'empty', limitOffer: 'limit-offer' },
  RailPane: { head: 'actions', nav: 'surface', foot: 'surface', handle: 'handle' },
  RailFoot: { action: 'surface', end: 'actions' },
  DetailPage: { banner: 'notices', notice: 'notices', footer: 'detail-footer' },
  /** A dashboard's bands above its cards (kit/layouts/Layouts.tsx DashboardPage `notice`): page-level notices. */
  DashboardPage: { notice: 'notices' },
  /** A table page's band above the table (kit/layouts/Layouts.tsx TablePage `notice`): page-level notices; `stats`: the strip of figures over the table. */
  TablePage: { notice: 'notices', stats: 'summary' },
  ListDetailPage: { banner: 'notices', list: 'pane', detail: 'pane', detailFooter: 'detail-footer' },
  // a DetailFooter's start-edge action (Pause): an action, as the buttons after it; its `body` the footer's own full-width
  // lines above the actions (a reply box: its status line, banners and field), never an action of its own
  DetailFooter: { start: 'actions', body: 'detail-footer-body' },
  PlanCard: { chip: 'text', lead: 'text', marks: 'text', footnote: 'notices', note: 'text', action: 'actions', actionNote: 'text' },
  /** PlanGrid's switch row: the switch, a quiet note or one small control after it, and the end part (a term control or a line). */
  PlanGrid: { bar: 'field', barNote: 'field', barEnd: 'field', notice: 'notices' },
  SettingsPage: { summary: 'summary', notice: 'notices' },
  WizardPage: { summary: 'summary', aside: 'side-card', notice: 'notices', footer: 'wizard-footer' },
  WizardFooter: { primary: 'actions', secondary: 'actions' },
  /** A ticket's stub (CutFrame `footer`): its action (Copy link), or a Row holding one with its tip (Create). */
  CutFrame: { footer: 'ticket-footer' },
  ConversationView: {
    activityExtra: 'text',
    actions: 'actions',
    empty: 'empty',
    top: 'notices',
    pane: 'surface',
    composer: 'surface',
    session: 'conv-session',
    usage: 'conv-usage',
    reviews: 'conv-reviews',
    limitOffer: 'limit-offer',
  },
  /** SessionTab's `extra`: the host's own sections of the chat's settings, drawn in the tab after its own. */
  SessionTab: { extra: 'pane' },
  Sheet: { info: 'body' },
  Dialog: { titleMark: 'mark', body: 'inline-text', outcomeDetail: 'inline-text', outcomeNote: 'inline-text', outcomeActions: 'actions', footer: 'actions' },
  ConfirmDialog: { titleMark: 'mark', body: 'inline-text', outcomeDetail: 'inline-text', outcomeNote: 'inline-text', outcomeActions: 'actions' },
  DangerConfirm: { titleMark: 'mark', body: 'inline-text' },
  /** A confirm that names its effects (kit/agent/ConfirmEffect.tsx): the line under them, a sentence or a command as written. */
  ConfirmEffect: { note: 'inline-text' },
  Drawer: { subtitle: 'inline-text', actions: 'actions', primary: 'actions', secondary: 'actions', outcome: 'outcome', footer: 'footer', reason: 'foot-reason', primaryOnPhone: 'actions' },
  /** A section's `info`: a sentence behind the title's "?", or the one shared help with its own window. */
  AnatomySection: { notices: 'notices', info: 'title-help' },
  SubSection: { info: 'title-help' },
  /** A picker's `help` beside its label: a help with its own "?", no words (they would stand there open); its child is the picker. */
  PickField: { help: 'field-help', children: 'picked' },
  /** What a list ends with when a new one can be made from it. */
  PickerPanel: { renderCreate: 'list-create' },
  DetailHeader: { title: 'header-text', status: 'header-text', meta: 'header-text', actions: 'header-actions', tools: 'header-actions' },
  Composer: { mic: 'voice-mic', talk: 'voice-bar', captions: 'voice-captions' },
  ActionMenu: { trigger: 'menu-trigger' },
  /** The actions after "Copy link" (Start again, Cancel sign-in). */
  OutLink: { more: 'actions' },
  /** A CodeEditor's own toolbar (kit/forms/CodeEditor.tsx): the page's controls after Find and the caret line. */
  CodeEditor: { tools: 'actions' },
  Tabs: { before: 'tabs-control', after: 'tabs-control', end: 'tabs-end' },
  /** A cell's stacked lines (kit/data/cells). Its children slot type is the slot it stands in, so in a
   *  DataTable cell the detector checks each child as cell content (anatomy.cjs slotProblems: a part passes its slot on). */
  CellLines: { children: 'cell' },
  /** A cell's leading mark in a fixed gutter, its text, and what follows it (kit/data/cells MarkCell): each is cell
   *  content (an icon or a status mark, then words), checked as the cell it stands in. */
  MarkCell: { mark: 'cell', children: 'cell', after: 'cell' },
  /** A row that reads from the top (kit/data/StateRow): its name, its state and its facts are words, and its own lines are
   *  cell content, checked as the cell it stands in. */
  StateRow: { name: 'cell', state: 'inline-text', facts: 'text', children: 'cell' },
  /** A tile known by its picture (kit/data/PictureTiles): its name is cell content (words, a link or a press). */
  PictureTile: { name: 'cell' },
  // Track's step and Verdict: a step's tags, result and why sentence are inline text; the plate's
  // next line is inline text, its slot (the thing itself) and facts are body parts.
  TrackStep: { tags: 'inline-text', result: 'inline-text', why: 'inline-text' },
  Verdict: { next: 'inline-text', slot: 'body', facts: 'body' },
  FeaturePlate: { identity: 'plate-identity', tools: 'plate-tools', footer: 'plate-footer' },
  /** A Widget's head actions: the buttons at the end of its title row. */
  Widget: { actions: 'actions' },
  PickCard: { mark: 'card-mark', end: 'card-tag', line: 'card-text', note: 'card-text', meta: 'card-text' },
  CardGrid: { renderCard: 'pick-card', empty: 'empty' },
  /** A HoverCard's card, and in it the thing's own picture and its state (kit/overlays/HoverCard.tsx). */
  HoverCard: { card: 'hover-card' },
  HoverCardBody: { status: 'card-tag', sign: 'hover-card-sign' },
  /** What sits inside a TextField's border, before and after the typed text. */
  TextField: { prefix: 'field-affix', suffix: 'field-affix' },
};

export const SLOT_TYPES = {
  /** A feature summary takes its controls beside the heading and supporting readings below. */
  'plate-identity': ['PlateSentence', 'Row', 'Stack'],
  'plate-tools': ['ActionBar', 'Button', 'Row'],
  'plate-footer': ['Facts', 'Row', 'RowNote', 'Stack'],
  /** An IntroPanel's first actions: a button or a link button, or a Handoff around one (a web-only page's link). */
  'intro-actions': ['Button', 'LinkButton', 'Handoff'],
  'panel-tabs': ['Tabs'],
  'panel-status': ['StatusLine'],
  outcome: ['Outcome'],
  /** A WizardPage's footer row: the kit WizardFooter, which lays out Back, the secondary and the primary (Layouts.tsx). */
  'wizard-footer': ['WizardFooter'],
  /** A list-detail pane's sticky footer (ListDetailPage `detailFooter`) or a DetailPage's (`footer`): the one kit DetailFooter, which holds the buttons. */
  'detail-footer': ['DetailFooter'],
  /** A DetailFooter's `body`: whole lines above its actions. The notices about what the footer does (a reply that may have
   *  gone through, a refusal), the one status line, and the fields the actions act on; no button (the actions are the
   *  footer's children, at its end). */
  'detail-footer-body': [
    'Band',
    'OutcomeBanner',
    'Outcome',
    'HeldBand',
    'PauseBand',
    'StatusLine',
    'TextField',
    'ScheduleField',
    'SearchField',
    'Switch',
    'Checkbox',
    'CheckboxGroup',
    'NumberField',
    'Select',
    'Combobox',
    'EntityPicker',
    'RadioGroup',
    'SecretField',
    'SecretInput',
    'SegmentedControl',
  ],
  /** A ticket's stub (CutFrame footer): one action, or a Row holding the action and its InfoTip. */
  'ticket-footer': ['CopyButton', 'Button', 'Row'],
  /** What that Row holds (the anatomy lint checks a Row in a ticket-footer slot as this type): the action and its InfoTip. */
  'ticket-footer-row': ['CopyButton', 'Button', 'InfoTip'],
  /** The colour mark beside a dialog title: aria-hidden, no text of its own (Dialog.tsx), so not a Monogram (its initials)
   *  or an Icon (a label makes it an image). */
  mark: ['ComputerMark'],
  /** Who is at work on a chat's activity line: a Bot's own picture (decoration: the words carry the meaning). */
  'line-mark': ['BotMark'],
  /** An empty place's picture: one of the Hub's own drawings (decoration: the title says the same). */
  picture: ['Drawing', 'ShellPicture'],
  /** Right after that line's words: a Row with the one button that opens the Bot's tasks at work ("2 tasks"). */
  'line-more': ['Row'],
  /** Why a drawer's primary waits: `inline-text`, or the one line that leads to what is missing. */
  'foot-reason': [
    'IdChip',
    'Ids',
    'Code',
    'CodeLine',
    'StatusPill',
    'Tag',
    'Monogram',
    'ComputerMark',
    'Icon',
    'Link',
    'Kbd',
    'Shortcut',
    'AddressText',
    'Spinner',
    'When',
    'Meter',
    'ProgressCell',
    'UnknownCell',
    'Sparkline',
    'FaqLink',
    'ChatNames',
    'SignText',
    'ComputerLink',
    'RestartLine',
    'ReasonLine',
  ],
  /** A RailPane's resize handle, lying over its end edge: the kit's one pane handle. */
  handle: ['PaneSeparator'],
  /** A chat's way on when its model's limit is reached: the kit's one offer (kit/agent/ForkMenu.tsx), which SessionView draws
   *  under the turn and ConversationView hands to it. */
  'limit-offer': ['ContinueOnHoody'],
  /** A plan's sign-in, or a provider's own sign-in or key: in a page, the button that opens its window. */
  'row-setup': ['PlanSignIn', 'PlanWindow', 'RowSetup', 'RowWindow'],
  /** `text` without the pieces that render block markup: AddressRow (an <li>), ErrorDetails (a disclosure), IpInfo (a <dl>). */
  'inline-text': [
    'IdChip',
    'Ids',
    'Code',
    'CodeLine',
    'StatusPill',
    'Tag',
    'Monogram',
    'ComputerMark',
    'Icon',
    'Link',
    'Kbd',
    'Shortcut',
    'AddressText',
    'Spinner',
    'When',
    'Meter',
    'ProgressCell',
    'UnknownCell',
    'Sparkline',
    'FaqLink',
    'ChatNames',
    'SignText',
    'ComputerLink',
    'RestartLine',
  ],
  footer: ['FormFooter', 'DrawerCancel', 'Outcome', 'Button', 'TextButton', 'LinkButton', 'ReasonButton', 'ActionMenu', 'ActionBar'],
  text: [
    'IdChip',
    'Ids',
    'Code',
    'CodeLine',
    'StatusPill',
    'Tag',
    'Monogram',
    'ComputerMark',
    'Icon',
    'Link',
    'Kbd',
    'Shortcut',
    'AddressText',
    'AddressRow',
    'IpInfo',
    'Spinner',
    'When',
    'Meter',
    'ProgressCell',
    'UnknownCell',
    'Sparkline',
    'ErrorDetails',
    'FaqLink',
    'ChatNames',
    'SignText',
    'ComputerLink',
    'RestartLine',
  ],
  actions: [
    'FaqLink',
    'Button',
    'IconButton',
    'LinkButton',
    'TextButton',
    'ActionMenu',
    'ReasonButton',
    'ItemActions',
    'CopyButton',
    'Fab',
    'QrButton',
    'PageLinkTo',
    'FileButton',
    // The kit's "Use with your agent" button with its drawer: the action of the line on Domains and Email.
    'AgentHint',
    // The kit's Export button with its window: a chat's, a Bot's, a task's, and the picked rows of the chat list.
    'ChatExport',
    'ActionBar',
    'OutLink',
  ],
  /** The end of a settings row (SettingRow `actions`): the actions, the kit's Pause and Stop everything controls, or a state
   *  that has no control here ("Set per realm", "On"). Its own type, so the other `actions` slots never take a state. */
  'row-end': [
    'FaqLink',
    'Button',
    'IconButton',
    'LinkButton',
    'TextButton',
    'ActionMenu',
    'ReasonButton',
    'ItemActions',
    'CopyButton',
    'Fab',
    'QrButton',
    'PageLinkTo',
    'FileButton',
    'AgentHint',
    'ChatExport',
    'ActionBar',
    'OutLink',
    'StatusPill',
    'PauseControl',
    'StopAllButton',
  ],
  field: [
    'TextField',
    'ScheduleField',
    'SearchField',
    'Switch',
    'Checkbox',
    'CheckboxGroup',
    'NumberField',
    'Select',
    'Combobox',
    'EntityPicker',
    'RadioGroup',
    'SecretField',
    'SecretInput',
    'SegmentedControl',
    'ThinkLevelSelect',
    'IdChip',
    'Ids',
    'Code',
    'StatusPill',
    'Tag',
    'Icon',
    'Link',
    'AddressText',
    'AddressRow',
    'CopyField',
    'Button',
    'TextButton',
    'IconButton',
    'LinkButton',
    'ActionMenu',
    'ReasonButton',
  ],
  /** A Band's `attach`: the field it warns about (the `field` list), or a kit list whose rows it is about: PickerPanel
   *  and SettingGroup point their aria-describedby at the Band's sentence. Its own type so `field` slots never take a list. */
  attached: [
    'TextField',
    'ScheduleField',
    'SearchField',
    'Switch',
    'Checkbox',
    'CheckboxGroup',
    'NumberField',
    'Select',
    'Combobox',
    'EntityPicker',
    'RadioGroup',
    'SecretField',
    'SecretInput',
    'SegmentedControl',
    'ThinkLevelSelect',
    'IdChip',
    'Ids',
    'Code',
    'StatusPill',
    'Tag',
    'Icon',
    'Link',
    'AddressText',
    'AddressRow',
    'CopyField',
    'Button',
    'TextButton',
    'IconButton',
    'LinkButton',
    'ActionMenu',
    'ReasonButton',
    'PickerPanel',
    'SettingGroup',
    // an address list (its chips' warning: kit/forms/AddressListField.tsx) and a file button (a file it could not attach):
    // both take the Band's sentence as their aria-describedby
    'AddressListField',
    'FileButton',
  ],
  body: [
    'SubSection',
    'ItemList',
    'ComputerRows',
    'ProblemList',
    'TileGrid',
    'ChoiceCards',
    'DataTable',
    'SettingGroup',
    'Facts',
    'StaticTable',
    'ActionCards',
    'StatStrip',
    'Form',
    'CodeBlock',
    // StepList and Why: a step's how and its one closed explanation.
    'StepList',
    'Why',
    // Track and Verdict: a guided setup's steps and the panel's top plate.
    'Track',
    'Verdict',
    'Disclosure',
    'Visual',
    'Surface',
    'FilterChips',
    'Band',
    'OutcomeBanner',
    'Outcome',
  ],
  /** DataTable's toolbar end (toolbarEnd): the actions list plus SegmentedControl, the table's own view switch
   *  (composites pass where the kit declares them, narrow types, not the shared lists). */
  toolbar: ['FaqLink', 'Button', 'IconButton', 'LinkButton', 'TextButton', 'ActionMenu', 'ReasonButton', 'ItemActions', 'CopyButton', 'Fab', 'QrButton', 'PageLinkTo', 'FileButton', 'AgentHint', 'ChatExport', 'ActionBar', 'OutLink', 'SegmentedControl'],
  /** DataTable's `markAll`: the one button of a message list with unread rows. */
  'mark-all': ['MarkAllRead'],
  /** One sentence of context under the toolbar, with an optional inline action. */
  'toolbar-note': ['IdChip', 'Ids', 'Code', 'CodeLine', 'StatusPill', 'Tag', 'Monogram', 'ComputerMark', 'Icon', 'Link', 'Kbd', 'Shortcut', 'AddressText', 'AddressRow', 'IpInfo', 'Spinner', 'When', 'Meter', 'ProgressCell', 'UnknownCell', 'Sparkline', 'ErrorDetails', 'FaqLink', 'ChatNames', 'SignText', 'ComputerLink', 'RestartLine', 'Row', 'RowNote', 'TextButton'],
  /** DataTable's card renderer (cardRender): body parts plus CutFrame, the card's own cut-to-fit frame. */
  card: ['SubSection', 'ItemList', 'ComputerRows', 'ProblemList', 'TileGrid', 'ChoiceCards', 'DataTable', 'SettingGroup', 'Facts', 'StaticTable', 'ActionCards', 'StatStrip', 'Form', 'CodeBlock', 'StepList', 'Why', 'Track', 'Verdict', 'Disclosure', 'Visual', 'Surface', 'FilterChips', 'Band', 'OutcomeBanner', 'Outcome', 'CutFrame'],
  /** DataTable's expanded row (renderExpanded): body parts plus AddressField, the row's full address. */
  expanded: ['SubSection', 'ItemList', 'ComputerRows', 'ProblemList', 'TileGrid', 'ChoiceCards', 'DataTable', 'SettingGroup', 'Facts', 'StaticTable', 'ActionCards', 'StatStrip', 'Form', 'CodeBlock', 'StepList', 'Why', 'Track', 'Verdict', 'Disclosure', 'Visual', 'Surface', 'FilterChips', 'Band', 'OutcomeBanner', 'Outcome', 'AddressField'],
  /** A DataTable column cell: text parts plus RowNote, the kit's muted sentence in a row's cell (Display.tsx), CellLines,
   *  the cell's parts stacked as lines (kit/data/cells), MarkCell, a leading mark before the cell's words (kit/data/cells), ProviderMark, a provider's mark before its name (an AI account's
   *  row), and ScaleBar, a plan's place beside the others (a plans table's AI row), and a computer's letter and state (kit/data/ComputerRow), and SpeedBars, the
   *  speed marks right after a model's name (kit/widgets/SpeedBars), and StateRow, a whole row of a list (kit/data/StateRow),
   *  and FoldCommand, a command on one line that opens in place (kit/chat/run/FoldCommand). */
  cell: ['IdChip', 'Ids', 'Code', 'CodeLine', 'StatusPill', 'Tag', 'Monogram', 'ComputerMark', 'Icon', 'Link', 'Kbd', 'Shortcut', 'AddressText', 'AddressRow', 'IpInfo', 'Spinner', 'When', 'Meter', 'ProgressCell', 'UnknownCell', 'Sparkline', 'ErrorDetails', 'FaqLink', 'ChatNames', 'SignText', 'ComputerLink', 'RestartLine', 'RowNote', 'CellLines', 'MarkCell', 'StateRow', 'IconMark', 'ProviderMark', 'ScaleBar', 'SrOnly', 'ComputerLetter', 'ComputerStatePill', 'UnreadMark', 'SpeedBars', 'FoldCommand'],
  /** ConversationView's usage and session panes: the conversation's own panels, nowhere else. */
  'conv-usage': ['UsageTab'],
  'conv-session': ['SessionView', 'SessionTab'],
  /** ConversationView's Reviews pane: the session's review reports. */
  'conv-reviews': ['ReviewReports'],
  /** Notice roots. ComputerReads: the kit's one notice of computer reads that failed above rows that still work. A pane with
   *  nothing to show draws it as its `readFailed` state (StateBody), never as pane content; GroupNotes (a list's notes about
   *  its computers, drawn in their groups) is not a notice root. */
  notices: ['Band', 'OutcomeBanner', 'Outcome', 'HeldBand', 'PauseBand', 'ComputerReads'],
  /** A list-detail pane: `body` plus the states a pane shows (empty, first use, no access, error, loading) and the pane's own header, body and footer. */
  pane: [
    'SubSection',
    'ItemList',
    'ComputerRows',
    'ProblemList',
    'TileGrid',
    'ChoiceCards',
    'DataTable',
    'SettingGroup',
    'Facts',
    'StaticTable',
    'ActionCards',
    'StatStrip',
    'Form',
    'CodeBlock',
    'StepList',
    'Why',
    'Track',
    'Verdict',
    'Disclosure',
    'Visual',
    'Surface',
    'FilterChips',
    'Band',
    'OutcomeBanner',
    'Outcome',
    'EmptyState',
    'FirstUseState',
    'NoAccessState',
    'ErrorState',
    'DetailHeader',
    'DetailBody',
    'DetailFooter',
    'DetailPage',
    'Skeleton',
    'AnatomySection',
  ],
  summary: [
    'Section',
    'SubSection',
    'Facts',
    'StatStrip',
    'ItemList',
    'ProblemList',
    'Link',
    'Disclosure',
    'Band',
    'OutcomeBanner',
    'Outcome',
  ],
  'side-card': [
    'Section',
    'SubSection',
    'Facts',
    'StatStrip',
    'ItemList',
    'ProblemList',
    'Link',
    'Disclosure',
    'Band',
    'OutcomeBanner',
    'Outcome',
    'AnatomySection',
  ],
  /** FreePlanAvailability draws an EmptyState itself: the one block of an account with no server. So does ShutOutState, for a place
   *  that the computers' access rules leave empty. */
  empty: ['EmptyState', 'FirstUseState', 'NoAccessState', 'FreePlanAvailability', 'ShutOutState'],
  /** `text` without AddressRow (it renders an <li>). */
  'header-text': [
    'IdChip',
    'Ids',
    'Code',
    'CodeLine',
    'StatusPill',
    'Tag',
    'Monogram',
    'ComputerMark',
    'Icon',
    'Link',
    'Kbd',
    'Shortcut',
    'AddressText',
    'IpInfo',
    'Spinner',
    'When',
    'Meter',
    'ProgressCell',
    'UnknownCell',
    'Sparkline',
    'ErrorDetails',
    'FaqLink',
    'ChatNames',
    'SignText',
    'ComputerLink',
    'RestartLine',
  ] as const,
  /** `actions` without Fab (a fixed-position portal, not an inline header action). */
  'header-actions': [
    'FaqLink',
    'Button',
    'IconButton',
    'LinkButton',
    'TextButton',
    'ActionMenu',
    'ReasonButton',
    'ItemActions',
    'CopyButton',
    'QrButton',
    'PageLinkTo',
    'FileButton',
    'AgentHint',
    'ChatExport',
    'ActionBar',
    'OutLink',
  ] as const,
  /** A page header's actions: `actions` plus the HeaderReadout figure plate before the primary. */
  'page-actions': [
    'FaqLink',
    'Button',
    'IconButton',
    'LinkButton',
    'TextButton',
    'ActionMenu',
    'ReasonButton',
    'ItemActions',
    'CopyButton',
    'Fab',
    'QrButton',
    'PageLinkTo',
    'FileButton',
    'AgentHint',
    'ChatExport',
    'ActionBar',
    'OutLink',
    'HeaderReadout',
  ] as const,
  /** The Composer's Talk entry beside Send. */
  'voice-mic': ['MicButton'] as const,
  /** The Talk bar that takes the Composer's action row while Talk is on. */
  'voice-bar': ['TalkBar'] as const,
  /** Live captions above the Composer's box. */
  'voice-captions': ['CaptionStrip'] as const,
  /** An ActionMenu's own trigger: the one kit button that opens it. */
  'menu-trigger': ['Button', 'IconButton'] as const,
  /** One control on a tab strip's row before or after the tabs: a menu of them, or a button (New tab). */
  'tabs-control': ['ActionMenu', 'Button', 'IconButton', 'TextButton', 'LinkButton', 'ReasonButton'] as const,
  /** A PickCard's mark: the letter mark only (aria-hidden; the title names the thing). */
  'card-mark': ['Monogram', 'ComputerLetter'] as const,
  /** A PickCard's end: its words ("Web page", "Opens Programs"; plain text is allowed, anatomy.cjs TEXT_SLOT_TYPES) or a kind
   *  word as a StatusPill (a Tag can carry a remove button or a tip: not here). */
  'card-tag': ['StatusPill', 'ComputerStatePill'] as const,
  /** A PickCard's line, note and mono line: plain text plus the text pieces that can draw no control (no Tag, Link,
   *  AddressText, IdChip or anything with a button, tip or link). */
  'card-text': ['StatusPill', 'Monogram', 'ComputerMark', 'Icon', 'Kbd', 'Spinner'] as const,
  /** Beside a section's title: words (they open behind the "?"; anatomy.cjs TEXT_SLOT_TYPES), or the realm help. */
  'title-help': ['RealmHelp'] as const,
  /** After a settings row's label: words behind the "?" as above, a help of the kit, or the page's own in a Popover (Hoody AI's). */
  'row-help': ['RealmHelp', 'ProjectHelp', 'Popover'] as const,
  /** Beside a picker's label: a help of the kit. */
  'field-help': ['RealmHelp', 'ProjectHelp'] as const,
  /** What a PickField names: one picker of the kit. */
  picked: ['Pick', 'PickerPanel', 'PickTiles', 'PlainPick', 'ComputerPick', 'ComputersPick', 'RealmPick', 'ServerPick', 'FolderPick', 'BotPick', 'DomainPick', 'MailboxPick', 'PlacePick', 'ProgramPick', 'ProjectPick',
    'ModelPick', 'DatePick', 'DateTimePick', 'TimePick', 'ZonePick', 'ColorPick', 'FilterChips', 'SegmentedControl'] as const,
  /** A list's last line: the way to a new one, and the realm help. */
  'list-create': ['Row', 'Button', 'RealmHelp'] as const,
  /** What that Row holds (anatomy.cjs ROW_SLOT). */
  'list-create-row': ['Button', 'RealmHelp'] as const,
  /** A CardGrid's card: one PickCard. */
  'pick-card': ['PickCard'] as const,
  /** What a HoverCard opens: its one body, or the one about a figure (it takes plain data alone). */
  'hover-card': ['HoverCardBody', 'HoverFigure'] as const,
  /** The picture in its head: a Bot's face, a computer's mark or a plain icon (the title names the thing). */
  'hover-card-sign': ['Face', 'ComputerMark', 'Icon'] as const,
  /** Inside a field's border: words ("https://", a unit; plain text is allowed, anatomy.cjs TEXT_SLOT_TYPES), a small mark
   *  or status, or a compact control (an IconButton such as "Suggest another", a History menu). A button with words is the
   *  field's `action`, drawn after the box, never an affix. */
  'field-affix': ['IconButton', 'ActionMenu', 'StatusPill', 'Tag', 'Icon', 'Spinner', 'Kbd'] as const,
  /** The strip's end: a control as above, or a small count or status. */
  'tabs-end': ['ActionMenu', 'Button', 'IconButton', 'TextButton', 'LinkButton', 'ReasonButton', 'StatusPill', 'Tag', 'Spinner'] as const,
};

/** Kit parts that render in a portal, outside the slot they are written in, whose own code does not show it (AskAgentDrawer
 * renders the drawer its useAskAgent hook built). Beside its trigger in the same fragment such a part is not slot content;
 * alone, or used directly in a slot, it is judged like any part. */
export const PORTALS = ['AskAgentDrawer'] as const;
