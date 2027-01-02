// The registry files (Table R and S) hold what the detector's built-in DEFAULT_REGISTRY holds, plus only the
// strict anatomy's own entries, the DetailHeader slots, the page banner slots and
// PlanCard's, the Composer's Talk slots, the list-detail panes, a DetailPage's footer (and its DetailFooter's body) and the overlay
// and banner props, a settings row's end, the menu trigger and the tab strip's controls, the page header's actions and the HeaderReadout's text: once they exist the detector reads them instead, so any other difference would change the
// layout test's count. They stay plain data the detector can evaluate without imports.
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SLOT_TYPES } from './slots';

interface Registry {
  slots: Record<string, Record<string, string>>;
  slotTypes: Record<string, string[]>;
  renderers: unknown[];
  exceptions?: unknown[];
  portals?: string[];
}
const A = createRequire(import.meta.url)('../../../../scripts/lint/anatomy.cjs') as {
  DEFAULT_REGISTRY: Registry;
  loadRegistry(dir?: string): Registry;
  scan(files: Record<string, string>, opts: { registry: Registry }): { hits: { rule: string; file: string; msg: string }[] };
};

/** A page and a minimal kit, scanned with this directory's registry: the layout.slot messages of the page. */
function slotHits(page: string): string[] {
  const kit: Record<string, string> = {
    'kit/index.ts': "export * from './layouts/ListDetailPage';\nexport * from './misc/Misc';",
    'kit/layouts/ListDetailPage.tsx': [
      'export function DetailHeader(p: any) { return <header>{p.title}{p.status}{p.meta}{p.actions}{p.tools}</header>; }',
      'export function ListDetailPage(p: any) { return <div>{p.toolbar}{p.list}{p.detail}</div>; }',
      'export function DetailBody(p: any) { return <div>{p.children}</div>; }',
      'export function DetailFooter(p: any) { return <footer>{p.body}{p.children}</footer>; }',
      'export function StatusLine(p: any) { return <p role="status">{p.children}</p>; }',
    ].join('\n'),
    'kit/misc/Misc.tsx': [
      'export function IdChip(p: any) { return <span />; }',
      'export function AddressRow(p: any) { return <li />; }',
      'export function Button(p: any) { return <button />; }',
      'export function Fab(p: any) { return <button />; }',
      'export function Composer(p: any) { return <div>{p.mic}{p.talk}{p.captions}</div>; }',
      'export function MicButton(p: any) { return <button />; }',
      'export function TalkBar(p: any) { return <div />; }',
      'export function CaptionStrip(p: any) { return <div />; }',
      'export function ItemList(p: any) { return <ul />; }',
      'export function EmptyState(p: any) { return <div />; }',
      'export function Skeleton(p: any) { return <div />; }',
      'export function Dialog(p: any) { return <div>{p.titleMark}{p.body}{p.outcomeDetail}{p.outcomeNote}{p.outcomeActions}</div>; }',
      'export function ConfirmDialog(p: any) { return <div>{p.titleMark}{p.body}{p.outcomeDetail}{p.outcomeNote}{p.outcomeActions}</div>; }',
      'export function DangerConfirm(p: any) { return <div>{p.titleMark}{p.body}</div>; }',
      'export function OutcomeBanner(p: any) { return <div>{p.body}</div>; }',
      'export function Outcome(p: any) { return <p />; }',
      'export function Drawer(p: any) { return <div>{p.subtitle}{p.actions}{p.primary}{p.secondary}{p.outcome}{p.footer}</div>; }',
      'export function DrawerCancel(p: any) { return <button />; }',
      'export function FormFooter(p: any) { return <footer />; }',
      'export function TextButton(p: any) { return <button />; }',
      'export function ComputerMark(p: any) { return <span />; }',
      'export function ErrorDetails(p: any) { return <div />; }',
      'export function IpInfo(p: any) { return <dl />; }',
      'export function Icon(p: any) { return <svg />; }',
      'export function IconMark() { return <span />; }',
      'export function DetailPage(p: any) { return <div>{p.banner}{p.notice}{p.children}{p.footer}</div>; }',
      'export function Monogram(p: any) { return <span />; }',
      'export function RailPane(p: any) { return <nav>{p.head}{p.nav}{p.foot}{p.handle}</nav>; }',
      'export function PaneSeparator(p: any) { return <div role="separator" />; }',
      'export function ActionMenu(p: any) { return <div>{p.trigger}</div>; }',
      'export function Tabs(p: any) { return <div>{p.before}{p.after}{p.end}</div>; }',
      'export function IconButton(p: any) { return <button />; }',
      'export function StatusPill(p: any) { return <span />; }',
      'export function CellLines(p: any) { return <span>{p.children}</span>; }',
      'export function DataTable(p: any) { return <table />; }',
      'export function RowNote(p: any) { return <span />; }',
      'export function Tag(p: any) { return <span />; }',
      'export function PickCard(p: any) { return <button>{p.end}{p.line}</button>; }',
      'export function TextField(p: any) { return <label>{p.prefix}<input />{p.suffix}</label>; }',
      'export function CutFrame(p: any) { return <div>{p.children}{p.footer}</div>; }',
      'export function CopyButton(p: any) { return <button />; }',
      'export function Row(p: any) { return <div>{p.children}</div>; }',
      'export function InfoTip(p: any) { return <button />; }',
      'export function PageHeader(p: any) { return <header>{p.actions}</header>; }',
      'export function HeaderReadout(p: any) { return <div role="group">{p.value}{p.note}</div>; }',
      'export function Band(p: any) { return <div>{p.children}{p.actions}</div>; }',
      'export function ComputerReads(p: any) { return <div />; }',
      'export function GroupNotes(p: any) { return <div />; }',
      'export function SessionTab(p: any) { return <div>{p.extra}</div>; }',
      'export function SessionView(p: any) { return <div>{p.empty}{p.limitOffer}</div>; }',
      'export function ConversationView(p: any) { return <div>{p.limitOffer}</div>; }',
      'export function ContinueOnHoody(p: any) { return <div />; }',
      'export function SettingRow(p: any) { return <div>{p.label}{p.help}{p.children}{p.actions}</div>; }',
      'export function PauseControl(p: any) { return <span />; }',
      'export function StopAllButton(p: any) { return <button />; }',
      'export function ConfirmEffect(p: any) { return <div>{p.note}</div>; }',
      'export function softBreaks(text: string, dir?: string): any { return text; }',
    ].join('\n'),
  };
  const r = A.scan({ ...kit, 'pages/x/view.tsx': page }, { registry: A.loadRegistry(join(import.meta.dirname)) });
  return r.hits.filter((h) => h.rule === 'layout.slot' && h.file === 'pages/x/view.tsx').map((h) => h.msg);
}

describe('kit/layouts/anatomy registries', () => {
  it('equal the detector default plus AnatomySection notices, ActionBar as actions content, the DetailHeader slots, the banners, PlanCard, the Composer Talk slots, the list-detail panes, the overlay and banner props, the RailPane handle, the menu trigger, the tab strip controls, the pick cards and the Session tab extra pane', () => {
    const loaded = A.loadRegistry(join(import.meta.dirname));
    const base = structuredClone(A.DEFAULT_REGISTRY);
    expect(loaded.slots.DetailHeader).toEqual({ title: 'header-text', status: 'header-text', meta: 'header-text', actions: 'header-actions', tools: 'header-actions' });
    expect(loaded.slotTypes.actions).toEqual([...base.slotTypes.actions!, 'ActionBar', 'OutLink']);
    expect(loaded.slots.OutLink).toEqual({ more: 'actions' });
    expect(loaded.slots.PanelFrame).toEqual({ actions: 'actions', tabs: 'panel-tabs', footer: 'panel-status' });
    expect(loaded.slotTypes['panel-tabs']).toEqual(['Tabs']);
    expect(loaded.slotTypes['panel-status']).toEqual(['StatusLine']);
    expect(loaded.slots.PageHeader).toEqual({ actions: 'page-actions' });
    expect(loaded.slotTypes['page-actions']).toEqual([...loaded.slotTypes.actions!, 'HeaderReadout']);
    expect(loaded.slots.HeaderReadout).toEqual({ value: 'inline-text', note: 'inline-text' });
    expect(loaded.slots.ListDetailPage).toEqual({ banner: 'notices', list: 'pane', detail: 'pane', detailFooter: 'detail-footer' });
    expect(loaded.slotTypes['detail-footer']).toEqual(['DetailFooter']);
    expect(loaded.slots.DetailFooter).toEqual({ start: 'actions', body: 'detail-footer-body' });
    // The read-failure notice is a notice root; a list's notes (GroupNotes) are not. The footer keeps its own notice types.
    expect(loaded.slotTypes.notices).toEqual([...base.slotTypes.notices!, 'ComputerReads']);
    expect(loaded.slotTypes['detail-footer-body']).toEqual([...base.slotTypes.notices!, 'StatusLine', ...loaded.slotTypes.field!.slice(0, loaded.slotTypes.field!.indexOf('SegmentedControl') + 1)]);
    expect(loaded.slots.RailPane).toEqual({ head: 'actions', nav: 'surface', foot: 'surface', handle: 'handle' });
    expect(loaded.slotTypes.handle).toEqual(['PaneSeparator']);
    expect(loaded.slots.RailFoot).toEqual({ action: 'surface', end: 'actions' });
    expect(loaded.slotTypes.surface).toEqual(expect.arrayContaining(['RailNav', 'RailFoot', 'PauseControl']));
    expect(loaded.slots.PlanCard).toEqual({ chip: 'text', lead: 'text', marks: 'text', footnote: 'notices', note: 'text', action: 'actions', actionNote: 'text' });
    expect(loaded.slots.PlanGrid).toEqual({ bar: 'field', barNote: 'field', barEnd: 'field', notice: 'notices' });
    // a DetailPage's `footer` takes the one kit DetailFooter, as the list-detail pane's `detailFooter`
    expect(loaded.slots.DetailPage).toEqual({ banner: 'notices', ...base.slots.DetailPage, footer: 'detail-footer' });
    expect(loaded.slots.IntroPanel).toEqual({ ...base.slots.IntroPanel, calloutAction: 'intro-actions' });
    expect(loaded.slots.Composer).toEqual({ mic: 'voice-mic', talk: 'voice-bar', captions: 'voice-captions' });
    expect(loaded.slotTypes['voice-mic']).toEqual(['MicButton']);
    expect(loaded.slotTypes['voice-bar']).toEqual(['TalkBar']);
    expect(loaded.slotTypes['voice-captions']).toEqual(['CaptionStrip']);
    expect(loaded.slots.Dialog).toEqual({ titleMark: 'mark', body: 'inline-text', outcomeDetail: 'inline-text', outcomeNote: 'inline-text', outcomeActions: 'actions', footer: 'actions' });
    expect(loaded.slots.ConfirmDialog).toEqual({ titleMark: 'mark', body: 'inline-text', outcomeDetail: 'inline-text', outcomeNote: 'inline-text', outcomeActions: 'actions' });
    expect(loaded.slots.DangerConfirm).toEqual({ titleMark: 'mark', body: 'inline-text' });
    expect(loaded.slots.ConfirmEffect).toEqual({ note: 'inline-text' });
    // A settings row's end takes the actions, the Pause and Stop controls, or a state with no control here; SettingSwitch keeps the plain actions.
    expect(loaded.slots.SettingRow).toEqual({ ...base.slots.SettingRow, info: 'row-help', actions: 'row-end' });
    expect(loaded.slots.SettingSwitch).toEqual({ ...base.slots.SettingSwitch, info: 'row-help' });
    expect(loaded.slotTypes['row-help']).toEqual(['RealmHelp', 'ProjectHelp', 'Popover']);
    expect(loaded.slotTypes['row-end']).toEqual([...loaded.slotTypes.actions!, 'StatusPill', 'PauseControl', 'StopAllButton']);
    expect(loaded.slots.OutcomeBanner).toEqual({ ...base.slots.OutcomeBanner, body: 'inline-text' });
    // A Drawer's foot `reason` is words or the one line that leads to what is missing, `primaryOnPhone` the open step's primary the foot mirrors under 600 px.
    expect(loaded.slots.Drawer).toEqual({ subtitle: 'inline-text', actions: 'actions', primary: 'actions', secondary: 'actions', outcome: 'outcome', footer: 'footer', reason: 'foot-reason', primaryOnPhone: 'actions' });
    expect(loaded.slotTypes['foot-reason']).toEqual([...loaded.slotTypes['inline-text']!, 'ReasonLine']);
    // The Bot's picture and the opener of its tasks on a chat's activity line, and a toolbar's start control.
    expect(loaded.slots.ActivityLine).toEqual({ mark: 'line-mark', more: 'line-more', ...base.slots.ActivityLine });
    expect(loaded.slotTypes['line-mark']).toEqual(['BotMark']);
    expect(loaded.slotTypes['line-more']).toEqual(['Row']);
    expect(loaded.slots.Toolbar).toEqual({ start: 'toolbar' });    expect(loaded.slotTypes.outcome).toEqual(['Outcome']);
    // The offer of an account with no server: its one action, as an EmptyState's.
    expect(loaded.slots.FreePlanAvailability).toEqual({ action: 'actions' });
    // An empty place's picture is one of the Hub's own drawings, nothing else.
    expect(loaded.slots.EmptyState).toEqual({ ...base.slots.EmptyState, picture: 'picture' });
    expect(loaded.slots.FirstUseState).toEqual({ ...base.slots.FirstUseState, picture: 'picture' });
    expect(loaded.slotTypes.picture).toEqual(['Drawing', 'ShellPicture']);
    expect(loaded.slotTypes.mark).toEqual(['ComputerMark']);
    expect(loaded.slots.ActionMenu).toEqual({ trigger: 'menu-trigger' });
    expect(loaded.slots.Tabs).toEqual({ before: 'tabs-control', after: 'tabs-control', end: 'tabs-end' });
    expect(loaded.slotTypes['menu-trigger']).toEqual(['Button', 'IconButton']);
    expect(loaded.slotTypes['tabs-control']).toEqual(['ActionMenu', 'Button', 'IconButton', 'TextButton', 'LinkButton', 'ReasonButton']);
    expect(loaded.slotTypes['tabs-end']).toEqual([...loaded.slotTypes['tabs-control']!, 'StatusPill', 'Tag', 'Spinner']);
    expect(loaded.slotTypes['inline-text']).toEqual(loaded.slotTypes.text!.filter((c) => !['AddressRow', 'ErrorDetails', 'IpInfo'].includes(c)));
    expect(loaded.slotTypes.footer).toEqual(['FormFooter', 'DrawerCancel', 'Outcome', 'Button', 'TextButton', 'LinkButton', 'ReasonButton', 'ActionMenu', 'ActionBar']);
    // Narrow kit types for DataTable's and ConversationView's own composites, and the portal parts
    expect(loaded.slots.DataTable).toEqual({ ...base.slots.DataTable, toolbarEnd: 'toolbar', toolbarNote: 'toolbar-note', renderExpanded: 'expanded', cardRender: 'card', cell: 'cell' });
    expect(loaded.slots.ConversationView).toEqual({ ...base.slots.ConversationView, session: 'conv-session', usage: 'conv-usage', reviews: 'conv-reviews' });
    expect(loaded.slotTypes.toolbar).toEqual([...loaded.slotTypes.actions!, 'SegmentedControl']);
    expect(loaded.slotTypes['toolbar-note']).toEqual([...loaded.slotTypes.text!, 'Row', 'RowNote', 'TextButton']);
    expect(loaded.slotTypes.card).toEqual([...base.slotTypes.body!, 'CutFrame']);
    expect(loaded.slotTypes.expanded).toEqual([...base.slotTypes.body!, 'AddressField']);
    // The restart of a computer that is too old: the words of the frame and of the line, and the way beside the restart.
    expect(loaded.slots.RestartFrame).toEqual({ body: 'text', secondary: 'actions' });
    expect(loaded.slots.RestartLine).toEqual({ children: 'text' });
    expect(loaded.slots.Outcome).toEqual({ detail: 'inline-text' });
    // The text list is the detector default plus the kit's ComputerLink and RestartLine; a cell takes every text part, RowNote, CellLines,
    // MarkCell (a leading mark before the words), ProviderMark (an AI account's row names its provider after the provider's mark) and ScaleBar (a plan beside the others) and SrOnly (words only a screen reader gets, beside a row's mark).
    expect(loaded.slotTypes.text).toEqual([...base.slotTypes.text!, 'ComputerLink', 'RestartLine']);
    expect(loaded.slotTypes.empty).toEqual([...base.slotTypes.empty!, 'ShutOutState']);
    expect(loaded.slotTypes.cell).toEqual([...loaded.slotTypes.text!, 'RowNote', 'CellLines', 'MarkCell', 'StateRow', 'IconMark', 'ProviderMark', 'ScaleBar', 'SrOnly', 'ComputerLetter', 'ComputerStatePill', 'UnreadMark', 'SpeedBars', 'FoldCommand']);
    expect(loaded.slots.CellLines).toEqual({ children: 'cell' });
    expect(loaded.slots.MarkCell).toEqual({ mark: 'cell', children: 'cell', after: 'cell' });
    expect(loaded.slots.StateRow).toEqual({ name: 'cell', state: 'inline-text', facts: 'text', children: 'cell' });
    expect(loaded.slots.PictureTile).toEqual({ name: 'cell' });
    expect(loaded.slotTypes['conv-usage']).toEqual(['UsageTab']);
    expect(loaded.slotTypes['conv-reviews']).toEqual(['ReviewReports']);
    expect(loaded.slotTypes['conv-session']).toEqual(['SessionView', 'SessionTab']);
    // The way on under a turn that met its model's limit: the kit's one offer, in both views (the detector default holds the same).
    expect(loaded.slots.SessionView).toEqual({ empty: 'empty', limitOffer: 'limit-offer' });
    expect(loaded.slots.ConversationView!.limitOffer).toBe('limit-offer');
    expect(loaded.slotTypes['limit-offer']).toEqual(['ContinueOnHoody']);
    // What connects the chosen model, right under its field.
    expect(loaded.slotTypes['row-setup']).toEqual(['PlanSignIn', 'PlanWindow', 'RowSetup', 'RowWindow']);
    // The Session tab's `extra`: the host's own sections of the chat's settings, a list-detail pane's parts.
    expect(loaded.slots.SessionTab).toEqual({ extra: 'pane' });
    expect(loaded.slots.FeaturePlate).toEqual({ identity: 'plate-identity', tools: 'plate-tools', footer: 'plate-footer' });
    expect(loaded.slotTypes['plate-identity']).toEqual(['PlateSentence', 'Row', 'Stack']);
    expect(loaded.slotTypes['plate-tools']).toEqual(['ActionBar', 'Button', 'Row']);
    expect(loaded.slotTypes['plate-footer']).toEqual(['Facts', 'Row', 'RowNote', 'Stack']);
    // The pick cards: a PickCard holds nothing pressable; a CardGrid gives one PickCard per item.
    expect(loaded.slots.PickCard).toEqual({ mark: 'card-mark', end: 'card-tag', line: 'card-text', note: 'card-text', meta: 'card-text' });
    expect(loaded.slots.CardGrid).toEqual({ renderCard: 'pick-card', empty: 'empty' });
    expect(loaded.slotTypes['card-mark']).toEqual(['Monogram', 'ComputerLetter']);
    expect(loaded.slotTypes['card-tag']).toEqual(['StatusPill', 'ComputerStatePill']);
    expect(loaded.slotTypes['card-text']).toEqual(['StatusPill', 'Monogram', 'ComputerMark', 'Icon', 'Kbd', 'Spinner']);
    expect(loaded.slotTypes['pick-card']).toEqual(['PickCard']);
    // A hover card: its one body or the one about a figure, and in the first a state. It has no slot for a control.
    expect(loaded.slots.HoverCard).toEqual({ card: 'hover-card' });
    expect(loaded.slots.HoverCardBody).toEqual({ status: 'card-tag', sign: 'hover-card-sign' });
    expect(loaded.slotTypes['hover-card']).toEqual(['HoverCardBody', 'HoverFigure']);
    expect(loaded.slotTypes['hover-card-sign']).toEqual(['Face', 'ComputerMark', 'Icon']);
    // A TextField's prefix and suffix sit inside the field's border: words, a small mark, or one compact control.
    expect(loaded.slots.TextField).toEqual({ prefix: 'field-affix', suffix: 'field-affix' });
    expect(loaded.slotTypes['field-affix']).toEqual(['IconButton', 'ActionMenu', 'StatusPill', 'Tag', 'Icon', 'Spinner', 'Kbd']);
    // Beside a section's title: a sentence behind its "?", or the one shared realm help.
    expect(loaded.slots.AnatomySection).toEqual({ notices: 'notices', info: 'title-help' });
    expect(loaded.slots.SubSection).toEqual({ info: 'title-help' });
    expect(loaded.slotTypes['title-help']).toEqual(['RealmHelp']);
    // A picker and what stands around it: a help with its own "?", the picker itself, and the last line of its list.
    expect(loaded.slots.PickField).toEqual({ help: 'field-help', children: 'picked' });
    expect(loaded.slotTypes['field-help']).toEqual(['RealmHelp', 'ProjectHelp']);
    expect(loaded.slotTypes.picked).toEqual(expect.arrayContaining(['PickerPanel', 'RealmPick', 'ComputerPick', 'PlainPick']));
    expect(loaded.slots.PickerPanel).toEqual({ renderCreate: 'list-create' });
    expect(loaded.slotTypes['list-create']).toEqual(['Row', 'Button', 'RealmHelp']);
    expect(loaded.slotTypes['list-create-row']).toEqual(['Button', 'RealmHelp']);
    // A ticket's stub (CutFrame footer): its one action, or a Row with the action and its tip.
    expect(loaded.slots.CutFrame).toEqual({ footer: 'ticket-footer' });
    expect(loaded.slotTypes['ticket-footer']).toEqual(['CopyButton', 'Button', 'Row']);
    expect(loaded.slotTypes['ticket-footer-row']).toEqual(['CopyButton', 'Button', 'InfoTip']);
    expect(loaded.portals).toEqual(['AskAgentDrawer']);
    // a Band's attach: the field list plus the two kit lists a warning may be about, an address list and a file button
    // (both take the Band's sentence as their aria-describedby); the field list itself is not widened
    expect(loaded.slots.Band).toEqual({ children: 'text', actions: 'actions', attach: 'attached', lead: 'text', end: 'actions' });
    expect(loaded.slotTypes.attached).toEqual([...loaded.slotTypes.field!, 'PickerPanel', 'SettingGroup', 'AddressListField', 'FileButton']);
    expect(loaded.slotTypes.field).not.toContain('SettingGroup');
    // The loader adds the exception list (empty without one); it is not registry data.
    expect(loaded.exceptions).toEqual([]);
    const rest = structuredClone(loaded);
    delete rest.exceptions;
    delete rest.portals;
    rest.slots.ActivityLine = base.slots.ActivityLine!;
    delete rest.slots.Toolbar;
    delete rest.slots.FreePlanAvailability;
    rest.slots.EmptyState = base.slots.EmptyState!;
    rest.slots.FirstUseState = base.slots.FirstUseState!;
    delete rest.slotTypes.picture;
    delete rest.slots.RestartFrame;
    delete rest.slots.RestartLine;
    delete rest.slots.Outcome;
    for (const k of ['foot-reason', 'line-mark', 'line-more']) delete rest.slotTypes[k];
    rest.slots.DataTable = base.slots.DataTable!;
    rest.slots.ConversationView = base.slots.ConversationView!;
    for (const k of ['toolbar', 'toolbar-note', 'card', 'expanded', 'cell', 'conv-usage', 'conv-session', 'conv-reviews']) delete rest.slotTypes[k];
    delete rest.slots.AnatomySection;
    delete rest.slots.SubSection;
    delete rest.slots.PickField;
    delete rest.slots.PickerPanel;
    for (const k of ['title-help', 'row-help', 'field-help', 'picked', 'list-create', 'list-create-row']) delete rest.slotTypes[k];
    rest.slots.SettingSwitch = base.slots.SettingSwitch!;
    delete rest.slots.DetailHeader;
    delete rest.slots.ListDetailPage;
    delete rest.slots.PlanCard;
    delete rest.slots.PlanGrid;
    delete rest.slots.Composer;
    delete rest.slots.RailPane;
    delete rest.slots.RailFoot;
    delete rest.slots.Dialog;
    delete rest.slots.ConfirmDialog;
    delete rest.slots.DangerConfirm;
    delete rest.slots.ConfirmEffect;
    rest.slots.SettingRow = base.slots.SettingRow!;
    delete rest.slotTypes['row-end'];
    delete rest.slots.Drawer;
    delete rest.slots.ActionMenu;
    delete rest.slots.Tabs;
    delete rest.slots.CellLines;
    delete rest.slots.MarkCell;
    delete rest.slots.StateRow;
    delete rest.slots.PictureTile;
    delete rest.slots.FeaturePlate;
    delete rest.slots.SessionTab;
    delete rest.slotTypes['plate-identity'];
    delete rest.slotTypes['plate-tools'];
    delete rest.slotTypes['plate-footer'];
    delete rest.slots.PickCard;
    delete rest.slots.CardGrid;
    delete rest.slots.TextField;
    delete rest.slotTypes['field-affix'];
    for (const k of ['card-mark', 'card-tag', 'card-text', 'pick-card', 'hover-card', 'hover-card-sign']) delete rest.slotTypes[k];
    delete rest.slots.HoverCard;
    delete rest.slots.HoverCardBody;
    delete rest.slotTypes['menu-trigger'];
    delete rest.slotTypes['detail-footer'];
    delete rest.slotTypes['detail-footer-body'];
    delete rest.slots.DetailFooter;
    delete rest.slotTypes['tabs-control'];
    delete rest.slotTypes['tabs-end'];
    rest.slots.OutcomeBanner = base.slots.OutcomeBanner!;
    delete rest.slotTypes.outcome;
    delete rest.slotTypes.footer;
    delete rest.slotTypes.mark;
    delete rest.slotTypes.handle;
    delete rest.slotTypes['inline-text'];
    rest.slots.DetailPage = base.slots.DetailPage!;
    rest.slots.IntroPanel = base.slots.IntroPanel!;
    delete rest.slotTypes['header-text'];
    delete rest.slotTypes['header-actions'];
    rest.slots.PageHeader = base.slots.PageHeader!;
    delete rest.slots.PanelFrame;
    delete rest.slotTypes['panel-tabs'];
    delete rest.slotTypes['panel-status'];
    delete rest.slots.HeaderReadout;
    delete rest.slots.OutLink;
    delete rest.slotTypes['page-actions'];
    delete rest.slotTypes['voice-mic'];
    delete rest.slotTypes['voice-bar'];
    delete rest.slotTypes['voice-captions'];
    delete rest.slotTypes.pane;
    rest.slotTypes.notices = base.slotTypes.notices!;
    rest.slotTypes.actions = base.slotTypes.actions!;
    rest.slotTypes.text = base.slotTypes.text!;
    rest.slotTypes.empty = base.slotTypes.empty!;
    rest.slotTypes.surface = rest.slotTypes.surface!.filter((n: string) => !['RailNav', 'RailFoot', 'PauseControl'].includes(n));
    expect(rest).toEqual(base);
  });

  it('a pane header takes the text and actions lists less what it cannot hold: no AddressRow, no Fab', () => {
    const loaded = A.loadRegistry(join(import.meta.dirname));
    expect(loaded.slotTypes['header-text']).toEqual(loaded.slotTypes.text!.filter((c) => c !== 'AddressRow'));
    expect(loaded.slotTypes['header-actions']).toEqual(loaded.slotTypes.actions!.filter((c) => c !== 'Fab'));
    // @ts-expect-error AddressRow renders an <li>: not header text
    const row: (typeof SLOT_TYPES['header-text'])[number] = 'AddressRow';
    // @ts-expect-error Fab is a fixed-position portal: not a header action
    const fab: (typeof SLOT_TYPES['header-actions'])[number] = 'Fab';
    expect([row, fab]).toHaveLength(2);
  });

  it('a list-detail pane takes the body parts plus the states a pane shows and its own header, body and footer, and AnatomySection', () => {
    const loaded = A.loadRegistry(join(import.meta.dirname));
    expect(loaded.slotTypes.pane).toEqual([
      ...loaded.slotTypes.body!,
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
    ]);
  });

  it("a ticket's stub (CutFrame footer) takes Copy link, or a Row with Create and its tip; other content is a hit", () => {
    const page = (props: string) => `import { CutFrame, CopyButton, Row, Button, InfoTip, Tag } from '@kit';\nexport function V() { return <CutFrame ticket={{ kind: 'wallet' }} ${props}><Tag /></CutFrame>; }`;
    expect(slotHits(page('footer={<CopyButton variant="primary" text="x" label="Copy link" />}'))).toEqual([]);
    expect(slotHits(page('footer={<Row gap={2}><Button>Create</Button><InfoTip text="t" subject="" /></Row>}'))).toEqual([]);
    expect(slotHits(page('footer={<Tag />}'))).toEqual(['CutFrame.footer: <Tag> in a ticket-footer slot']);
    // a Row there holds the action and its tip only: its children are checked (between its tags and as a prop)
    expect(slotHits(page('footer={<Row><Button>Create</Button><InfoTip text="t" subject="" /></Row>}'))).toEqual([]);
    expect(slotHits(page('footer={<Row><Tag /></Row>}'))).toEqual(['CutFrame.footer: <Tag> in a ticket-footer-row slot']);
    expect(slotHits(page('footer={<Row children={<Tag />} />}'))).toEqual(['CutFrame.footer: <Tag> in a ticket-footer-row slot']);
    expect(slotHits(page('footer={<Row><Row><Button>Create</Button></Row></Row>}'))).toEqual(['CutFrame.footer: <Row> in a ticket-footer-row slot']);
  });

  it('accepts copy and retry actions before the standard dialog footer buttons', () => {
    const page = (action: string) => `import { Dialog, Button, CopyButton, Tag } from '@kit';\nexport function V() { return <Dialog footer={${action}} />; }`;
    expect(slotHits(page('<CopyButton />'))).toEqual([]);
    expect(slotHits(page('<Button>Retry</Button>'))).toEqual([]);
    expect(slotHits(page('<Tag />'))).toEqual(['Dialog.footer: <Tag> in a actions slot']);
  });

  it('keeps feature plate actions and readings in their own slots', () => {
    const page = (props: string) => `import { FeaturePlate, PlateSentence, ActionBar, Row, Button, Switch, Stack, RowNote, Facts } from '@kit';\nexport function V() { return <FeaturePlate label="Summary" ${props} />; }`;
    expect(slotHits(page('tools={<ActionBar />} footer={<Stack><Facts /><RowNote>Info</RowNote></Stack>}'))).toEqual([]);
    expect(slotHits(page('tools={<Row><Switch /><Button>Reload</Button></Row>}'))).toEqual([]);
    expect(slotHits(page('identity={<Row />} footer={<Row />}'))).toEqual([]);
    expect(slotHits(page('identity={<PlateSentence hero>Available now</PlateSentence>}'))).toEqual([]);
    expect(slotHits(page('identity={<Button />}'))).toEqual(['FeaturePlate.identity: <Button> in a plate-identity slot']);
    expect(slotHits(page('tools={<Facts />}'))).toEqual(['FeaturePlate.tools: <Facts> in a plate-tools slot']);
    expect(slotHits(page('footer={<Button />}'))).toEqual(['FeaturePlate.footer: <Button> in a plate-footer slot']);
  });

  it('a PickCard end is its words or a StatusPill; nothing pressable (a Tag) and no block markup', () => {
    const page = (props: string) => `import { PickCard, StatusPill, Tag } from '@kit';\nexport function V({ w }: { w: string }) { return <PickCard title="t" ${props} onPress={() => {}} />; }`;
    expect(slotHits(page('end="Opens Programs"'))).toEqual([]);
    expect(slotHits(page('end={w}'))).toEqual([]);
    expect(slotHits(page('end={<StatusPill />}'))).toEqual([]);
    expect(slotHits(page('end={<Tag />}'))).toEqual(['PickCard.end: <Tag> in a card-tag slot']);
    expect(slotHits(page('end={<p>x</p>}'))).toEqual(['PickCard.end: a raw <p> in a card-tag slot']);
  });

  it('ListDetailPage list and detail: pane parts pass; raw markup or a bare action is a hit; toolbar stays unregistered', () => {
    const page = (props: string) =>
      `import { ListDetailPage, DetailHeader, DetailBody, DetailFooter, ItemList, EmptyState, Skeleton, IdChip, Button } from '@kit';\nexport function V() { return <ListDetailPage ${props} />; }`;
    expect(slotHits(page('list={<ItemList />} detail={<DetailHeader title={<IdChip />} />}'))).toEqual([]);
    expect(slotHits(page('list={<Skeleton />} detail={<EmptyState />}'))).toEqual([]);
    expect(slotHits(page('detail={<><DetailHeader title={<IdChip />} /><DetailBody><ItemList /></DetailBody><DetailFooter><Button /></DetailFooter></>}'))).toEqual([]);
    expect(slotHits(page('list={<p>none</p>}'))).toEqual(['ListDetailPage.list: a raw <p> in a pane slot']);
    expect(slotHits(page('detail={<Button />}'))).toEqual(['ListDetailPage.detail: <Button> in a pane slot']);
    expect(slotHits(page('toolbar={<Button />}'))).toEqual(['ListDetailPage.toolbar takes caller content and is not in the slot table']);
  });

  it('DetailPage footer: the one kit DetailFooter passes, a local part that renders one too; raw markup or a bare button is the hit', () => {
    const page = (footer: string, extra = '') =>
      `import { DetailPage, DetailFooter, Button, TextField } from '@kit';\n${extra}export function V() { return <DetailPage footer={${footer}} />; }`;
    expect(slotHits(page('<DetailFooter><Button /></DetailFooter>'))).toEqual([]);
    expect(slotHits(page('<Box />', 'function Box() { return <DetailFooter><TextField /><Button /></DetailFooter>; }\n'))).toEqual([]);
    expect(slotHits(page('<div><p>x</p><Button /></div>'))).toEqual(['DetailPage.footer: a raw <div> in a detail-footer slot']);
    expect(slotHits(page('<Button />'))).toEqual(['DetailPage.footer: <Button> in a detail-footer slot']);
    expect(slotHits(page('<Box />', 'function Box() { return <div><Button /></div>; }\n'))).toEqual(['DetailPage.footer: <Box> renders a raw <div> into a detail-footer slot']);
  });

  it('DetailFooter body: the footer\'s own lines (banners, the status line, fields) pass; raw markup or an action is the hit', () => {
    const page = (body: string) =>
      `import { DetailPage, DetailFooter, Button, TextField, OutcomeBanner, StatusLine } from '@kit';\nexport function V() { return <DetailPage footer={<DetailFooter body={${body}}><Button /></DetailFooter>} />; }`;
    expect(slotHits(page('<><StatusLine /><OutcomeBanner kind="failed" /><TextField /></>'))).toEqual([]);
    expect(slotHits(page('<p>x</p>'))).toEqual(['DetailFooter.body: a raw <p> in a detail-footer-body slot']);
    expect(slotHits(page('<Button />'))).toEqual(['DetailFooter.body: <Button> in a detail-footer-body slot']);
  });

  it('the read-failure notice is a page notice only: ComputerReads passes in the notices slots and nowhere else, and GroupNotes (a list\'s notes) passes in none of them', () => {
    const imports = "import { ListDetailPage, DetailPage, DetailFooter, ComputerReads, GroupNotes, SessionTab, Button } from '@kit';\n";
    const page = (el: string) => `${imports}export function V() { return ${el}; }`;
    const reads = '<ComputerReads failures={[]} />';
    const notes = '<GroupNotes notes={[]} />';
    // a notice above rows that still work: the page banners and a DetailPage's notice
    expect(slotHits(page(`<ListDetailPage banner={${reads}} list={null} detail={null} />`))).toEqual([]);
    expect(slotHits(page(`<DetailPage banner={${reads}} notice={${reads}} />`))).toEqual([]);
    // a pane with nothing to show draws it as its readFailed state (StateBody), never as pane content
    expect(slotHits(page(`<ListDetailPage list={${reads}} detail={null} />`))).toEqual(['ListDetailPage.list: <ComputerReads> in a pane slot']);
    expect(slotHits(page(`<ListDetailPage list={null} detail={${reads}} />`))).toEqual(['ListDetailPage.detail: <ComputerReads> in a pane slot']);
    expect(slotHits(page(`<SessionTab extra={${reads}} />`))).toEqual(['SessionTab.extra: <ComputerReads> in a pane slot']);
    // the footer's lines are what the footer does, not reads that failed
    expect(slotHits(page(`<DetailPage footer={<DetailFooter body={${reads}}><Button /></DetailFooter>} />`))).toEqual(['DetailFooter.body: <ComputerReads> in a detail-footer-body slot']);
    // a list's notes belong in their groups (TableGroup.note), not in a notice or pane slot
    expect(slotHits(page(`<ListDetailPage banner={${notes}} list={null} detail={null} />`))).toEqual(['ListDetailPage.banner: <GroupNotes> in a notices slot']);
    expect(slotHits(page(`<ListDetailPage list={${notes}} detail={null} />`))).toEqual(['ListDetailPage.list: <GroupNotes> in a pane slot']);
    expect(slotHits(page(`<DetailPage footer={<DetailFooter body={${notes}}><Button /></DetailFooter>} />`))).toEqual(['DetailFooter.body: <GroupNotes> in a detail-footer-body slot']);
  });

  it('PageHeader: a HeaderReadout stands among the actions before a button; it is refused in other action slots', () => {
    const page = (el: string) => `import { PageHeader, HeaderReadout, Button, Band, IdChip, AddressRow } from '@kit';\nexport function V({ v }: { v: string }) { return ${el}; }`;
    expect(slotHits(page('<PageHeader actions={<><HeaderReadout label="Balance" value={v} /><Button /></>} />'))).toEqual([]);
    expect(slotHits(page('<PageHeader actions={<HeaderReadout label="Balance" value={v} note={<>Low · <IdChip /></>} />} />'))).toEqual([]);
    expect(slotHits(page('<Band actions={<HeaderReadout label="Balance" value={v} />} />'))).toEqual(['Band.actions: <HeaderReadout> in a actions slot']);
    expect(slotHits(page('<HeaderReadout label="Balance" note={<AddressRow />} />'))).toEqual(['HeaderReadout.note: <AddressRow> in a inline-text slot']);
  });

  it('DetailHeader: bare words beside a chip are header text; AddressRow and Fab are refused there', () => {
    const page = (props: string) => `import { DetailHeader, IdChip, AddressRow, Button, Fab } from '@kit';\nexport function V() { return <DetailHeader ${props} />; }`;
    expect(slotHits(page('title={<>Run <IdChip /></>} status={<>Ready</>} meta={<>on <IdChip /></>} actions={<Button />}'))).toEqual([]);
    expect(slotHits(page('title={<AddressRow />}'))).toEqual(['DetailHeader.title: <AddressRow> in a header-text slot']);
    expect(slotHits(page('actions={<Fab />}'))).toEqual(['DetailHeader.actions: <Fab> in a header-actions slot']);
  });

  it('menu trigger and tab strip controls: a kit button passes; raw markup or another kit part is the hit', () => {
    const page = (el: string) => `import { ActionMenu, Tabs, Button, IconButton, StatusPill, IdChip, ItemList } from '@kit';\nexport function V() { return ${el}; }`;
    expect(slotHits(page('<ActionMenu trigger={<Button />} />'))).toEqual([]);
    expect(slotHits(page('<ActionMenu trigger={<IconButton />} />'))).toEqual([]);
    expect(slotHits(page('<ActionMenu trigger={<button />} />'))).toEqual(['ActionMenu.trigger: a raw <button> in a menu-trigger slot']);
    expect(slotHits(page('<ActionMenu trigger={<StatusPill />} />'))).toEqual(['ActionMenu.trigger: <StatusPill> in a menu-trigger slot']);
    expect(slotHits(page('<Tabs before={<ActionMenu />} after={<IconButton />} end={<StatusPill />} />'))).toEqual([]);
    expect(slotHits(page('<Tabs before={<IdChip />} after={<ItemList />} end={<ItemList />} />'))).toEqual([
      'Tabs.before: <IdChip> in a tabs-control slot',
      'Tabs.after: <ItemList> in a tabs-control slot',
      'Tabs.end: <ItemList> in a tabs-end slot',
    ]);
  });
  it('TextField prefix and suffix: words, a mark or a compact control pass; a full button, a block part or raw markup is the hit', () => {
    const page = (props: string) => `import { TextField, IconButton, ActionMenu, StatusPill, Tag, Icon, Button, ItemList } from '@kit';\nexport function V({ unit }: { unit: string }) { return <TextField label="Name" ${props} />; }`;
    expect(slotHits(page('prefix="https://" suffix={unit}'))).toEqual([]);
    expect(slotHits(page('prefix={<Icon name="search" />} suffix={<IconButton />}'))).toEqual([]);
    expect(slotHits(page('suffix={<ActionMenu />}'))).toEqual([]);
    expect(slotHits(page('suffix={<><IconButton /><IconButton /></>}'))).toEqual([]);
    expect(slotHits(page('suffix={<StatusPill />} prefix={<Tag />}'))).toEqual([]);
    expect(slotHits(page('suffix={<>ms</>}'))).toEqual([]);
    expect(slotHits(page('suffix={<Button />}'))).toEqual(['TextField.suffix: <Button> in a field-affix slot']);
    expect(slotHits(page('prefix={<ItemList />}'))).toEqual(['TextField.prefix: <ItemList> in a field-affix slot']);
    expect(slotHits(page('suffix={<span>ms</span>}'))).toEqual(['TextField.suffix: a raw <span> in a field-affix slot']);
  });

  it('limitOffer of a chat view: ContinueOnHoody passes, a local part that renders one too; a button or raw markup is the hit', () => {
    const page = (el: string, extra = '') => `import { SessionView, ConversationView, ContinueOnHoody, Button } from '@kit';\n${extra}export function V({ on }: { on: boolean }) { return ${el}; }`;
    expect(slotHits(page('<SessionView limitOffer={on ? <ContinueOnHoody /> : undefined} />'))).toEqual([]);
    expect(slotHits(page('<ConversationView limitOffer={on ? <Offer /> : undefined} />', 'function Offer() { return <ContinueOnHoody />; }\n'))).toEqual([]);
    expect(slotHits(page('<SessionView limitOffer={<Button />} />'))).toEqual(['SessionView.limitOffer: <Button> in a limit-offer slot']);
    expect(slotHits(page('<ConversationView limitOffer={<p>x</p>} />'))).toEqual(['ConversationView.limitOffer: a raw <p> in a limit-offer slot']);
  });

  it('RailPane handle: it takes the one PaneSeparator; another kit part is a hit', () => {
    const page = (props: string) => `import { RailPane, PaneSeparator, Button } from '@kit';\nexport function V() { return <RailPane label="r" ${props} />; }`;
    expect(slotHits(page('handle={<PaneSeparator />}'))).toEqual([]);
    expect(slotHits(page('handle={<Button />}'))).toEqual(['RailPane.handle: <Button> in a handle slot']);
  });

  it('Composer Talk slots: each takes its one voice part; another kit part, or a voice part in the wrong slot, is a hit', () => {
    const page = (props: string) => `import { Composer, MicButton, TalkBar, CaptionStrip, Button } from '@kit';\nexport function V() { return <Composer ${props} />; }`;
    expect(slotHits(page('mic={<MicButton />} talk={<TalkBar />} captions={<CaptionStrip />}'))).toEqual([]);
    expect(slotHits(page('mic={<Button />}'))).toEqual(['Composer.mic: <Button> in a voice-mic slot']);
    expect(slotHits(page('talk={<CaptionStrip />}'))).toEqual(['Composer.talk: <CaptionStrip> in a voice-bar slot']);
    expect(slotHits(page('captions={<TalkBar />}'))).toEqual(['Composer.captions: <TalkBar> in a voice-captions slot']);
    expect(slotHits(page('mic={<TalkBar />}'))).toEqual(['Composer.mic: <TalkBar> in a voice-mic slot']);
  });
  it('Composer props outside the Talk slots keep their hit: the entry registers only mic, talk and captions', () => {
    const page = `import { Composer, Button } from '@kit';\nexport function V() { return <Composer tools={<Button />} below={<Button />} />; }`;
    expect(slotHits(page)).toEqual([
      'Composer.tools takes caller content and is not in the slot table',
      'Composer.below takes caller content and is not in the slot table',
    ]);
  });

  it('overlay and banner props: a sentence or a mark passes; raw markup, a block or a button is the real hit', () => {
    const page = (el: string) =>
      `import { Dialog, ConfirmDialog, DangerConfirm, OutcomeBanner, Outcome, Drawer, DrawerCancel, FormFooter, TextButton, Button, ComputerMark, IdChip, ItemList, AddressRow, ErrorDetails, IpInfo, Icon, Monogram } from '@kit';\nexport function V() { return ${el}; }`;
    expect(slotHits(page('<ConfirmDialog titleMark={<ComputerMark />} body={<>Stops <IdChip /> now.</>} />'))).toEqual([]);
    expect(slotHits(page('<DangerConfirm body={<>Deletes <IdChip />.</>} />'))).toEqual([]);
    expect(slotHits(page('<Dialog body={<>One line.</>} outcomeDetail={<>Refused by <IdChip /></>} />'))).toEqual([]);
    expect(slotHits(page('<OutcomeBanner body={<>Nothing was removed. <IdChip /></>} />'))).toEqual([]);
    expect(slotHits(page('<ConfirmDialog body={<p>Stops it.</p>} />'))).toEqual(['ConfirmDialog.body: a raw <p> in a inline-text slot']);
    expect(slotHits(page('<ConfirmDialog body={<ItemList />} />'))).toEqual(['ConfirmDialog.body: <ItemList> in a inline-text slot']);
    expect(slotHits(page('<OutcomeBanner body={<TextButton />} />'))).toEqual(['OutcomeBanner.body: <TextButton> in a inline-text slot']);
    // the text pieces that render block markup are refused where a sentence goes
    expect(slotHits(page('<OutcomeBanner body={<AddressRow />} />'))).toEqual(['OutcomeBanner.body: <AddressRow> in a inline-text slot']);
    expect(slotHits(page('<Dialog outcomeDetail={<ErrorDetails />} />'))).toEqual(['Dialog.outcomeDetail: <ErrorDetails> in a inline-text slot']);
    expect(slotHits(page('<Drawer subtitle={<IpInfo />} />'))).toEqual(['Drawer.subtitle: <IpInfo> in a inline-text slot']);
    expect(slotHits(page('<DangerConfirm body={<AddressRow />} />'))).toEqual(['DangerConfirm.body: <AddressRow> in a inline-text slot']);
    // a title mark is a mark only: no words, no chip, no link
    expect(slotHits(page('<Dialog titleMark={<IdChip />} />'))).toEqual(['Dialog.titleMark: <IdChip> in a mark slot']);
    expect(slotHits(page('<ConfirmDialog titleMark={<>Stop</>} />'))).toEqual(['ConfirmDialog.titleMark: visible text in a mark slot']);
    expect(slotHits(page('<DangerConfirm titleMark={<Icon name="warn" label="Warning" />} />'))).toEqual(['DangerConfirm.titleMark: <Icon> in a mark slot']);
    expect(slotHits(page('<Dialog titleMark={<Monogram name="Ada" />} />'))).toEqual(['Dialog.titleMark: <Monogram> in a mark slot']);
    expect(slotHits(page('<Drawer subtitle={<>On <IdChip /></>} primary={<Button />} secondary={<TextButton />} actions={<Button />} outcome={<Outcome />} />'))).toEqual([]);
    expect(slotHits(page('<Drawer footer={<FormFooter />} />'))).toEqual([]);
    expect(slotHits(page('<Drawer footer={<><Outcome /><DrawerCancel /><Button /></>} />'))).toEqual([]);
    expect(slotHits(page('<Drawer footer={<div><Button /></div>} />'))).toEqual(['Drawer.footer: a raw <div> in a footer slot']);
    expect(slotHits(page('<Drawer outcome={<Button />} />'))).toEqual(['Drawer.outcome: <Button> in a outcome slot']);
    expect(slotHits(page('<Drawer primary={<p>Go</p>} />'))).toEqual(['Drawer.primary: a raw <p> in a actions slot']);
  });

  it('a settings row ends in actions, the Pause and Stop controls or a state; a mark or raw markup there is the hit', () => {
    const page = (el: string) =>
      `import { SettingRow, StatusPill, PauseControl, StopAllButton, Button, ComputerMark } from '@kit';\nexport function V(p: any) { return ${el}; }`;
    expect(slotHits(page('<SettingRow label="a" actions={<StatusPill>On</StatusPill>} />'))).toEqual([]);
    expect(slotHits(page('<SettingRow label="a" actions={({ helpId }: any) => <PauseControl describedBy={helpId} />} />'))).toEqual([]);
    expect(slotHits(page('<SettingRow label="a" actions={p.run ? <StopAllButton /> : <Button />} />'))).toEqual([]);
    expect(slotHits(page('<SettingRow label="a" actions={<ComputerMark />} />'))).toEqual(['SettingRow.actions: <ComputerMark> in a row-end slot']);
    expect(slotHits(page('<SettingRow label="a" actions={<span />} />'))).toEqual(['SettingRow.actions: a raw <span> in a row-end slot']);
  });

  it("ConfirmEffect's note: a sentence or a command from the kit's softBreaks passes; raw markup from a helper is the hit", () => {
    const page = (helper: string) =>
      `import { ConfirmEffect, softBreaks } from '@kit';\nconst shown = (x: string) => ${helper};\nexport function V() { return <ConfirmEffect note={shown('a')} />; }`;
    expect(slotHits(page("softBreaks(x, 'ltr')"))).toEqual([]);
    expect(slotHits(page('<bdi dir="ltr">{x}</bdi>'))).toEqual(['ConfirmEffect.note: a raw <bdi> in a inline-text slot']);
  });

  it('MarkCell in a DataTable cell: a mark, words and an after part pass as cell content; a block part in any of them is the hit', () => {
    const page = (el: string) =>
      `import { DataTable, Icon, IconMark, ItemList, MarkCell, Tag } from '@kit';\nconst cols = [{ id: 'a', cell: (x: any) => ${el} }];\nexport function V() { return <DataTable columns={cols} />; }`;
    expect(slotHits(page('<IconMark icon="check" />'))).toEqual([]);
    expect(slotHits(page('<MarkCell mark={<Icon name="check" />} after={<Tag>new</Tag>}>photos.zip</MarkCell>'))).toEqual([]);
    expect(slotHits(page('<MarkCell mark={<ItemList />}>photos.zip</MarkCell>'))).toEqual(['MarkCell.mark: <ItemList> in a cell slot']);
  });

  it('CellLines in a DataTable cell passes the cell on: words and kit cell parts pass; a raw <br> or a block part is the hit', () => {
    const page = (el: string) =>
      `import { CellLines, DataTable, RowNote, Tag, IdChip, ItemList } from '@kit';\nconst cols = [{ id: 'a', cell: (x: any) => ${el} }];\nexport function V() { return <DataTable columns={cols} />; }`;
    expect(slotHits(page('<CellLines>photos.zip<RowNote>From the backup</RowNote></CellLines>'))).toEqual([]);
    expect(slotHits(page('<CellLines><IdChip />{x.on && <Tag>Shared</Tag>}</CellLines>'))).toEqual([]);
    expect(slotHits(page('<CellLines>photos.zip<br />From the backup</CellLines>'))).toEqual(['DataTable cell: a raw <br> in a cell slot']);
    expect(slotHits(page('<CellLines>photos.zip{x.on && <ItemList />}</CellLines>'))).toEqual(['DataTable cell: <ItemList> in a cell slot']);
    // children given as a prop are the same content: a self-closing CellLines or one with tags
    expect(slotHits(page('<CellLines children={<br />} />'))).toEqual(['DataTable cell: a raw <br> in a cell slot']);
    expect(slotHits(page('<CellLines children={<>a<br /></>}></CellLines>'))).toEqual(['DataTable cell: a raw <br> in a cell slot']);
    expect(slotHits(page('<CellLines children={x.on && <ItemList />} />'))).toEqual(['DataTable cell: <ItemList> in a cell slot']);
    expect(slotHits(page('<CellLines children={<RowNote>From the backup</RowNote>} />'))).toEqual([]);
    // a spread can carry children the walk cannot read: fail closed
    expect(slotHits(page('<CellLines {...{ children: <br /> }} />'))).toEqual(['DataTable cell: a spread on <CellLines> (its children cannot be read) in a cell slot']);
    expect(slotHits(page('<CellLines {...x.props}>a</CellLines>'))).toEqual(['DataTable cell: a spread on <CellLines> (its children cannot be read) in a cell slot']);
    // the same raw <br> written in the cell itself, for comparison: CellLines neither hides nor adds a hit
    expect(slotHits(page('<>photos.zip<br />From the backup</>'))).toEqual(['DataTable cell: a raw <br> in a cell slot']);
  });
});
